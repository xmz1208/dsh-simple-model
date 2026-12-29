/** Model discovery (ModelScope / Hugging Face), GGUF file selection, device checks and download jobs. */
import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import { DOWNLOAD_CATEGORIES, QUANT_PREFERENCE, DEFAULT_OVERRIDES } from './constants.js'
import { checkEstimatedFileFit } from './autoconfig.js'
import { readGgufMetadata } from './gguf.js'
import { fetchJson, httpError, randomId, safeFileName, diskFreeBytes, modelsDir, extensionOf } from './util.js'

const MB = 1024 * 1024
const SEARCH_CACHE = new Map()
const SEARCH_TTL = 2 * 60 * 1000
const MAX_RESULTS = 48

const CATEGORY_MATCHERS = {
  code: /coder|codestral|devstral|deepseek[_-]?coder|starcoder|codeqwen|qwen[^\s]*coder|code(?:llama)?|coding/i,
  writing: /writer|writing|novel|story|roleplay|character|creative|book|poem|script|chat|instruct/i,
  chat: /chat|instruct|assistant|conversational|dialogue/i,
  reasoning: /reason|thinking|r1|qwq|distill|o1|o3|math|logic/i,
  multimodal: /vision|(?:^|[-_\s])vl(?:[-_\s]|$)|multimodal|llava|minicpm-v|moondream|smolvlm|pixtral|internvl/i,
  translate: /translat|nllb|seamless|tower|opus[-_]mt/i,
  tools: /tool|function[_-]?call|hermes|agent|autotool/i,
}

const CATEGORY_QUERIES = {
  all: ['GGUF'],
  code: ['Qwen2.5-Coder GGUF', 'Qwen3-Coder GGUF', 'DeepSeek-Coder GGUF', 'Codestral GGUF', 'Qwen2.5-Coder'],
  writing: ['writer GGUF', 'novel GGUF', 'roleplay GGUF', 'creative writing GGUF', 'Qwen2.5-7B-Instruct GGUF', 'DeepSeek-R1-Distill GGUF'],
  chat: ['Qwen2.5-Instruct GGUF', 'Llama-3.1-Instruct GGUF', 'Gemma-2-Instruct GGUF', 'chat GGUF'],
  reasoning: ['DeepSeek-R1 GGUF', 'QwQ GGUF', 'thinking GGUF', 'reasoning GGUF', 'Qwen3 GGUF'],
  multimodal: ['Qwen2.5-VL GGUF', 'LLaVA GGUF', 'vision GGUF', 'MiniCPM-V GGUF', 'gemma-3 GGUF'],
  translate: ['translate GGUF', 'translation GGUF', 'NLLB GGUF', 'tower GGUF', 'seamless GGUF'],
  tools: ['tool calling GGUF', 'function calling GGUF', 'Hermes GGUF', 'Qwen2.5 GGUF'],
}

const CATEGORY_KEYWORDS = {
  code: 'coder', writing: 'writer', chat: 'instruct', reasoning: 'reasoning',
  multimodal: 'vision', translate: 'translate', tools: 'tool', all: '',
}

function normalizeProvider(provider) {
  const value = String(provider ?? '').trim().toLowerCase()
  if (value === 'modelscope' || value === 'huggingface') return value
  throw httpError(400, `不支持的模型提供商：${provider}`)
}

function normalizeCategory(category) {
  const found = DOWNLOAD_CATEGORIES.find(c => c.id === category)
  return found && !found.unsupported ? found.id : 'all'
}

function validateRepoId(repoId) {
  const id = String(repoId ?? '').trim()
  const segments = id.split('/')
  if (segments.length < 2 || segments.length > 4) throw httpError(400, '模型仓库 ID 格式不正确')
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment)) {
      throw httpError(400, '模型仓库 ID 格式不正确')
    }
  }
  return segments.join('/')
}

function encodeRepo(repoId) {
  return validateRepoId(repoId).split('/').map(encodeURIComponent).join('/')
}

function encodePath(filePath) {
  return String(filePath).split('/').map(encodeURIComponent).join('/')
}

function cleanReadme(text, limit = 6000) {
  let value = String(text ?? '')
  value = value.replace(/^---\s*[\s\S]*?\s*---\s*/m, '')
  value = value.replace(/```[\s\S]*?```/g, '')
  value = value.replace(/<[^>]+>/g, ' ')
  value = value.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  value = value.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  value = value.replace(/^#{1,6}\s+/gm, '')
  value = value.replace(/[*_`>]/g, '')
  value = value.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
  return value.length > limit ? `${value.slice(0, limit)}…` : value
}

function shortDescription(text, limit = 120) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!value) return ''
  return value.length > limit ? `${value.slice(0, limit)}…` : value
}

function formatCount(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return '0'
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

function initialsFor(name) {
  const text = String(name ?? '?').replace(/^.*\//, '').replace(/[-_.]+/g, ' ').trim()
  const parts = text.split(/\s+/).filter(Boolean)
  const letters = parts.slice(0, 2).map(p => p[0]).join('').toUpperCase()
  return (letters || 'M').slice(0, 2)
}

function buildSummary(item, categoryId, provider) {
  const desc = shortDescription(item.description)
  if (desc.length >= 8) return desc
  const bits = ['GGUF 量化模型']
  const category = DOWNLOAD_CATEGORIES.find(c => c.id === categoryId)
  if (category && category.id !== 'all') bits.push(category.label)
  if (item.pipelineTag) bits.push(String(item.pipelineTag))
  bits.push(`下载 ${formatCount(item.downloads)}`)
  if (item.license) bits.push(String(item.license))
  return bits.join(' · ')
}

function baseItem(provider, raw) {
  return {
    provider,
    id: raw.id,
    name: raw.name,
    author: raw.author,
    description: raw.description ?? '',
    avatarText: initialsFor(raw.name || raw.id),
    avatarUrl: raw.avatarUrl ?? null,
    downloads: Number(raw.downloads) || 0,
    likes: Number(raw.likes) || 0,
    license: raw.license ?? '',
    pipelineTag: raw.pipelineTag ?? '',
    tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 20) : [],
    updatedAt: raw.updatedAt ?? null,
    sizeHint: Number(raw.sizeHint) || 0,
  }
}

async function hfSearch(term, limit = 50) {
  const url = `https://huggingface.co/api/models?search=${encodeURIComponent(term)}&filter=gguf&sort=downloads&direction=-1&limit=${limit}`
  const data = await fetchJson(url, { timeoutMs: 20000 })
  if (!Array.isArray(data)) return []
  const items = []
  for (const raw of data) {
    if (!raw || typeof raw.id !== 'string') continue
    const tags = Array.isArray(raw.tags) ? raw.tags : []
    if (!tags.some(tag => String(tag).toLowerCase() === 'gguf') && !/gguf/i.test(raw.id)) continue
    const licenseTag = tags.find(tag => /^license:/i.test(String(tag)))
    const owner = String(raw.id).split('/')[0]
    items.push(baseItem('huggingface', {
      id: raw.id,
      name: String(raw.id).split('/').slice(-1)[0],
      author: owner,
      description: '',
      downloads: raw.downloads,
      likes: raw.likes,
      license: licenseTag ? String(licenseTag).slice(8) : '',
      pipelineTag: raw.pipeline_tag ?? '',
      tags,
      updatedAt: raw.lastModified ?? raw.createdAt ?? null,
    }))
  }
  return items
}

async function msSearch(term, pageSize = 50) {
  const url = `https://modelscope.cn/openapi/v1/models?search=${encodeURIComponent(term)}&page_size=${pageSize}`
  const response = await fetchJson(url, { timeoutMs: 20000 })
  const models = Array.isArray(response?.data?.models) ? response.data.models : []
  const items = []
  for (const raw of models) {
    if (!raw || typeof raw.id !== 'string') continue
    const tags = Array.isArray(raw.tags) ? raw.tags : []
    const isGguf = tags.some(tag => String(tag).toLowerCase() === 'library:gguf' || String(tag).toLowerCase() === 'gguf' || String(tag).toLowerCase() === 'custom_tag:gguf') || /gguf/i.test(raw.id)
    if (!isGguf) continue
    const owner = String(raw.id).split('/')[0]
    items.push(baseItem('modelscope', {
      id: raw.id,
      name: raw.display_name || String(raw.id).split('/').slice(-1)[0],
      author: owner,
      description: raw.description ?? '',
      downloads: raw.downloads,
      likes: raw.likes,
      license: raw.license ?? '',
      pipelineTag: Array.isArray(raw.tasks) ? raw.tasks[0] ?? '' : '',
      tags,
      updatedAt: raw.last_modified ?? raw.created_at ?? null,
      sizeHint: raw.file_size,
    }))
  }
  return items
}

function passesCategory(item, categoryId) {
  if (categoryId === 'all') return true
  const matcher = CATEGORY_MATCHERS[categoryId]
  if (!matcher) return true
  const haystack = `${item.id} ${item.name} ${item.description} ${item.tags.join(' ')} ${item.pipelineTag}`
  return matcher.test(haystack)
}

/** Build effective search terms for a category and optional user query. */
export function buildSearchQueries(provider, categoryId, query) {
  const q = String(query ?? '').trim().slice(0, 80)
  const keyword = CATEGORY_KEYWORDS[categoryId] ?? ''
  const withGguf = provider === 'modelscope'
  const ensure = term => withGguf && !/gguf/i.test(term) ? `${term} GGUF` : term
  if (categoryId === 'all') {
    return [ensure(q ? `${q}` : 'GGUF')]
  }
  if (q) {
    const combined = keyword ? `${q} ${keyword}` : q
    return [ensure(combined)]
  }
  const queries = CATEGORY_QUERIES[categoryId] ?? ['GGUF']
  return [...new Set(queries.map(ensure))]
}

export async function searchModels({ provider: rawProvider, category: rawCategory, query = '' }) {
  const provider = normalizeProvider(rawProvider)
  const category = normalizeCategory(rawCategory)
  const q = String(query ?? '').trim().slice(0, 80)
  const cacheKey = `${provider}|${category}|${q.toLowerCase()}`
  const cached = SEARCH_CACHE.get(cacheKey)
  if (cached && Date.now() - cached.at < SEARCH_TTL) return cached.value

  const terms = buildSearchQueries(provider, category, q)
  const searches = provider === 'huggingface' ? hfSearch : msSearch
  const settled = await Promise.allSettled(terms.map(term => searches(term)))
  const byId = new Map()
  let firstError = null
  let succeeded = 0
  for (const result of settled) {
    if (result.status !== 'fulfilled') { firstError ??= result.reason; continue }
    succeeded++
    for (const item of result.value) {
      if (!byId.has(item.id)) byId.set(item.id, item)
    }
  }
  if (succeeded === 0 && firstError) throw firstError
  let items = [...byId.values()]
  // User query must also match the model's identity or metadata.
  if (q) {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean)
    items = items.filter(item => {
      const haystack = `${item.id} ${item.name} ${item.description} ${item.tags.join(' ')}`.toLowerCase()
      return tokens.every(token => haystack.includes(token))
    })
  }
  items = items.filter(item => passesCategory(item, category))
  if (category !== 'all' && items.length === 0 && !q) {
    // Providers sometimes tag capabilities only in the README; keep a GGUF-only fallback empty rather than wrong.
  }
  items.sort((a, b) => b.downloads - a.downloads || a.id.localeCompare(b.id))
  items = items.slice(0, MAX_RESULTS).map(item => ({
    ...item,
    description: buildSummary(item, category, provider),
  }))
  if (SEARCH_CACHE.size > 100) SEARCH_CACHE.clear()
  const value = { items, category, provider, query: q }
  SEARCH_CACHE.set(cacheKey, { at: Date.now(), value })
  return value
}

function parseQuantFromName(filePath) {
  const base = path.posix.basename(String(filePath)).replace(/\.gguf$/i, '')
  const match = base.match(/(IQ\d+[A-Z_]*|Q\d+_K_[SML]|Q\d+_K|Q\d+_\d+_\d+|Q\d+_\d+|Q\d+_[01]|TQ\d+_\d+|MXFP4(?:_MOE)?|BF16|F16|F32|Q8_0|Q6_K|Q5_K_M|Q4_K_M|Q3_K_M|Q2_K)/i)
  if (!match) return 'GGUF'
  const label = match[1].toUpperCase()
  return label.startsWith('Q') && !label.includes('_') ? label : label
}

function quantRank(label) {
  const index = QUANT_PREFERENCE.indexOf(label)
  return index >= 0 ? index : QUANT_PREFERENCE.length + 1
}

/** Group GGUF files into selectable quantisations, merging split shards. */
export function groupGgufFiles(files) {
  const groups = new Map()
  for (const file of files) {
    if (!file || typeof file.path !== 'string' || !/\.gguf$/i.test(file.path)) continue
    const size = Number(file.size) || 0
    if (size <= 0) continue
    if (/mmproj|projector/i.test(file.path)) continue
    const base = path.posix.basename(file.path)
    const split = base.match(/^(.*?)-(\d{5})-of-(\d{5})\.gguf$/i)
    let key, quant, name
    if (split) {
      const total = Number(split[3])
      const dir = path.posix.dirname(file.path)
      key = `${dir}/${split[1]}-of-${total}`
      quant = parseQuantFromName(split[1])
      name = split[1]
    } else {
      key = file.path
      quant = parseQuantFromName(file.path)
      name = base.replace(/\.gguf$/i, '')
    }
    let group = groups.get(key)
    if (!group) {
      group = { key, quant, name, files: [], size: 0 }
      groups.set(key, group)
    }
    group.files.push({ path: file.path, size })
    group.size += size
  }
  const result = [...groups.values()].map(group => {
    group.files.sort((a, b) => {
      const an = Number(a.path.match(/-(\d{5})-of-\d{5}\.gguf$/i)?.[1] ?? 0)
      const bn = Number(b.path.match(/-(\d{5})-of-\d{5}\.gguf$/i)?.[1] ?? 0)
      return an - bn || a.path.localeCompare(b.path)
    })
    return {
      ...group,
      fileName: path.posix.basename(group.files[0].path),
      label: group.quant,
    }
  })
  result.sort((a, b) => quantRank(a.quant) - quantRank(b.quant) || a.size - b.size)
  return result
}

async function fetchModelScopeDetail(repoId) {
  const encoded = encodeRepo(repoId)
  const [detail, files] = await Promise.all([
    fetchJson(`https://modelscope.cn/openapi/v1/models/${encoded}`, { timeoutMs: 20000 }),
    fetchJson(`https://modelscope.cn/api/v1/models/${encoded}/repo/files?Revision=master&Root=`, { timeoutMs: 20000 }),
  ])
  const data = detail?.data ?? {}
  const rawFiles = Array.isArray(files?.Data?.Files) ? files.Data.Files : []
  const ggufFiles = rawFiles.filter(f => f?.Type === 'blob' || f?.Type === 'file').map(f => ({ path: String(f.Path ?? f.Name ?? ''), size: Number(f.Size) || 0 }))
  return {
    id: data.id || repoId,
    name: data.display_name || repoId.split('/').slice(-1)[0],
    author: data.owner || repoId.split('/')[0],
    description: data.description || '',
    readme: cleanReadme(data.readme || ''),
    avatarUrl: typeof data.Avatar === 'string' && /^https?:\/\//.test(data.Avatar) ? data.Avatar : null,
    downloads: data.downloads ?? 0,
    likes: data.likes ?? 0,
    license: data.license ?? '',
    pipelineTag: Array.isArray(data.tasks) ? data.tasks[0] ?? '' : '',
    tags: Array.isArray(data.tags) ? data.tags.slice(0, 20) : [],
    updatedAt: data.last_modified ?? null,
    createdAt: data.created_at ?? null,
    files: ggufFiles,
  }
}

async function fetchHuggingFaceDetail(repoId) {
  const encoded = encodeRepo(repoId)
  const [detail, tree] = await Promise.all([
    fetchJson(`https://huggingface.co/api/models/${encoded}`, { timeoutMs: 20000 }),
    fetchJson(`https://huggingface.co/api/models/${encoded}/tree/main?recursive=true`, { timeoutMs: 25000 }),
  ])
  const rawFiles = Array.isArray(tree) ? tree : []
  const ggufFiles = rawFiles.filter(f => f?.type === 'file' && /\.gguf$/i.test(String(f.path ?? ''))).map(f => ({ path: String(f.path), size: Number(f.size) || 0 }))
  const tags = Array.isArray(detail?.tags) ? detail.tags : []
  const licenseTag = tags.find(tag => /^license:/i.test(String(tag)))
  let readme = ''
  try {
    const response = await fetch(`https://huggingface.co/${encoded}/raw/main/README.md`, { headers: { 'user-agent': 'dsh-simple-model/1.0' }, signal: AbortSignal.timeout(8000) })
    if (response.ok) readme = cleanReadme(await response.text())
  } catch { /* README is optional */ }
  return {
    id: detail?.id || repoId,
    name: repoId.split('/').slice(-1)[0],
    author: detail?.author || repoId.split('/')[0],
    description: '',
    readme,
    avatarUrl: null,
    downloads: detail?.downloads ?? 0,
    likes: detail?.likes ?? 0,
    license: licenseTag ? String(licenseTag).slice(8) : '',
    pipelineTag: detail?.pipeline_tag ?? '',
    tags: tags.slice(0, 20),
    updatedAt: detail?.lastModified ?? null,
    createdAt: detail?.createdAt ?? null,
    files: ggufFiles,
  }
}

/** Detailed provider metadata plus GGUF quantisation choices with device-fit verdicts. */
export async function getModelDetail({ provider: rawProvider, repoId: rawRepoId, system }) {
  const provider = normalizeProvider(rawProvider)
  const repoId = validateRepoId(rawRepoId)
  const detail = provider === 'modelscope' ? await fetchModelScopeDetail(repoId) : await fetchHuggingFaceDetail(repoId)
  const groups = groupGgufFiles(detail.files)
  const withFit = groups.map(group => {
    const fit = checkEstimatedFileFit(group.size, system)
    return {
      key: group.key,
      quant: group.quant,
      label: group.label,
      fileName: group.fileName,
      files: group.files,
      size: group.size,
      fits: fit.fits,
      requiredBytes: fit.requiredBytes,
      usableBytes: fit.usableBytes,
    }
  })
  const preferred = withFit.find(group => group.fits) ?? withFit[0] ?? null
  const runnable = withFit.length > 0
  const description = shortDescription(detail.description, 200) || buildSummary({
    ...detail, description: '', tags: detail.tags, pipelineTag: detail.pipelineTag, downloads: detail.downloads, license: detail.license,
  }, 'all', provider)
  return {
    provider,
    id: detail.id,
    name: detail.name,
    author: detail.author,
    description,
    readme: detail.readme,
    avatarText: initialsFor(detail.name || detail.id),
    avatarUrl: detail.avatarUrl,
    downloads: detail.downloads,
    likes: detail.likes,
    license: detail.license,
    pipelineTag: detail.pipelineTag,
    tags: detail.tags,
    updatedAt: detail.updatedAt,
    createdAt: detail.createdAt,
    runnable,
    groups: withFit,
    recommendedKey: preferred?.key ?? null,
    anyFits: withFit.some(group => group.fits),
    device: {
      usableBytes: system?.totalUsableBytes ?? 0,
      totalMemoryBytes: system?.memory?.totalBytes ?? 0,
      gpuName: system?.primaryGpu?.name ?? null,
      vramBytes: system?.totalVramBytes ?? 0,
    },
  }
}

function downloadUrl(provider, repoId, filePath) {
  const repo = encodeRepo(repoId)
  const file = encodePath(filePath)
  if (provider === 'modelscope') return `https://modelscope.cn/models/${repo}/resolve/master/${file}`
  return `https://huggingface.co/${repo}/resolve/main/${file}?download=true`
}

function abortError() {
  return Object.assign(new Error('下载已取消'), { name: 'AbortError', code: 'ABORTED' })
}

function cleanupDir(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
}

export class DownloadManager {
  constructor({ store, getSystem, logger, onChanged }) {
    this.store = store
    this.getSystem = getSystem
    this.logger = logger
    this.onChanged = onChanged
    this.active = new Map()
    this.disposed = false
  }

  publicJobs() {
    return this.store.get().downloads.slice(-20).map(job => ({
      id: job.id,
      provider: job.provider,
      repoId: job.repoId,
      name: job.name,
      quant: job.quant ?? null,
      totalBytes: job.totalBytes ?? 0,
      downloadedBytes: job.downloadedBytes ?? 0,
      status: job.status,
      error: job.error ?? null,
      modelId: job.modelId ?? null,
      createdAt: job.createdAt ?? null,
      updatedAt: job.updatedAt ?? null,
      speedBytesPerSec: job.speedBytesPerSec ?? 0,
    }))
  }

  async start(input) {
    if (this.disposed) throw httpError(503, '插件正在关闭，无法开始下载')
    const provider = normalizeProvider(input?.provider)
    const repoId = validateRepoId(input?.repoId)
    const files = Array.isArray(input?.files) ? input.files : []
    if (files.length === 0 || files.length > 64) throw httpError(400, '下载文件列表无效')
    const cleanFiles = []
    let totalBytes = 0
    for (const file of files) {
      const filePath = String(file?.path ?? '')
      if (!filePath || filePath.includes('..') || filePath.startsWith('/') || extensionOf(filePath) !== '.gguf') {
        throw httpError(400, '只能下载 .gguf 模型文件')
      }
      const size = Number(file?.size)
      if (!Number.isFinite(size) || size <= 0) throw httpError(400, '模型文件大小无效')
      cleanFiles.push({ path: filePath, size })
      totalBytes += size
    }
    for (const [jobId, active] of this.active) {
      const job = this.store.getJob(jobId)
      if (job && job.repoId === repoId && job.status === 'downloading') throw httpError(409, '该模型正在下载中')
      if (!job) this.active.delete(jobId)
    }
    const system = await this.getSystem()
    const fit = checkEstimatedFileFit(totalBytes, system)
    if (!fit.fits) {
      throw httpError(400, '当前设备配置跑不动这个模型', { code: 'DEVICE_TOO_WEAK' })
    }
    const dir = modelsDir()
    fs.mkdirSync(dir, { recursive: true })
    const free = diskFreeBytes(dir)
    if (free !== null && free < totalBytes + 512 * MB) {
      throw httpError(507, `磁盘空间不足：需要约 ${(totalBytes / (1024 * MB)).toFixed(1)} MB，当前可用 ${(free / (1024 * MB)).toFixed(1)} MB`)
    }
    const jobId = randomId('dl')
    const modelId = randomId('m')
    const body = {
      id: jobId,
      provider,
      repoId,
      name: String(input?.name || repoId.split('/').slice(-1)[0]).slice(0, 200),
      quant: String(input?.quant ?? '').slice(0, 40) || null,
      files: cleanFiles,
      totalBytes,
      downloadedBytes: 0,
      status: 'downloading',
      error: null,
      modelId,
      dir: path.join(dir, modelId),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      speedBytesPerSec: 0,
    }
    fs.mkdirSync(body.dir, { recursive: true })
    this.store.addJob(body)
    const controller = new AbortController()
    this.active.set(jobId, { controller, modelId })
    this.onChanged?.()
    this.run(body, controller.signal).catch(error => {
      if (this.disposed) return
      this.logger?.warn?.(`simple-model: download ${jobId} failed: ${error?.message ?? error}`)
    }).finally(() => {
      this.active.delete(jobId)
      this.onChanged?.()
    })
    return { ok: true, job: this.publicJob(jobId) }
  }

  publicJob(jobId) {
    const job = this.store.getJob(jobId)
    if (!job) return null
    return {
      id: job.id, provider: job.provider, repoId: job.repoId, name: job.name, quant: job.quant,
      totalBytes: job.totalBytes, downloadedBytes: job.downloadedBytes, status: job.status,
      error: job.error, modelId: job.modelId, createdAt: job.createdAt, updatedAt: job.updatedAt,
      speedBytesPerSec: job.speedBytesPerSec,
    }
  }

  async run(job, signal) {
    let lastSave = 0
    let lastBytes = 0
    let lastTime = Date.now()
    const dir = job.dir
    try {
      let completedBytes = 0
      for (const file of job.files) {
        if (signal.aborted) throw abortError()
        const fileName = safeFileName(file.path, 'model.gguf')
        const dest = path.join(dir, fileName)
        const url = downloadUrl(job.provider, job.repoId, file.path)
        await this.downloadFile({ url, dest, signal, onBytes: bytesThisFile => {
          job.downloadedBytes = completedBytes + bytesThisFile
          const now = Date.now()
          const elapsed = (now - lastTime) / 1000
          if (elapsed >= 0.5) {
            const delta = job.downloadedBytes - lastBytes
            job.speedBytesPerSec = Math.max(0, Math.round(delta / elapsed))
            lastBytes = job.downloadedBytes
            lastTime = now
          }
          if (now - lastSave >= 1000) {
            lastSave = now
            job.updatedAt = now
            this.store.save()
          }
        } })
        completedBytes += file.size
        job.downloadedBytes = completedBytes
        job.updatedAt = Date.now()
        this.store.save()
      }
      const firstFile = path.join(dir, safeFileName(job.files[0].path, 'model.gguf'))
      let gguf
      try { gguf = readGgufMetadata(firstFile) } catch (error) { throw httpError(422, `下载的模型不是有效的 GGUF 文件：${error?.message ?? error}`) }
      const extraFiles = job.files.slice(1).map(file => path.join(dir, safeFileName(file.path, 'model.gguf')))
      const modelName = (gguf.name && gguf.name.trim()) || job.name || path.basename(firstFile)
      const model = {
        id: job.modelId,
        name: modelName.slice(0, 160),
        fileName: path.basename(firstFile),
        filePath: firstFile,
        extraFiles,
        size: job.totalBytes,
        format: 'gguf',
        gguf,
        overrides: { ...DEFAULT_OVERRIDES },
        addedAt: Date.now(),
        updatedAt: Date.now(),
        source: { provider: job.provider, repoId: job.repoId, quant: job.quant },
      }
      this.store.addModel(model)
      this.store.updateJob(job.id, { status: 'completed', downloadedBytes: job.totalBytes, error: null, updatedAt: Date.now(), speedBytesPerSec: 0 })
      this.onChanged?.()
    } catch (error) {
      const aborted = signal.aborted || error?.name === 'AbortError'
      if (!this.disposed) {
        cleanupDir(dir)
        this.store.updateJob(job.id, { status: aborted ? 'cancelled' : 'failed', error: aborted ? '已取消下载' : (error?.message ?? String(error)), updatedAt: Date.now(), speedBytesPerSec: 0 })
      } else {
        cleanupDir(dir)
        this.store.updateJob(job.id, { status: 'failed', error: '应用已关闭，下载已中断', updatedAt: Date.now(), speedBytesPerSec: 0 })
      }
      this.onChanged?.()
    }
  }

  async downloadFile({ url, dest, signal, onBytes }) {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    const part = `${dest}.part`
    let existing = 0
    try { existing = fs.statSync(part).size } catch { existing = 0 }
    const headers = { 'user-agent': 'dsh-simple-model/1.0', accept: '*/*' }
    if (existing > 0) headers.range = `bytes=${existing}-`
    if (/huggingface\.co/.test(url)) {
      const token = process.env.HF_TOKEN || process.env.HUGGING_FACE_HUB_TOKEN
      if (token) headers.authorization = `Bearer ${token}`
    }
    let response
    try {
      response = await fetch(url, { headers, signal, redirect: 'follow' })
    } catch (error) {
      if (signal.aborted) throw abortError()
      throw httpError(502, `下载请求失败：${error?.cause?.code || error?.message || error}`)
    }
    if (response.status === 416 && existing > 0) {
      // The partial already covers the whole file.
      fs.renameSync(part, dest)
      onBytes(existing)
      return
    }
    if (!response.ok) {
      const detail = response.status === 401 || response.status === 403 ? '（该模型可能需要登录或授权）' : ''
      throw httpError(502, `模型文件下载失败（HTTP ${response.status}）${detail}`)
    }
    const append = response.status === 206 && existing > 0
    const startAt = append ? existing : 0
    if (!append && existing > 0) { try { fs.rmSync(part, { force: true }) } catch { /* ignore */ } }
    const ws = fs.createWriteStream(part, { flags: append ? 'a' : 'w' })
    let wsError = null
    ws.on('error', error => { wsError = error })
    let written = startAt
    onBytes(written)
    try {
      if (!response.body) throw httpError(502, '模型提供商返回了空响应')
      for await (const chunk of response.body) {
        if (signal.aborted) throw abortError()
        if (wsError) throw wsError
        written += chunk.length
        if (!ws.write(chunk)) await once(ws, 'drain')
        onBytes(written)
      }
      await new Promise((resolve, reject) => {
        if (wsError) { reject(wsError); return }
        ws.end(() => resolve(undefined))
        ws.once('error', reject)
      })
    } catch (error) {
      try { ws.destroy() } catch { /* ignore */ }
      if (signal.aborted || error?.name === 'AbortError') throw abortError()
      throw error
    }
    fs.renameSync(part, dest)
  }

  cancel(jobId) {
    const active = this.active.get(jobId)
    if (active) {
      active.controller.abort()
      return true
    }
    const job = this.store.getJob(jobId)
    if (job && job.status === 'downloading') {
      this.store.updateJob(jobId, { status: 'cancelled', error: '已取消下载', updatedAt: Date.now() })
      return true
    }
    return false
  }

  async dispose() {
    this.disposed = true
    for (const active of this.active.values()) {
      try { active.controller.abort() } catch { /* ignore */ }
    }
    this.active.clear()
  }
}
