/** Small shared helpers: paths, JSON responses, HTTP fetching and validation. */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'

/** Same resolution as DSH home-paths: `$DSH_HOME` else `~/.dsh`. */
export function resolveDshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim()
  return path.join(os.homedir(), '.dsh')
}

export function dataDir() {
  return path.join(resolveDshHome(), 'simple-model')
}

export function modelsDir() {
  return path.join(dataDir(), 'models')
}

export function stateFile() {
  return path.join(dataDir(), 'state.json')
}

export function randomId(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`
}

export function sha1(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex')
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export function formatBytes(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let index = 0
  let size = value
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index++ }
  const digits = size >= 100 || index === 0 ? 0 : size >= 10 ? 1 : 2
  return `${size.toFixed(digits)} ${units[index]}`
}

/** A filesystem-safe basename that keeps the original extension. */
export function safeFileName(input, fallback = 'model.gguf') {
  const base = path.basename(String(input ?? '').replace(/\\/g, '/'))
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '').trim().slice(0, 180)
  return cleaned || fallback
}

export function isPathInside(base, target) {
  const resolvedBase = path.resolve(base)
  const resolvedTarget = path.resolve(target)
  const rel = path.relative(resolvedBase, resolvedTarget)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

export function readJsonBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', chunk => {
      size += chunk.length
      if (size > limit) {
        reject(Object.assign(new Error('request body too large'), { statusCode: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (size === 0) { resolve({}); return }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('invalid JSON body'), { statusCode: 400 }))
          return
        }
        resolve(parsed)
      } catch {
        reject(Object.assign(new Error('invalid JSON body'), { statusCode: 400 }))
      }
    })
    req.on('error', reject)
    req.on('aborted', () => reject(Object.assign(new Error('request aborted'), { statusCode: 499 })))
  })
}

export function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.length),
    'cache-control': 'no-store',
  })
  res.end(body)
}

export function sendError(res, status, message, extra = {}) {
  sendJson(res, status, { ok: false, message, ...extra })
}

export function httpError(status, message, extra = {}) {
  return Object.assign(new Error(message), { statusCode: status, extra })
}

/** Fetch JSON with a bounded timeout, translating failures into readable errors. */
export async function fetchJson(url, { headers = {}, timeoutMs = 20000, method = 'GET' } = {}) {
  let response
  try {
    response = await fetch(url, {
      method,
      headers: { accept: 'application/json', 'user-agent': 'dsh-simple-model/1.0', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? '请求超时' : (error?.cause?.code || error?.message || '网络错误')
    throw httpError(502, `无法连接模型提供商：${reason}`, { code: 'UPSTREAM_NETWORK' })
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    let detail = ''
    try { detail = JSON.parse(text)?.error?.message || JSON.parse(text)?.message || '' } catch { detail = text.slice(0, 160) }
    throw httpError(response.status === 404 ? 404 : 502, `模型提供商返回错误（${response.status}）${detail ? `：${detail}` : ''}`, { code: 'UPSTREAM_HTTP', upstreamStatus: response.status })
  }
  const text = await response.text()
  try { return JSON.parse(text) } catch {
    throw httpError(502, '模型提供商返回了无法解析的数据', { code: 'UPSTREAM_PARSE' })
  }
}

export function extensionOf(name) {
  const lower = String(name ?? '').toLowerCase()
  const index = lower.lastIndexOf('.')
  return index >= 0 ? lower.slice(index) : ''
}

export function diskFreeBytes(targetDir) {
  try {
    const stats = fs.statfsSync(targetDir)
    return Number(stats.bavail) * Number(stats.bsize)
  } catch {
    return null
  }
}
