import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { readGgufMetadata, looksLikeGguf, quantLabel } from '../lib/gguf.js'
import { makeTempDir, writeGguf } from './helpers.mjs'

test('reads GGUF metadata and skips arrays', () => {
  const dir = makeTempDir()
  try {
    const file = writeGguf(dir, 'model.gguf', { name: 'Smol Test', fileType: 15, layers: 30, contextLength: 8192, embeddingLength: 576, headCount: 9, headCountKv: 3 })
    assert.equal(looksLikeGguf(file), true)
    const meta = readGgufMetadata(file)
    assert.equal(meta.version, 3)
    assert.equal(meta.architecture, 'llama')
    assert.equal(meta.name, 'Smol Test')
    assert.equal(meta.fileType, 15)
    assert.equal(meta.quant, 'Q5_K_M')
    assert.equal(meta.layers, 30)
    assert.equal(meta.contextLength, 8192)
    assert.equal(meta.embeddingLength, 576)
    assert.equal(meta.headCount, 9)
    assert.equal(meta.headCountKv, 3)
    assert.equal(meta.keyLength, 128)
    assert.equal(meta.valueLength, 128)
    assert.equal(meta.tensorCount, 0)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('rejects non-GGUF and truncated files', () => {
  const dir = makeTempDir()
  try {
    const bad = path.join(dir, 'bad.gguf')
    fs.writeFileSync(bad, 'not a model')
    assert.equal(looksLikeGguf(bad), false)
    assert.throws(() => readGgufMetadata(bad), /not a GGUF file/)
    const truncated = path.join(dir, 'trunc.gguf')
    fs.writeFileSync(truncated, Buffer.from('GGUF'))
    assert.throws(() => readGgufMetadata(truncated), /unexpected end/)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('quant labels include common types', () => {
  assert.equal(quantLabel(13), 'Q4_K_M')
  assert.equal(quantLabel(15), 'Q5_K_M')
  assert.equal(quantLabel(2), 'Q4_0')
  assert.equal(quantLabel(null), null)
})
