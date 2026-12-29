/** Durable JSON state for imported models, parameter overrides and download jobs. */
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_OVERRIDES, OVERRIDE_KEYS } from './constants.js'
import { dataDir, stateFile } from './util.js'

function emptyState() {
  return { version: 1, models: [], downloads: [], settings: {} }
}

function normalizeOverrides(raw) {
  const out = { ...DEFAULT_OVERRIDES }
  if (raw && typeof raw === 'object') {
    for (const key of OVERRIDE_KEYS) {
      if (raw[key] !== undefined && raw[key] !== null) out[key] = raw[key]
    }
  }
  return out
}

function normalizeModel(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.filePath !== 'string') return null
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : path.basename(raw.filePath),
    fileName: typeof raw.fileName === 'string' ? raw.fileName : path.basename(raw.filePath),
    filePath: raw.filePath,
    extraFiles: Array.isArray(raw.extraFiles) ? raw.extraFiles.filter(x => typeof x === 'string') : [],
    size: Number.isFinite(raw.size) ? raw.size : 0,
    format: 'gguf',
    gguf: raw.gguf && typeof raw.gguf === 'object' ? raw.gguf : {},
    overrides: normalizeOverrides(raw.overrides),
    addedAt: Number.isFinite(raw.addedAt) ? raw.addedAt : Date.now(),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    source: raw.source && typeof raw.source === 'object' ? raw.source : undefined,
  }
}

export class StateStore {
  constructor(file = stateFile(), logger = undefined) {
    this.file = file
    this.logger = logger
    this.state = this.load()
  }

  load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      if (!parsed || typeof parsed !== 'object') return emptyState()
      const state = emptyState()
      state.models = Array.isArray(parsed.models) ? parsed.models.map(normalizeModel).filter(Boolean) : []
      state.settings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}
      state.downloads = Array.isArray(parsed.downloads) ? parsed.downloads.filter(job => job && typeof job.id === 'string').map(job => {
        if (job.status === 'downloading' || job.status === 'queued') {
          return { ...job, status: 'failed', error: '下载被中断（应用已关闭）', updatedAt: Date.now() }
        }
        return job
      }).slice(-30) : []
      return state
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        try {
          fs.mkdirSync(path.dirname(this.file), { recursive: true })
          fs.copyFileSync(this.file, `${this.file}.corrupt-${Date.now()}`)
        } catch { /* ignore backup failure */ }
        this.logger?.warn?.(`simple-model: state file could not be read, starting fresh (${error?.message ?? error})`)
      }
      return emptyState()
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8')
    fs.renameSync(tmp, this.file)
  }

  get() {
    return this.state
  }

  getModel(id) {
    return this.state.models.find(model => model.id === id)
  }

  addModel(model) {
    this.state.models.push(model)
    this.save()
    return model
  }

  updateModel(id, patch) {
    const model = this.getModel(id)
    if (!model) return null
    Object.assign(model, patch, { updatedAt: Date.now() })
    this.save()
    return model
  }

  removeModel(id) {
    const before = this.state.models.length
    this.state.models = this.state.models.filter(model => model.id !== id)
    if (this.state.models.length !== before) this.save()
    return this.state.models.length !== before
  }

  getJob(id) {
    return this.state.downloads.find(job => job.id === id)
  }

  addJob(job) {
    this.state.downloads.push(job)
    if (this.state.downloads.length > 30) this.state.downloads = this.state.downloads.slice(-30)
    this.save()
    return job
  }

  updateJob(id, patch) {
    const job = this.getJob(id)
    if (!job) return null
    Object.assign(job, patch, { updatedAt: Date.now() })
    this.save()
    return job
  }

  removeJob(id) {
    const before = this.state.downloads.length
    this.state.downloads = this.state.downloads.filter(job => job.id !== id)
    if (this.state.downloads.length !== before) this.save()
  }

  ensureDirs() {
    fs.mkdirSync(dataDir(), { recursive: true })
    fs.mkdirSync(path.join(dataDir(), 'models'), { recursive: true })
  }
}
