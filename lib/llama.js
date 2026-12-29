/** llama-server binary resolution and process lifecycle management. */
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import os from 'node:os'
import { spawn, spawnSync, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { ROUTE } from './constants.js'
import { effectiveConfig, kvPerToken } from './autoconfig.js'
import { dataDir, httpError, sleep } from './util.js'

const execFileAsync = promisify(execFile)
const MB = 1024 * 1024
const require = createRequire(import.meta.url)
const IS_WIN = process.platform === 'win32'
const EXE_NAME = IS_WIN ? 'llama-server.exe' : 'llama-server'

const PLATFORM_PACKAGES = {
  win32: { x64: '@cherrystudio/llama-server-win32-x64' },
  linux: { x64: '@cherrystudio/llama-server-linux-x64' },
  darwin: { arm64: '@cherrystudio/llama-server-darwin-arm64' },
}

function fileExists(file) {
  try { return fs.statSync(file).isFile() } catch { return false }
}

function bundledCandidates() {
  const list = []
  const pkgName = PLATFORM_PACKAGES[process.platform]?.[process.arch]
  if (pkgName) {
    try {
      const manifest = require.resolve(`${pkgName}/package.json`)
      const dir = path.dirname(manifest)
      list.push({ path: path.join(dir, EXE_NAME), source: 'bundled', package: pkgName })
    } catch { /* package not installed for this platform */ }
  }
  const homeBin = path.join(dataDir(), 'bin', EXE_NAME)
  list.push({ path: homeBin, source: 'data' })
  return list
}

function pathCandidates() {
  const names = IS_WIN ? ['llama-server.exe', 'llama-server.cmd', 'llama-server.bat'] : ['llama-server']
  const list = []
  for (const dir of String(process.env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue
    for (const name of names) {
      const candidate = path.join(dir, name)
      if (fileExists(candidate)) list.push({ path: candidate, source: 'path' })
    }
  }
  return list
}

/** Resolve llama-server in priority order: settings override, env, bundled npm package, data dir, PATH. */
export function resolveLlamaBinary(settings = {}) {
  const explicit = []
  if (typeof settings.llamaPath === 'string' && settings.llamaPath.trim()) explicit.push({ path: settings.llamaPath.trim(), source: 'settings' })
  for (const envName of ['LLAMA_SERVER_PATH', 'DSH_SIMPLE_MODEL_LLAMA', 'SIMPLE_MODEL_LLAMA_SERVER']) {
    const value = process.env[envName]
    if (typeof value === 'string' && value.trim()) explicit.push({ path: value.trim(), source: `env:${envName}` })
  }
  const candidates = [...explicit, ...bundledCandidates(), ...pathCandidates()]
  for (const candidate of candidates) {
    if (!fileExists(candidate.path)) continue
    return { available: true, path: candidate.path, dir: path.dirname(candidate.path), source: candidate.source, package: candidate.package ?? null }
  }
  return { available: false, path: null, dir: null, source: null, package: null, searched: candidates.map(c => c.path) }
}

const deviceProbeCache = new Map()

/** Probe `llama-server --list-devices` once per binary; null means the probe is unsupported. */
export function probeLlamaDevices(binaryPath) {
  if (deviceProbeCache.has(binaryPath)) return deviceProbeCache.get(binaryPath)
  const pending = (async () => {
    try {
      const { stdout, stderr } = await execFileAsync(binaryPath, ['--list-devices'], { timeout: 6000, windowsHide: true, maxBuffer: 1024 * 1024 })
      const parse = (text) => {
        const lines = String(text ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
        const header = lines.findIndex(line => /Available devices/i.test(line))
        if (header < 0) return null
        return lines.slice(header + 1).filter(line => !/^\(none\)/i.test(line) && !/^\d+(?:\.\d+)+\s+[A-Z]\s/.test(line))
      }
      const fromStdout = parse(stdout)
      if (fromStdout !== null) return fromStdout
      return parse(stderr)
    } catch { return null }
  })()
  deviceProbeCache.set(binaryPath, pending)
  return pending
}

const versionCache = new Map()

export async function engineInfo(settings = {}) {
  const resolved = resolveLlamaBinary(settings)
  if (!resolved.available) return { ...resolved, version: null }
  if (versionCache.has(resolved.path)) return { ...resolved, version: versionCache.get(resolved.path) }
  let version = null
  try {
    const { stdout, stderr } = await execFileAsync(resolved.path, ['--version'], { timeout: 6000, windowsHide: true, maxBuffer: 1024 * 1024 })
    const text = `${stdout ?? ''}\n${stderr ?? ''}`
    const match = text.match(/version:\s*([^\r\n]+)/i) || text.match(/build\s+(\d+)/i)
    version = match ? match[1].trim() : null
  } catch (error) {
    const text = `${error?.stdout ?? ''}\n${error?.stderr ?? ''}`
    const match = text.match(/version:\s*([^\r\n]+)/i)
    version = match ? match[1].trim() : null
  }
  versionCache.set(resolved.path, version)
  return { ...resolved, version }
}

async function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => port ? resolve(port) : reject(new Error('无法分配本地端口')))
    })
  })
}

export function buildLlamaArgs(model, config, port) {
  return [
    '--model', model.filePath,
    '--alias', model.name,
    '--host', '127.0.0.1',
    '--port', String(port),
    '--n-gpu-layers', String(config.nGpuLayers),
    '--ctx-size', String(config.ctxSize),
    '--flash-attn', String(config.flashAttn),
    '--cache-type-k', String(config.cacheTypeK),
    '--cache-type-v', String(config.cacheTypeV),
    '--batch-size', String(config.batchSize),
    '--ubatch-size', String(config.ubatchSize),
    '--parallel', String(config.parallel),
    '--threads', String(config.threads),
  ]
}

export function formatCommand(binary, args) {
  const quote = value => /[\s"']/.test(String(value)) ? `"${String(value).replace(/"/g, '\\"')}"` : String(value)
  return [quote(binary), ...args.map(quote)].join(' ')
}

function stripAnsi(text) {
  return String(text).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
}

function tailLines(lines, count = 8) {
  const meaningful = lines.map(line => stripAnsi(line).trim()).filter(Boolean)
  return meaningful.slice(-count).join('\n')
}

async function killPidTree(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return
  if (IS_WIN) {
    try { spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 5000 }) } catch { /* ignore */ }
  } else {
    try { process.kill(pid, 'SIGTERM') } catch { /* ignore */ }
  }
}

async function processLooksLikeLlama(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    if (IS_WIN) {
      const out = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { timeout: 5000, windowsHide: true })
      return /llama-server/i.test(String(out.stdout ?? ''))
    }
    const out = await execFileAsync('ps', ['-p', String(pid), '-o', 'command='], { timeout: 4000 })
    return /llama-server/i.test(String(out.stdout ?? ''))
  } catch { return false }
}

export class LlamaManager {
  constructor({ ctx, store, getSystem, onModelsChanged, logger }) {
    this.ctx = ctx
    this.store = store
    this.getSystem = getSystem
    this.onModelsChanged = onModelsChanged
    this.logger = logger
    this.runtimes = new Map()
    this.disposed = false
    this.exitHandler = () => { this.killAllSync() }
    process.once('exit', this.exitHandler)
    this.cleanupStale().catch(() => {})
  }

  runtimeFile() {
    return path.join(dataDir(), 'runtime.json')
  }

  persistRunning() {
    try {
      const items = []
      for (const [modelId, rt] of this.runtimes) {
        if (rt.pid && (rt.status === 'starting' || rt.status === 'running')) items.push({ modelId, pid: rt.pid, startedAt: rt.startedAt })
      }
      fs.mkdirSync(dataDir(), { recursive: true })
      const file = this.runtimeFile()
      const tmp = `${file}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(items), 'utf8')
      fs.renameSync(tmp, file)
    } catch { /* best-effort cleanup record */ }
  }

  async cleanupStale() {
    try {
      const raw = fs.readFileSync(this.runtimeFile(), 'utf8')
      const items = JSON.parse(raw)
      if (!Array.isArray(items)) return
      for (const item of items) {
        const pid = Number(item?.pid)
        if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) continue
        if (await processLooksLikeLlama(pid)) {
          await killPidTree(pid)
          this.logger?.info?.(`simple-model: closed stale llama-server process ${pid}`)
        }
      }
      fs.rmSync(this.runtimeFile(), { force: true })
    } catch { /* no stale record */ }
  }

  getRuntime(modelId) {
    return this.runtimes.get(modelId)
  }

  getPublicRuntime(modelId) {
    const rt = this.runtimes.get(modelId)
    if (!rt) return { status: 'stopped', error: null, port: null, pid: null, startedAt: null, readyAt: null }
    return { status: rt.status, error: rt.error ?? null, port: rt.port ?? null, pid: rt.pid ?? null, startedAt: rt.startedAt ?? null, readyAt: rt.readyAt ?? null }
  }

  runningModelIds() {
    return [...this.runtimes.entries()].filter(([, rt]) => rt.status === 'running').map(([id]) => id)
  }

  getServerPort(modelId) {
    const rt = this.runtimes.get(modelId)
    return rt && rt.status === 'running' ? rt.port : null
  }

  notifyChanged() {
    try { this.onModelsChanged?.() } catch { /* contained */ }
  }

  appendLog(rt, stream, chunk) {
    const key = stream === 'stderr' ? '_errBuf' : '_outBuf'
    rt[key] = (rt[key] ?? '') + chunk
    let index = rt[key].indexOf('\n')
    while (index >= 0) {
      const line = stripAnsi(rt[key].slice(0, index).replace(/\r$/, '')).slice(0, 3000)
      rt[key] = rt[key].slice(index + 1)
      if (line.length > 0) {
        rt.logs.push(line)
        if (rt.logs.length > 500) rt.logs.splice(0, rt.logs.length - 500)
      }
      index = rt[key].indexOf('\n')
    }
    if (rt[key].length > 8192) rt[key] = rt[key].slice(-4096)
  }

  async start(modelId) {
    if (this.disposed) throw httpError(503, '插件正在关闭，无法启动模型')
    const existing = this.runtimes.get(modelId)
    if (existing && (existing.status === 'starting' || existing.status === 'running')) return existing
    const model = this.store.getModel(modelId)
    if (!model) throw httpError(404, '模型不存在')
    if (!fileExists(model.filePath)) throw httpError(400, `模型文件不存在：${model.filePath}`)
    const resolved = resolveLlamaBinary(this.store.get().settings)
    if (!resolved.available) throw httpError(500, '未找到 llama-server 可执行文件。请重新安装插件（内置 llama.cpp 运行时会随插件安装），或在插件数据目录的 bin 文件夹放置 llama-server。')
    const system = await this.getSystem()
    const config = effectiveConfig(model, system)
    const fit = fitWithEffective(model, system, config)
    if (!fit.fits) {
      const fmt = bytes => `${(bytes / (1024 * MB)).toFixed(1)} MB`
      const err = httpError(400, `当前设备配置跑不动这个模型（需要约 ${fmt(fit.requiredBytes)} 内存，可用约 ${fmt(fit.usableBytes)}）。可以降低上下文长度或更换更小的量化版本。`, { code: 'DEVICE_TOO_WEAK' })
      throw err
    }
    if (config.ubatchSize > config.batchSize) throw httpError(400, 'ubatch-size 不能大于 batch-size')
    const port = await findFreePort()
    const args = buildLlamaArgs(model, config, port)
    const command = formatCommand(resolved.path, args)
    const rt = {
      modelId, modelName: model.name, status: 'starting', child: null, pid: null, port,
      args, command, config, logs: [], error: null, startedAt: Date.now(), readyAt: null,
      exitCode: null, signal: null, stopping: false, _outBuf: '', _errBuf: '', healthTimer: null,
    }
    this.runtimes.set(modelId, rt)
    let child
    try {
      child = spawn(resolved.path, args, {
        cwd: resolved.dir,
        env: { ...process.env, LLAMA_LOG_COLORS: 'off' },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (error) {
      rt.status = 'error'
      rt.error = `无法启动 llama-server：${error?.message ?? error}`
      this.notifyChanged()
      throw httpError(500, rt.error)
    }
    rt.child = child
    rt.pid = child.pid ?? null
    this.persistRunning()
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', chunk => this.appendLog(rt, 'stdout', chunk))
    child.stderr?.on('data', chunk => this.appendLog(rt, 'stderr', chunk))
    child.on('error', error => {
      if (rt.status === 'stopped') return
      rt.error = `无法启动 llama-server：${error?.message ?? error}`
      if (rt.status === 'starting') rt.status = 'error'
      this.notifyChanged()
    })
    child.on('exit', (code, signal) => {
      rt.exitCode = code
      rt.signal = signal
      if (rt.healthTimer) { clearInterval(rt.healthTimer); rt.healthTimer = null }
      if (rt.stopping) {
        rt.status = 'stopped'
        rt.child = null
        rt.error = null
      } else if (rt.status === 'running') {
        rt.status = 'error'
        rt.error = `llama-server 意外退出（退出码 ${code ?? 'null'}${signal ? `，信号 ${signal}` : ''}）`
        rt.child = null
        this.notifyChanged()
      } else if (rt.status === 'starting') {
        rt.status = 'error'
        const tail = tailLines([...rt.logs], 8)
        rt.error = `llama-server 在启动完成前退出（退出码 ${code ?? 'null'}${signal ? `，信号 ${signal}` : ''}）${tail ? `\n${tail}` : ''}`
        rt.child = null
        this.notifyChanged()
      }
      this.persistRunning()
    })
    this.waitForHealth(rt, child).catch(error => {
      if (rt.stopping || rt.status === 'stopped') return
      rt.status = 'error'
      if (!rt.error) rt.error = `启动失败：${error?.message ?? error}`
      try { child.kill() } catch { /* ignore */ }
      this.notifyChanged()
    })
    return rt
  }

  async waitForHealth(rt, child) {
    const deadline = Date.now() + 180000
    let closed = false
    child.once('exit', () => { closed = true })
    await sleep(250)
    while (!this.disposed && !closed && Date.now() < deadline) {
      if (rt.stopping || rt.status === 'stopped') return
      if (rt.status !== 'starting') return
      try {
        const response = await fetch(`http://127.0.0.1:${rt.port}/health`, { signal: AbortSignal.timeout(2500), headers: { accept: 'application/json' } })
        if (response.ok) {
          let status = 'ok'
          try { const json = await response.json(); status = String(json?.status ?? 'ok') } catch { /* old servers may not return JSON */ }
          if (status === 'ok') {
            rt.status = 'running'
            rt.readyAt = Date.now()
            rt.error = null
            this.notifyChanged()
            this.logger?.info?.(`simple-model: ${rt.modelName} 已启动，端口 ${rt.port}`)
            return
          }
        }
      } catch { /* still loading */ }
      await sleep(500)
    }
    if (rt.status === 'starting' && !closed && !rt.stopping && !this.disposed) {
      rt.status = 'error'
      rt.error = '启动超时（180 秒内 llama-server 未完成加载）。模型可能过大或显存/内存不足。'
      try { child.kill() } catch { /* ignore */ }
      this.notifyChanged()
    }
  }

  async stop(modelId) {
    const rt = this.runtimes.get(modelId)
    if (!rt || rt.status === 'stopped' || !rt.child) {
      if (rt) { rt.status = 'stopped'; rt.error = null }
      this.persistRunning()
      this.notifyChanged()
      return true
    }
    rt.stopping = true
    const child = rt.child
    const pid = rt.pid
    if (rt.healthTimer) { clearInterval(rt.healthTimer); rt.healthTimer = null }
    try { child.kill() } catch { /* ignore */ }
    const exited = await new Promise(resolve => {
      let settled = false
      const done = value => { if (settled) return; settled = true; clearTimeout(timer); resolve(value) }
      const timer = setTimeout(() => done(false), 2500)
      if (child.exitCode !== null || child.killed && !child.pid) { done(true); return }
      child.once('exit', () => done(true))
    })
    if (!exited) {
      if (IS_WIN) await killPidTree(pid)
      else { try { child.kill('SIGKILL') } catch { /* ignore */ } }
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 1500)
        if (child.exitCode !== null) { clearTimeout(timer); resolve(undefined); return }
        child.once('exit', () => { clearTimeout(timer); resolve(undefined) })
      })
    }
    rt.status = 'stopped'
    rt.error = null
    rt.stopping = false
    rt.child = null
    this.persistRunning()
    this.notifyChanged()
    return true
  }

  logs(modelId, since = 0) {
    const rt = this.runtimes.get(modelId)
    if (!rt) return { status: 'stopped', error: null, command: null, logs: [], next: 0, port: null, pid: null, startedAt: null, readyAt: null, config: null }
    const start = Math.max(0, Math.min(Number(since) || 0, rt.logs.length))
    return {
      status: rt.status,
      error: rt.error ?? null,
      command: rt.command,
      logs: rt.logs.slice(start),
      next: rt.logs.length,
      port: rt.port,
      pid: rt.pid,
      startedAt: rt.startedAt,
      readyAt: rt.readyAt,
      config: rt.config,
    }
  }

  killAllSync() {
    for (const rt of this.runtimes.values()) {
      if (rt.child && (rt.status === 'starting' || rt.status === 'running')) {
        try { rt.child.kill() } catch { /* ignore */ }
        try { if (rt.pid && IS_WIN) spawnSync('taskkill', ['/pid', String(rt.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 4000 }) } catch { /* ignore */ }
      }
    }
    try { fs.rmSync(this.runtimeFile(), { force: true }) } catch { /* ignore */ }
  }

  dispose() {
    this.disposed = true
    for (const rt of this.runtimes.values()) {
      if (rt.healthTimer) { clearInterval(rt.healthTimer); rt.healthTimer = null }
      if (rt.child) {
        try { rt.child.kill() } catch { /* ignore */ }
      }
    }
    this.killAllSync()
    try { process.removeListener('exit', this.exitHandler) } catch { /* ignore */ }
  }

  deleteRuntime(modelId) {
    const rt = this.runtimes.get(modelId)
    if (rt && rt.child) { try { rt.child.kill() } catch { /* ignore */ } }
    if (rt?.healthTimer) clearInterval(rt.healthTimer)
    this.runtimes.delete(modelId)
    this.persistRunning()
  }
}

export function fitWithEffective(model, system, config) {
  const fileSize = Math.max(0, Number(model.size) || 0)
  const kv = kvPerToken(model.gguf ?? {}, config.cacheTypeK, config.cacheTypeV) * Math.max(1, Number(config.ctxSize) || 0)
  const required = Math.round(fileSize * 1.08 + 384 * MB + Math.max(0, kv))
  const usable = Math.max(512 * MB, Number(system?.totalUsableBytes) || 0)
  return { fits: required <= usable, requiredBytes: required, usableBytes: usable }
}

export { MB as LLAMA_MB }
