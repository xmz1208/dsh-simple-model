/** Machine capability detection: CPU cores, RAM, and discrete GPU memory. */
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { clamp } from './util.js'

const execFileAsync = promisify(execFile)
const MB = 1024 * 1024
const GB = 1024 * MB

async function run(command, args, timeout = 5000) {
  try {
    const { stdout } = await execFileAsync(command, args, { timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 })
    return String(stdout ?? '')
  } catch {
    return ''
  }
}

async function physicalCores(logical) {
  try {
    if (process.platform === 'win32') {
      const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_Processor | Measure-Object -Property NumberOfCores -Sum).Sum'])
      const n = parseInt(out.trim(), 10)
      if (Number.isFinite(n) && n > 0) return Math.min(n, logical)
    } else if (process.platform === 'darwin') {
      const out = await run('sysctl', ['-n', 'hw.physicalcpu'])
      const n = parseInt(out.trim(), 10)
      if (Number.isFinite(n) && n > 0) return Math.min(n, logical)
    } else {
      const info = await run('lscpu', ['-p=Core,Socket'])
      const cores = new Set()
      for (const line of info.split('\n')) {
        if (!line || line.startsWith('#')) continue
        const [core, socket] = line.split(',')
        if (core) cores.add(`${socket ?? ''}:${core}`)
      }
      if (cores.size > 0) return Math.min(cores.size, logical)
    }
  } catch { /* fall through */ }
  return Math.max(1, Math.floor(logical / 2))
}

function vendorOf(name) {
  const lower = String(name ?? '').toLowerCase()
  if (lower.includes('nvidia')) return 'nvidia'
  if (lower.includes('amd') || lower.includes('radeon') || lower.includes('ati ')) return 'amd'
  if (lower.includes('intel')) return 'intel'
  if (lower.includes('apple')) return 'apple'
  return 'other'
}

function isVirtualAdapter(name) {
  return /virtual|remote|basic display|gameviewer|parsec|vmware|virtualbox|hyper-v|citrix|mirror|indirect display/i.test(String(name ?? ''))
}

async function nvidiaGpus() {
  const out = await run('nvidia-smi', ['--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'])
  if (!out.trim()) return []
  const gpus = []
  for (const line of out.trim().split(/\r?\n/)) {
    const parts = line.split(',').map(s => s.trim())
    if (parts.length < 2) continue
    const total = Number(parts[1])
    if (!Number.isFinite(total) || total <= 0) continue
    gpus.push({ name: parts[0] || 'NVIDIA GPU', vendor: 'nvidia', vramBytes: Math.round(total * MB), freeVramBytes: Number.isFinite(Number(parts[2])) ? Math.round(Number(parts[2]) * MB) : undefined, discrete: true })
  }
  return gpus
}

async function windowsGpus() {
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json -Compress'])
  if (!out.trim()) return []
  let list
  try { list = JSON.parse(out) } catch { return [] }
  if (!Array.isArray(list)) list = [list]
  const seen = new Set()
  const gpus = []
  for (const item of list) {
    const name = String(item?.Name ?? '').trim()
    if (!name || seen.has(name) || isVirtualAdapter(name)) continue
    seen.add(name)
    const vendor = vendorOf(name)
    const vram = Number(item?.AdapterRAM)
    const vramBytes = Number.isFinite(vram) && vram > 0 ? vram : 0
    gpus.push({ name, vendor, vramBytes, discrete: vendor === 'nvidia' || vendor === 'amd' })
  }
  return gpus
}

async function linuxGpus() {
  const gpus = []
  const pci = await run('bash', ['-lc', "lspci 2>/dev/null | grep -Ei 'vga|3d|display' || true"])
  const seen = new Set()
  for (const line of pci.split('\n')) {
    if (!line.trim()) continue
    const name = line.replace(/^.*?:\s*/, '').trim()
    if (!name || seen.has(name) || isVirtualAdapter(name)) continue
    seen.add(name)
    const vendor = vendorOf(name)
    gpus.push({ name, vendor, vramBytes: 0, discrete: vendor === 'nvidia' || vendor === 'amd' })
  }
  if (gpus.length > 0) {
    try {
      const fs = await import('node:fs')
      for (const gpu of gpus.filter(g => g.vendor === 'amd')) {
        for (let i = 0; i < 8; i++) {
          try {
            const raw = fs.readFileSync(`/sys/class/drm/card${i}/device/mem_info_vram_total`, 'utf8')
            const bytes = Number(raw.trim())
            if (Number.isFinite(bytes) && bytes > 0) { gpu.vramBytes = bytes; break }
          } catch { /* try next card */ }
        }
      }
    } catch { /* ignore */ }
  }
  return gpus
}

async function macGpus(totalBytes, cpuModel) {
  const appleSilicon = process.arch === 'arm64' || /apple/i.test(cpuModel)
  if (!appleSilicon) {
    const out = await run('system_profiler', ['SPDisplaysDataType', '-json'], 6000)
    if (out.includes('AMD') || out.includes('Radeon')) return [{ name: 'AMD GPU', vendor: 'amd', vramBytes: 0, discrete: true }]
    return []
  }
  return [{ name: 'Apple GPU', vendor: 'apple', vramBytes: Math.round(totalBytes * 0.6), discrete: false, unified: true }]
}

async function detectGpus(totalBytes, cpuModel) {
  let gpus = await nvidiaGpus()
  if (gpus.length === 0) {
    if (process.platform === 'win32') gpus = await windowsGpus()
    else if (process.platform === 'darwin') gpus = await macGpus(totalBytes, cpuModel)
    else gpus = await linuxGpus()
  }
  // NVIDIA driver may also report the adapter through CIM; prefer nvidia-smi totals.
  return gpus
}

function publicGpu(gpu) {
  return { name: gpu.name, vendor: gpu.vendor, vramBytes: gpu.vramBytes, discrete: Boolean(gpu.discrete), unified: Boolean(gpu.unified) }
}

export async function detectSystem() {
  const cpus = os.cpus()
  const logical = Math.max(1, os.availableParallelism ? os.availableParallelism() : cpus.length)
  const physical = await physicalCores(logical)
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const cpuModel = cpus[0]?.model?.trim() || os.arch()
  const allGpus = await detectGpus(totalMem, cpuModel)
  const gpus = allGpus.map(publicGpu)
  const discreteGpus = allGpus.filter(g => g.discrete && g.vramBytes > 0)
  const unifiedGpu = allGpus.find(g => g.unified)
  const primary = discreteGpus.sort((a, b) => b.vramBytes - a.vramBytes)[0] ?? unifiedGpu ?? null
  const reserve = clamp(Math.round(totalMem * 0.25), 1 * GB, 4 * GB)
  const ramUsable = Math.max(512 * MB, totalMem - reserve)
  const gpuUsable = unifiedGpu ? 0 : Math.round(discreteGpus.reduce((sum, g) => sum + g.vramBytes, 0) * 0.85)
  return {
    platform: process.platform,
    arch: process.arch,
    cpu: {
      model: cpuModel,
      logicalCores: logical,
      physicalCores: physical,
      threadsDefault: Math.max(1, Math.min(physical, logical, 32)),
    },
    memory: { totalBytes: totalMem, freeBytes: freeMem, reserveBytes: reserve, usableBytes: ramUsable },
    gpus,
    primaryGpu: primary ? publicGpu(primary) : null,
    totalVramBytes: primary ? primary.vramBytes : 0,
    totalUsableBytes: ramUsable + gpuUsable,
    gpuUsableBytes: gpuUsable,
    unifiedMemory: Boolean(unifiedGpu),
    detectedAt: Date.now(),
  }
}

let cached = null
let pending = null

/** Cached detection; failures degrade to a CPU-only profile instead of rejecting. */
export function getSystemInfo() {
  if (cached) return Promise.resolve(cached)
  if (!pending) {
    pending = detectSystem().then(info => { cached = info; return info }).catch(() => {
      const totalMem = os.totalmem()
      const logical = Math.max(1, os.cpus().length)
      cached = {
        platform: process.platform, arch: process.arch,
        cpu: { model: os.cpus()[0]?.model?.trim() || os.arch(), logicalCores: logical, physicalCores: Math.max(1, Math.floor(logical / 2)), threadsDefault: Math.max(1, Math.floor(logical / 2)) },
        memory: { totalBytes: totalMem, freeBytes: os.freemem(), reserveBytes: clamp(Math.round(totalMem * 0.25), GB, 4 * GB), usableBytes: Math.max(512 * MB, totalMem - clamp(Math.round(totalMem * 0.25), GB, 4 * GB)) },
        gpus: [], primaryGpu: null, totalVramBytes: 0, gpuUsableBytes: 0, totalUsableBytes: Math.max(512 * MB, totalMem - clamp(Math.round(totalMem * 0.25), GB, 4 * GB)), unifiedMemory: false, detectedAt: Date.now(),
      }
      return cached
    })
  }
  return pending
}

export function invalidateSystemCache() { cached = null; pending = null }

export function gpuLabel(gpu) {
  if (!gpu) return 'CPU'
  const vram = gpu.vramBytes > 0 ? ` ${(gpu.vramBytes / GB).toFixed(0)} GB` : ''
  return `${gpu.name}${vram}`
}
