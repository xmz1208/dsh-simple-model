import test from 'node:test'
import assert from 'node:assert/strict'
import { computeAutoConfig, effectiveConfig, kvPerToken, checkEstimatedFileFit, estimateFileMemory } from '../lib/autoconfig.js'
import { fitWithEffective } from '../lib/llama.js'

const GB = 1024 * 1024 * 1024

function cpuSystem(totalMem = 16 * GB) {
  return {
    cpu: { logicalCores: 16, physicalCores: 8, threadsDefault: 8 },
    memory: { totalBytes: totalMem, freeBytes: totalMem / 2, reserveBytes: totalMem / 4, usableBytes: totalMem * 0.75 },
    primaryGpu: null, totalVramBytes: 0, gpuUsableBytes: 0, totalUsableBytes: totalMem * 0.75, unifiedMemory: false,
  }
}

function gpuSystem(vram = 8 * GB, totalMem = 16 * GB) {
  const base = cpuSystem(totalMem)
  base.primaryGpu = { name: 'Test GPU', vendor: 'nvidia', vramBytes: vram, discrete: true, unified: false }
  base.totalVramBytes = vram
  base.gpuUsableBytes = Math.round(vram * 0.85)
  base.totalUsableBytes = base.memory.usableBytes + base.gpuUsableBytes
  return base
}

function model(size = GB, layers = 32) {
  return {
    id: 'm', name: 'Model', size, overrides: {},
    gguf: { layers, contextLength: 131072, embeddingLength: 4096, headCount: 32, headCountKv: 8, keyLength: 128, valueLength: 128, quant: 'Q4_K_M' },
  }
}

test('CPU-only auto config disables GPU offload and uses safe cache types', () => {
  const config = computeAutoConfig(model(2 * GB), cpuSystem())
  assert.equal(config.nGpuLayers, 0)
  assert.equal(config.flashAttn, 'auto')
  assert.equal(config.cacheTypeK, 'f16')
  assert.equal(config.cacheTypeV, 'f16')
  assert.equal(config.parallel, 1)
  assert.equal(config.threads, 8)
  assert.ok(config.ctxSize >= 512 && config.ctxSize <= 32768)
  assert.ok(config.batchSize === 1024 || config.batchSize === 2048)
  assert.ok(config.ubatchSize <= config.batchSize)
})

test('GPU auto config offloads layers and enables quantized KV cache', () => {
  const config = computeAutoConfig(model(4 * GB), gpuSystem(8 * GB))
  assert.ok(config.nGpuLayers > 0)
  assert.equal(config.flashAttn, 'on')
  assert.equal(config.cacheTypeK, 'q8_0')
  assert.equal(config.cacheTypeV, 'q8_0')
  assert.ok(config.ctxSize >= 512)
})

test('overrides replace automatic values only when set', () => {
  const m = model(2 * GB)
  m.overrides = { ctxSize: 4096, threads: 2, flashAttn: 'off' }
  const config = effectiveConfig(m, cpuSystem())
  assert.equal(config.ctxSize, 4096)
  assert.equal(config.threads, 2)
  assert.equal(config.flashAttn, 'off')
  assert.equal(config.parallel, 1)
})

test('KV cache estimate grows with context and cache size', () => {
  const gguf = model().gguf
  const f16 = kvPerToken(gguf, 'f16', 'f16')
  const q8 = kvPerToken(gguf, 'q8_0', 'q8_0')
  assert.ok(f16 > q8 && q8 > 0)
  assert.equal(kvPerToken({}, 'f16', 'f16'), 0)
})

test('device fit check reports weak devices and accepts fitting models', () => {
  const weak = { ...cpuSystem(8 * GB), totalUsableBytes: 6 * GB }
  assert.equal(checkEstimatedFileFit(GB, weak).fits, true)
  assert.equal(checkEstimatedFileFit(12 * GB, weak).fits, false)
  assert.ok(estimateFileMemory(GB) > GB)
  const fit = fitWithEffective(model(GB), weak, computeAutoConfig(model(GB), weak))
  assert.equal(fit.fits, true)
  const tooBig = fitWithEffective(model(12 * GB), weak, computeAutoConfig(model(12 * GB), weak))
  assert.equal(tooBig.fits, false)
})
