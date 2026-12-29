import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { makeTempDir, makeGgufBuffer } from './helpers.mjs'

test('host HTTP API: overview, upload validation, import, patch, logs and delete', async () => {
  const home = makeTempDir('dsm-home-')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  let handler = null
  const events = []
  let adapter = null
  let registrationDisposed = false
  const disposers = []
  const warnings = []
  const effects = []
  const ctx = {
    logger: { info() {}, warn(...args) { warnings.push(args.join(' ')) }, debug() {} },
    emit(event, ...args) { events.push([event, ...args]) },
    effect(fn) { const disposer = fn(); if (typeof disposer === 'function') effects.push(disposer); return disposer },
    inject(deps, callback) {
      const scoped = {
        effect(fn) { const disposer = fn(); if (typeof disposer === 'function') effects.push(disposer); return disposer },
        webServer: { register(route) { handler = route.handler; return () => { handler = null } } },
      }
      callback(scoped)
    },
    llm: { registerAdapter(routes, instance) { adapter = { routes, instance }; return () => { registrationDisposed = true; adapter = null } } },
  }
  const { createRuntime } = await import('../lib/plugin.js')
  const runtime = createRuntime(ctx, {})
  const server = http.createServer((req, res) => handler(req, res))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const base = 'http://127.0.0.1:' + port + '/_dsh/simple-model'
  try {
    assert.ok(handler, 'route handler registered')
    assert.ok(adapter && adapter.routes[0] === 'simple-model')

    const overview = await (await fetch(base + '/api/overview')).json()
    assert.equal(overview.ok, true)
    assert.equal(overview.models.length, 0)
    assert.ok(overview.system && overview.system.cpu)
    assert.equal(overview.support.githubUrl, 'https://github.com/xmz1208/dsh-simple-model')
    assert.equal(overview.support.wechatUrl, 'https://cdn.tuchuang.cloud/image/212939757871627.jpg')
    assert.equal(overview.support.alipayUrl, 'https://cdn.tuchuang.cloud/image/595520886255364.jpg')

    const badExt = await fetch(base + '/api/import?filename=model.safetensors', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: Buffer.from('x') })
    assert.equal(badExt.status, 415)
    assert.match((await badExt.json()).message, /不支持/)

    const badContent = await fetch(base + '/api/import?filename=broken.gguf', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: Buffer.from('not gguf') })
    assert.equal(badContent.status, 400)
    assert.match((await badContent.json()).message, /不是有效的 GGUF/)

    const imported = await fetch(base + '/api/import?filename=test-model-Q4_K_M.gguf', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: makeGgufBuffer({ name: 'Route Test Model' }) })
    assert.equal(imported.status, 200)
    const importedJson = await imported.json()
    assert.equal(importedJson.ok, true)
    const modelId = importedJson.model.id
    assert.equal(importedJson.model.name, 'Route Test Model')
    assert.equal(importedJson.model.gguf.quant, 'Q4_K_M')
    assert.equal(importedJson.model.gguf.layers, 32)

    const overview2 = await (await fetch(base + '/api/overview')).json()
    assert.equal(overview2.models.length, 1)
    assert.equal(overview2.models[0].runtime.status, 'stopped')
    assert.equal(overview2.models[0].overrides.ctxSize, null)
    assert.ok(overview2.models[0].auto.ctxSize >= 512)

    const patched = await fetch(base + '/api/models/' + modelId, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ overrides: { ctxSize: 4096, threads: 2, flashAttn: 'off' } }) })
    assert.equal(patched.status, 200)
    const patchedJson = await patched.json()
    assert.equal(patchedJson.model.overrides.ctxSize, 4096)
    assert.equal(patchedJson.model.effective.ctxSize, 4096)
    assert.equal(patchedJson.model.effective.threads, 2)
    assert.equal(patchedJson.model.effective.flashAttn, 'off')

    const invalidPatch = await fetch(base + '/api/models/' + modelId, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ overrides: { ctxSize: -5 } }) })
    assert.equal(invalidPatch.status, 400)
    const invalidFlash = await fetch(base + '/api/models/' + modelId, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ overrides: { flashAttn: 'sometimes' } }) })
    assert.equal(invalidFlash.status, 400)

    const logs = await (await fetch(base + '/api/models/' + modelId + '/logs?since=0')).json()
    assert.equal(logs.status, 'stopped')
    assert.deepEqual(logs.logs, [])

    const missingStart = await fetch(base + '/api/models/nope/start', { method: 'POST' })
    assert.equal(missingStart.status, 404)

    const removed = await fetch(base + '/api/models/' + modelId, { method: 'DELETE' })
    assert.equal(removed.status, 200)
    const overview3 = await (await fetch(base + '/api/overview')).json()
    assert.equal(overview3.models.length, 0)
    assert.equal(fs.existsSync(path.join(home, 'simple-model', 'models', modelId)), false)

    assert.equal(warnings.length, 0, 'unexpected host warnings: ' + warnings.join(' | '))
  } finally {
    runtime.dispose()
    await new Promise(resolve => server.close(resolve))
    process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('host API returns a 400 device-fit failure before starting a model that cannot fit', async () => {
  const home = makeTempDir('dsm-home-')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  let handler = null
  const ctx = {
    logger: { info() {}, warn() {}, debug() {} },
    emit() {},
    effect(fn) { fn(); },
    inject(deps, callback) { callback({ effect(fn) { fn() }, webServer: { register(route) { handler = route.handler; return () => {} } } }) },
    llm: { registerAdapter() { return () => {} } },
  }
  const { createRuntime } = await import('../lib/plugin.js')
  const runtime = createRuntime(ctx, {})
  const server = http.createServer((req, res) => handler(req, res))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port + '/_dsh/simple-model'
  try {
    const imported = await fetch(base + '/api/import?filename=tiny.gguf', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: makeGgufBuffer({ name: 'Tiny' }) })
    const modelId = (await imported.json()).model.id
    // Force a fake huge declared overhead by setting a gigantic context override so fitWithEffective fails.
    await fetch(base + '/api/models/' + modelId, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ overrides: { ctxSize: 1048576 } }) })
    const start = await fetch(base + '/api/models/' + modelId + '/start', { method: 'POST' })
    assert.equal(start.status, 400)
    const json = await start.json()
    assert.equal(json.code, 'DEVICE_TOO_WEAK')
    assert.match(json.message, /当前设备配置跑不动这个模型/)
  } finally {
    runtime.dispose()
    await new Promise(resolve => server.close(resolve))
    process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})
