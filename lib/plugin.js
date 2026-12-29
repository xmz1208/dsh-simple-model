/** Host runtime: state, model registry, llama.cpp processes, downloads, and HTTP API. */
import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import {
  API_PREFIX, CACHE_TYPES, DEFAULT_OVERRIDES, OVERRIDE_KEYS, OVERRIDE_LIMITS, PLUGIN_NAME, ROUTE,
  SUPPORT_GITHUB_URL, SUPPORT_WECHAT_URL, SUPPORT_ALIPAY_URL,
} from './constants.js'
import { StateStore } from './store.js'
import { detectSystem, getSystemInfo } from './system.js'
import { computeAutoConfig, effectiveConfig, checkModelFit, kvPerToken } from './autoconfig.js'
import { readGgufMetadata } from './gguf.js'
import { LlamaManager, engineInfo, fitWithEffective, probeLlamaDevices, resolveLlamaBinary } from './llama.js'
import { DownloadManager, getModelDetail, searchModels } from './downloads.js'
import { SimpleModelAdapter } from './adapter.js'
import {
  dataDir, diskFreeBytes, extensionOf, httpError, isPathInside, modelsDir, randomId, readJsonBody, safeFileName, sendError, sendJson,
} from './util.js'

const SUPPORT_GITHUB_FALLBACK = process.env.DSH_SIMPLE_MODEL_GITHUB_URL || SUPPORT_GITHUB_URL

function normalizeOverridesInput(current, patch) {
  const next = { ...DEFAULT_OVERRIDES, ...current }
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) throw httpError(400, '参数格式不正确')
  for (const key of Object.keys(patch)) {
    if (!OVERRIDE_KEYS.includes(key)) continue
    const value = patch[key]
    if (value === null || value === undefined || value === '') { next[key] = null; continue }
    if (key === 'flashAttn') {
      if (!['auto', 'on', 'off'].includes(value)) throw httpError(400, 'flash-attn 只能是 auto / on / off')
      next[key] = value
      continue
    }
    if (key === 'cacheTypeK' || key === 'cacheTypeV') {
      if (!CACHE_TYPES.includes(value)) throw httpError(400, `${key} 不是受支持的缓存类型`)
      next[key] = value
      continue
    }
    const limits = OVERRIDE_LIMITS[key]
    if (!limits) continue
    const number = typeof value === 'number' ? value : Number(String(value).trim())
    if (!Number.isFinite(number) || !Number.isInteger(number)) throw httpError(400, `${key} 必须是整数`)
    if (number < limits.min || number > limits.max) throw httpError(400, `${key} 超出允许范围（${limits.min} ~ ${limits.max}）`)
    next[key] = number
  }
  return next
}

export function createRuntime(ctx, config = {}) {
  const logger = ctx.logger ?? console
  const store = new StateStore(undefined, logger)
  store.ensureDirs()
  let cachedCpuOnly = null
  let cachedCpuOnlyFor = null
  async function getSystem() {
    const base = await getSystemInfo()
    if (!base.primaryGpu && (!base.gpus || base.gpus.length === 0)) return base
    let resolved = null
    try { resolved = resolveLlamaBinary(store.get().settings) } catch { resolved = null }
    if (!resolved || !resolved.available) return base
    if (cachedCpuOnlyFor === resolved.path && cachedCpuOnly) return cachedCpuOnly
    let devices = null
    try { devices = await probeLlamaDevices(resolved.path) } catch { devices = null }
    if (devices === null || devices.length > 0) return base
    // The binary reports no usable compute device (for example Vulkan is unavailable):
    // keep the GPU information for display but do not budget its VRAM.
    cachedCpuOnlyFor = resolved.path
    cachedCpuOnly = {
      ...base,
      gpus: (base.gpus || []).map(gpu => ({ ...gpu, usable: false })),
      primaryGpu: null,
      totalVramBytes: 0,
      gpuUsableBytes: 0,
      totalUsableBytes: base.memory.usableBytes,
      detectedGpuWithoutBackend: base.primaryGpu ? base.primaryGpu.name : null,
    }
    return cachedCpuOnly
  }

  const notifyModelsChanged = () => {
    try {
      if (typeof ctx.emit === 'function') ctx.emit('llm/models-updated', ROUTE)
      else if (typeof ctx.broadcast === 'function') ctx.broadcast('llm/models-updated', ROUTE)
    } catch (error) {
      logger?.debug?.(`simple-model: failed to publish model update (${error?.message ?? error})`)
    }
  }

  const llama = new LlamaManager({ ctx, store, getSystem, onModelsChanged: notifyModelsChanged, logger })

  const onDownloadsChanged = () => { /* overview polls state; nothing else to push */ }
  const downloadManager = new DownloadManager({ store, getSystem, logger, onChanged: onDownloadsChanged })

  const adapter = new SimpleModelAdapter({
    runningModelIds: () => llama.runningModelIds(),
    getModel: id => store.getModel(id),
    getServerPort: id => llama.getServerPort(id),
    getSystem,
  })

  let registration = null
  if (ctx.llm && typeof ctx.llm.registerAdapter === 'function') {
    registration = ctx.llm.registerAdapter([ROUTE], adapter)
  }

  function publicModel(model, system) {
    const auto = computeAutoConfig(model, system)
    const effective = effectiveConfig(model, system)
    let fit
    try { fit = fitWithEffective(model, system, effective) } catch { fit = checkModelFit(model, system) }
    const gguf = model.gguf ?? {}
    return {
      id: model.id,
      name: model.name,
      fileName: model.fileName,
      size: model.size,
      format: 'gguf',
      gguf: {
        version: gguf.version ?? null,
        architecture: gguf.architecture ?? null,
        quant: gguf.quant ?? null,
        layers: gguf.layers ?? null,
        contextLength: gguf.contextLength ?? null,
        embeddingLength: gguf.embeddingLength ?? null,
        headCount: gguf.headCount ?? null,
        headCountKv: gguf.headCountKv ?? null,
        expertCount: gguf.expertCount ?? null,
        tensorCount: gguf.tensorCount ?? null,
      },
      overrides: { ...DEFAULT_OVERRIDES, ...(model.overrides ?? {}) },
      auto,
      effective,
      fit,
      runtime: llama.getPublicRuntime(model.id),
      addedAt: model.addedAt ?? null,
      updatedAt: model.updatedAt ?? null,
      source: model.source ?? null,
    }
  }

  async function overview() {
    const system = await getSystem()
    let engine = { available: false, path: null, dir: null, source: null, package: null, version: null }
    try { engine = await engineInfo(store.get().settings) } catch { /* keep unavailable */ }
    const models = store.get().models.map(model => publicModel(model, system))
    const support = {
      githubUrl: store.get().settings.githubUrl || SUPPORT_GITHUB_FALLBACK,
      wechatUrl: SUPPORT_WECHAT_URL,
      alipayUrl: SUPPORT_ALIPAY_URL,
    }
    return {
      ok: true,
      plugin: PLUGIN_NAME,
      system: {
        platform: system.platform, arch: system.arch, cpu: system.cpu, memory: system.memory,
        gpus: system.gpus, primaryGpu: system.primaryGpu, totalVramBytes: system.totalVramBytes,
        totalUsableBytes: system.totalUsableBytes, unifiedMemory: system.unifiedMemory,
        detectedGpuWithoutBackend: system.detectedGpuWithoutBackend ?? null,
      },
      engine,
      models,
      downloads: downloadManager.publicJobs(),
      support,
    }
  }

  function registerImportedModel({ modelId, dir, filePath, fileName, extraFiles = [], size, gguf, source }) {
    const model = {
      id: modelId,
      name: (gguf?.name && gguf.name.trim()) || fileName.replace(/\.gguf$/i, ''),
      fileName,
      filePath,
      extraFiles,
      size: size ?? gguf?.size ?? 0,
      format: 'gguf',
      gguf,
      overrides: { ...DEFAULT_OVERRIDES },
      addedAt: Date.now(),
      updatedAt: Date.now(),
      source: source ?? undefined,
    }
    store.addModel(model)
    return model
  }

  async function handleImport(req, res, url) {
    const rawName = url.searchParams.get('filename') || 'model.gguf'
    const fileName = safeFileName(rawName, 'model.gguf')
    if (extensionOf(fileName) !== '.gguf') {
      throw httpError(415, `不支持的文件格式：${extensionOf(fileName) || '无后缀'}。llama.cpp 仅支持 .gguf 模型。`)
    }
    const dir = modelsDir()
    fs.mkdirSync(dir, { recursive: true })
    const contentLength = Number(req.headers?.['content-length'])
    if (Number.isFinite(contentLength) && contentLength > 0) {
      const free = diskFreeBytes(dir)
      if (free !== null && free < contentLength + 128 * 1024 * 1024) {
        throw httpError(507, `磁盘空间不足：需要约 ${(contentLength / (1024 * 1024)).toFixed(1)} MB，当前可用 ${(free / (1024 * 1024)).toFixed(1)} MB`)
      }
    }
    const modelId = randomId('m')
    const modelDir = path.join(dir, modelId)
    fs.mkdirSync(modelDir, { recursive: true })
    const part = path.join(modelDir, `${fileName}.part`)
    const finalPath = path.join(modelDir, fileName)
    const ws = fs.createWriteStream(part)
    let wsError = null
    let bytes = 0
    ws.on('error', error => { wsError = error })
    try {
      for await (const chunk of req) {
        if (wsError) throw wsError
        bytes += chunk.length
        if (!ws.write(chunk)) await once(ws, 'drain')
      }
      await new Promise((resolve, reject) => {
        if (wsError) { reject(wsError); return }
        ws.end(() => resolve(undefined))
        ws.once('error', reject)
      })
    } catch (error) {
      try { ws.destroy() } catch { /* ignore */ }
      try { fs.rmSync(modelDir, { recursive: true, force: true }) } catch { /* ignore */ }
      if (req.aborted || error?.code === 'ECONNRESET' || error?.message === 'aborted') return
      throw error
    }
    if (bytes === 0) {
      try { fs.rmSync(modelDir, { recursive: true, force: true }) } catch { /* ignore */ }
      throw httpError(400, '上传的文件为空')
    }
    let gguf
    try {
      gguf = readGgufMetadata(part)
    } catch (error) {
      try { fs.rmSync(modelDir, { recursive: true, force: true }) } catch { /* ignore */ }
      throw httpError(400, `无法导入：不是有效的 GGUF 模型文件（${error?.message ?? error}）`)
    }
    try {
      fs.renameSync(part, finalPath)
    } catch (error) {
      try { fs.rmSync(modelDir, { recursive: true, force: true }) } catch { /* ignore */ }
      throw httpError(500, `保存模型文件失败：${error?.message ?? error}`)
    }
    const model = registerImportedModel({
      modelId, dir: modelDir, filePath: finalPath, fileName, size: bytes, gguf, source: { kind: 'upload' },
    })
    const system = await getSystem()
    sendJson(res, 200, { ok: true, model: publicModel(model, system) })
  }

  async function authorizeRequest(req) {
    // Named webserver routes run through the host's admission policy. Nothing extra here.
    return true
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const subpath = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) : url.pathname
    const method = String(req.method ?? 'GET').toUpperCase()
    try {
      if (subpath === '/api/overview' && method === 'GET') {
        sendJson(res, 200, await overview())
        return
      }
      if (subpath === '/api/import' && method === 'POST') {
        await handleImport(req, res, url)
        return
      }
      if (subpath === '/api/download/search' && method === 'GET') {
        const provider = url.searchParams.get('provider') || 'modelscope'
        const category = url.searchParams.get('category') || 'all'
        const q = url.searchParams.get('q') || ''
        const result = await searchModels({ provider, category, query: q })
        sendJson(res, 200, { ok: true, ...result })
        return
      }
      if (subpath === '/api/download/detail' && method === 'GET') {
        const provider = url.searchParams.get('provider') || 'modelscope'
        const repoId = url.searchParams.get('repoId') || ''
        const system = await getSystem()
        const detail = await getModelDetail({ provider, repoId, system })
        sendJson(res, 200, { ok: true, detail })
        return
      }
      if (subpath === '/api/downloads' && method === 'POST') {
        const body = await readJsonBody(req)
        const result = await downloadManager.start(body)
        sendJson(res, 200, result)
        return
      }
      const dlMatch = subpath.match(/^\/api\/downloads\/([^/]+)$/)
      if (dlMatch && method === 'DELETE') {
        const id = decodeURIComponent(dlMatch[1])
        const ok = downloadManager.cancel(id)
        if (!ok) throw httpError(404, '下载任务不存在或已结束')
        sendJson(res, 200, { ok: true })
        return
      }
      const logsMatch = subpath.match(/^\/api\/models\/([^/]+)\/logs$/)
      if (logsMatch && method === 'GET') {
        const id = decodeURIComponent(logsMatch[1])
        if (!store.getModel(id)) throw httpError(404, '模型不存在')
        const since = Number(url.searchParams.get('since') || 0)
        sendJson(res, 200, { ok: true, ...llama.logs(id, Number.isFinite(since) ? since : 0) })
        return
      }
      const startMatch = subpath.match(/^\/api\/models\/([^/]+)\/start$/)
      if (startMatch && method === 'POST') {
        const id = decodeURIComponent(startMatch[1])
        const rt = await llama.start(id)
        sendJson(res, 200, { ok: true, runtime: llama.getPublicRuntime(id), command: rt.command })
        return
      }
      const stopMatch = subpath.match(/^\/api\/models\/([^/]+)\/stop$/)
      if (stopMatch && method === 'POST') {
        const id = decodeURIComponent(stopMatch[1])
        if (!store.getModel(id)) throw httpError(404, '模型不存在')
        await llama.stop(id)
        sendJson(res, 200, { ok: true, runtime: llama.getPublicRuntime(id) })
        return
      }
      const modelMatch = subpath.match(/^\/api\/models\/([^/]+)$/)
      if (modelMatch && method === 'PATCH') {
        const id = decodeURIComponent(modelMatch[1])
        const model = store.getModel(id)
        if (!model) throw httpError(404, '模型不存在')
        const body = await readJsonBody(req)
        const patch = {}
        if (body.overrides !== undefined) patch.overrides = normalizeOverridesInput(model.overrides, body.overrides)
        if (typeof body.name === 'string') {
          const name = body.name.trim()
          if (!name || name.length > 160) throw httpError(400, '模型名称长度需在 1 ~ 160 个字符之间')
          patch.name = name
        }
        const updated = store.updateModel(id, patch)
        const system = await getSystem()
        sendJson(res, 200, { ok: true, model: publicModel(updated, system), restartRequired: true })
        return
      }
      if (modelMatch && method === 'DELETE') {
        const id = decodeURIComponent(modelMatch[1])
        const model = store.getModel(id)
        if (!model) throw httpError(404, '模型不存在')
        await llama.stop(id)
        llama.deleteRuntime(id)
        const dir = path.dirname(model.filePath)
        if (isPathInside(modelsDir(), dir) && path.resolve(dir) !== path.resolve(modelsDir())) {
          try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
        }
        store.removeModel(id)
        sendJson(res, 200, { ok: true })
        return
      }
      sendError(res, 404, 'Not found')
    } catch (error) {
      const status = Number(error?.statusCode) || 500
      if (status >= 500 && !error?.statusCode) logger?.warn?.(`simple-model: request failed: ${error?.stack ?? error}`)
      if (!res.headersSent) sendError(res, status, error?.message || String(error), error?.extra && typeof error.extra === 'object' ? error.extra : {})
      else { try { res.end() } catch { /* ignore */ } }
    }
  }

  let routesDisposed = false
  ctx.inject(['webServer'], scoped => {
    if (routesDisposed) return
    const server = scoped.webServer
    scoped.effect(() => server.register({ kind: 'prefix', path: API_PREFIX, handler: handle }), 'dsh-simple-model: api routes')
    logger?.info?.(`simple-model: settings API mounted at ${API_PREFIX}`)
  })

  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    routesDisposed = true
    try { registration?.() } catch { /* ignore */ }
    try { llama.dispose() } catch { /* ignore */ }
    try { void downloadManager.dispose() } catch { /* ignore */ }
  }
  if (typeof ctx.effect === 'function') ctx.effect(() => dispose, 'dsh-simple-model: runtime')

  return { store, llama, downloadManager, adapter, overview, handle, dispose }
}
