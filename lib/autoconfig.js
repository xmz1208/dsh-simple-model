/** Automatic llama-server parameter selection and device-fit estimates. */
import { clamp } from './util.js'

const MB = 1024 * 1024

/** Approximate bytes per KV element for supported --cache-type-* values. */
const KV_ELEMENT_BYTES = {
  f16: 2, bf16: 2, q8_0: 1.0625, q4_0: 0.5625, q4_1: 0.625,
  iq4_nl: 0.5, q5_0: 0.6875, q5_1: 0.75,
}

export function kvBytesPerElement(cacheType) {
  return KV_ELEMENT_BYTES[cacheType] ?? 2
}

/** Estimated KV cache bytes per context token for one GGUF model. */
export function kvPerToken(gguf, cacheTypeK, cacheTypeV) {
  const layers = Number(gguf?.layers) || 0
  if (layers <= 0) return 0
  const heads = Number(gguf?.headCount) || 0
  const kvHeads = Number(gguf?.headCountKv) || heads || 8
  const headDim = Number(gguf?.keyLength) || (Number(gguf?.embeddingLength) && heads ? Math.ceil(Number(gguf.embeddingLength) / heads) : 128)
  const valueDim = Number(gguf?.valueLength) || headDim
  const bytesK = kvHeads * headDim * kvBytesPerElement(cacheTypeK)
  const bytesV = kvHeads * valueDim * kvBytesPerElement(cacheTypeV)
  return layers * (bytesK + bytesV)
}

const CONTEXT_STEPS = [32768, 16384, 8192, 4096, 2048, 1024, 512]

function discreteGpu(system) {
  const gpu = system?.primaryGpu
  if (!gpu) return null
  if (gpu.unified) return gpu
  if (!gpu.discrete || !(gpu.vramBytes > 0)) return null
  return gpu
}

/**
 * Pick llama-server parameters from model metadata and machine capability.
 * @param {object} model - stored model entry (with gguf metadata and size)
 * @param {object} system - result of detectSystem()
 */
export function computeAutoConfig(model, system) {
  const gguf = model.gguf ?? {}
  const fileSize = Math.max(0, Number(model.size) || Number(gguf.size) || 0)
  const layers = Math.max(1, Number(gguf.layers) || 32)
  const modelCtx = Math.max(512, Number(gguf.contextLength) || 4096)
  const gpu = discreteGpu(system)
  const threads = Math.max(1, Math.min(Number(system?.cpu?.threadsDefault) || 4, Number(system?.cpu?.logicalCores) || 8))
  const totalMem = Number(system?.memory?.totalBytes) || 8 * 1024 * MB

  const useGpu = Boolean(gpu && (gpu.unified || gpu.vramBytes >= 512 * MB))
  const flashAttn = useGpu ? 'on' : 'auto'
  const cacheTypeK = useGpu ? 'q8_0' : 'f16'
  const cacheTypeV = useGpu ? 'q8_0' : 'f16'
  const kvToken = kvPerToken(gguf, cacheTypeK, cacheTypeV)

  const usable = Math.max(512 * MB, Number(system?.totalUsableBytes) || Math.max(512 * MB, totalMem * 0.7))
  const overhead = 384 * MB
  const weightsNeed = fileSize * 1.05
  const freeForKv = usable - weightsNeed - overhead
  let ctxLimit = modelCtx
  if (kvToken > 0) {
    const maxTokens = Math.floor(Math.max(0, freeForKv) / kvToken)
    if (maxTokens > 0) ctxLimit = Math.min(ctxLimit, maxTokens)
  }
  let ctxSize = 512
  for (const step of CONTEXT_STEPS) {
    if (step <= modelCtx && step <= ctxLimit) { ctxSize = step; break }
  }
  if (ctxLimit < 512) ctxSize = Math.max(128, Math.min(modelCtx, ctxLimit || 128))

  let nGpuLayers = 0
  if (gpu) {
    if (gpu.unified) {
      nGpuLayers = layers + 1
    } else {
      const vramBudget = Math.max(0, gpu.vramBytes * 0.9)
      const kvForCtx = kvToken * ctxSize
      if (fileSize * 1.03 + kvForCtx + 192 * MB <= vramBudget) {
        nGpuLayers = layers + 1
      } else {
        const perLayer = (fileSize / layers) + (kvToken * ctxSize / layers)
        if (perLayer > 0) nGpuLayers = Math.floor(Math.max(0, vramBudget - 128 * MB) / perLayer)
        nGpuLayers = clamp(nGpuLayers, 0, layers + 1)
        if (nGpuLayers < 2) nGpuLayers = 0
      }
    }
  }

  const batchSize = fileSize > totalMem * 0.4 || totalMem < 6 * 1024 * MB ? 1024 : 2048
  const ubatchSize = batchSize >= 2048 ? 512 : 256

  return {
    nGpuLayers,
    ctxSize,
    flashAttn,
    cacheTypeK,
    cacheTypeV,
    batchSize,
    ubatchSize,
    parallel: 1,
    threads,
  }
}

/** Merge automatic values with user overrides (null means automatic). */
export function effectiveConfig(model, system) {
  const auto = computeAutoConfig(model, system)
  const overrides = model.overrides ?? {}
  const result = { ...auto }
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== null && value !== undefined) result[key] = value
  }
  return result
}

/** Estimate memory needed to load a GGUF of `fileSize` bytes without metadata. */
export function estimateFileMemory(fileSize) {
  return Math.round(fileSize * 1.18 + 384 * MB)
}

export function checkEstimatedFileFit(fileSize, system) {
  const requiredBytes = estimateFileMemory(fileSize)
  const usableBytes = Math.max(512 * MB, Number(system?.totalUsableBytes) || 0)
  return { fits: requiredBytes <= usableBytes, requiredBytes, usableBytes }
}

/** Detailed fit check for an imported model using its real metadata. */
export function checkModelFit(model, system) {
  const config = computeAutoConfig(model, system)
  const fileSize = Math.max(0, Number(model.size) || 0)
  const gguf = model.gguf ?? {}
  const kvToken = kvPerToken(gguf, config.cacheTypeK, config.cacheTypeV)
  const requiredBytes = Math.round(fileSize * 1.08 + 384 * MB + Math.max(0, kvToken * config.ctxSize))
  const usableBytes = Math.max(512 * MB, Number(system?.totalUsableBytes) || 0)
  return { fits: requiredBytes <= usableBytes, requiredBytes, usableBytes }
}
