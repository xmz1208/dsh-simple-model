/** Minimal GGUF metadata reader: reads only header and scalar metadata, never tensor data. */
import fs from 'node:fs'

const EMPTY = Buffer.alloc(0)
const SCALAR_SIZE = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 }

/** ggml_type file_type values used by llama.cpp (`general.file_type`). */
const FILE_TYPES = {
  0: 'F32', 1: 'F16', 2: 'Q4_0', 3: 'Q4_1', 4: 'Q4_1_SOME_F16', 5: 'Q8_0', 6: 'Q5_0', 7: 'Q5_1',
  8: 'Q2_K', 9: 'Q3_K_S', 10: 'Q3_K_M', 11: 'Q3_K_L', 12: 'Q4_K_S', 13: 'Q4_K_M',
  14: 'Q5_K_S', 15: 'Q5_K_M', 16: 'Q6_K', 17: 'IQ2_XXS', 18: 'IQ2_XS', 19: 'Q2_K_S',
  20: 'IQ3_XS', 21: 'IQ3_XXS', 22: 'IQ1_S', 23: 'IQ4_NL', 24: 'IQ3_S', 25: 'IQ3_M',
  26: 'IQ2_S', 27: 'IQ2_M', 28: 'IQ4_XS', 29: 'IQ1_M', 30: 'BF16', 31: 'Q4_0_4_4',
  32: 'Q4_0_4_8', 33: 'Q4_0_8_8', 34: 'TQ1_0', 35: 'TQ2_0', 36: 'MXFP4_MOE',
  37: 'Q4_0_4_4', 38: 'Q4_0_4_8', 39: 'Q4_0_8_8', 40: 'Q2_K',
}

export function quantLabel(fileType) {
  if (!Number.isFinite(fileType)) return null
  return FILE_TYPES[fileType] ?? `FT${fileType}`
}

class Reader {
  constructor(fd, size) {
    this.fd = fd
    this.size = size
    this.buf = EMPTY
    this.off = 0
    this.bufStart = 0
  }

  ensure(n) {
    if (this.off + n <= this.buf.length) return
    const keep = this.buf.length - this.off
    const target = Math.max(n, 256 * 1024)
    const nb = Buffer.allocUnsafe(target)
    if (keep > 0) this.buf.copy(nb, 0, this.off, this.buf.length)
    const filePos = this.bufStart + this.buf.length
    const want = Math.min(target - keep, Math.max(0, this.size - filePos))
    let got = 0
    while (got < want) {
      const read = fs.readSync(this.fd, nb, keep + got, want - got, filePos + got)
      if (!read) break
      got += read
    }
    this.bufStart += this.off
    this.buf = nb.subarray(0, keep + got)
    this.off = 0
    if (this.buf.length < n) throw new Error('unexpected end of GGUF file')
  }

  bytes(n) {
    if (n < 0 || !Number.isFinite(n)) throw new Error('invalid GGUF length')
    this.ensure(n)
    const out = Buffer.from(this.buf.subarray(this.off, this.off + n))
    this.off += n
    return out
  }

  skip(n) {
    if (!Number.isFinite(n) || n < 0) throw new Error('invalid GGUF skip')
    if (n === 0) return
    const avail = this.buf.length - this.off
    if (n <= avail) { this.off += n; return }
    const rest = n - avail
    this.bufStart += this.buf.length
    this.buf = EMPTY
    this.off = 0
    this.bufStart += rest
    if (this.bufStart > this.size) throw new Error('unexpected end of GGUF file')
  }

  u8() { return this.bytes(1)[0] }
  u16() { return this.bytes(2).readUInt16LE(0) }
  i16() { return this.bytes(2).readInt16LE(0) }
  u32() { return this.bytes(4).readUInt32LE(0) }
  i32() { return this.bytes(4).readInt32LE(0) }
  i8() { return this.bytes(1).readInt8(0) }
  f32() { return this.bytes(4).readFloatLE(0) }
  f64() { return this.bytes(8).readDoubleLE(0) }
  u64() {
    const value = this.bytes(8).readBigUInt64LE(0)
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('GGUF length exceeds safe integer range')
    return Number(value)
  }
  i64() {
    const value = this.bytes(8).readBigInt64LE(0)
    const n = Number(value)
    if (!Number.isSafeInteger(n)) throw new Error('GGUF integer exceeds safe integer range')
    return n
  }

  readString(maxBytes) {
    const len = this.u64()
    if (len > maxBytes) { this.skip(len); return undefined }
    return this.bytes(len).toString('utf8')
  }
}

function readScalar(reader, type) {
  switch (type) {
    case 0: return reader.u8()
    case 1: return reader.i8()
    case 2: return reader.u16()
    case 3: return reader.i16()
    case 4: return reader.u32()
    case 5: return reader.i32()
    case 6: return reader.f32()
    case 7: return reader.u8() !== 0
    case 10: return reader.u64()
    case 11: return reader.i64()
    case 12: return reader.f64()
    default: return undefined
  }
}

function skipArray(reader, itemType, count) {
  if (itemType === 8) {
    for (let i = 0; i < count; i++) {
      const len = reader.u64()
      reader.skip(len)
    }
    return
  }
  const size = SCALAR_SIZE[itemType]
  if (size === undefined) throw new Error(`unsupported GGUF array item type ${itemType}`)
  reader.skip(count * size)
}

function readValue(reader, type, keep) {
  switch (type) {
    case 0: { const v = reader.u8(); return keep ? v : undefined }
    case 1: { const v = reader.i8(); return keep ? v : undefined }
    case 2: { const v = reader.u16(); return keep ? v : undefined }
    case 3: { const v = reader.i16(); return keep ? v : undefined }
    case 4: { const v = reader.u32(); return keep ? v : undefined }
    case 5: { const v = reader.i32(); return keep ? v : undefined }
    case 6: { const v = reader.f32(); return keep ? v : undefined }
    case 7: { const v = reader.u8() !== 0; return keep ? v : undefined }
    case 8: {
      const v = reader.readString(keep ? 65536 : 0)
      return keep ? v : undefined
    }
    case 9: {
      const itemType = reader.u32()
      const count = reader.u64()
      // Per-layer arrays such as attention.head_count vary by layer; the first value
      // is the representative scalar used by the auto-config estimator.
      if (keep && count > 0 && itemType !== 8 && itemType !== 9 && SCALAR_SIZE[itemType] !== undefined) {
        const first = readScalar(reader, itemType)
        reader.skip((count - 1) * SCALAR_SIZE[itemType])
        return first
      }
      skipArray(reader, itemType, count)
      return undefined
    }
    case 10: { const v = reader.u64(); return keep ? v : undefined }
    case 11: { const v = reader.i64(); return keep ? v : undefined }
    case 12: { const v = reader.f64(); return keep ? v : undefined }
    default: throw new Error(`unsupported GGUF metadata type ${type}`)
  }
}

function isInterestingKey(key) {
  if (key === 'general.architecture' || key === 'general.name' || key === 'general.file_type'
    || key === 'general.quantization_version' || key === 'general.size_label' || key === 'general.description'
    || key === 'general.author' || key === 'general.license') return true
  return /\.(block_count|context_length|embedding_length|head_count|head_count_kv|key_length|value_length|attention\.key_length|attention\.value_length|expert_count|expert_used_count|layer_count)$/.test(key)
}

function positiveInt(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

/**
 * Read GGUF metadata from `filePath`. Throws a readable error for non-GGUF or truncated files.
 * @param {string} filePath
 * @returns {object} selected model metadata
 */
export function readGgufMetadata(filePath) {
  const fd = fs.openSync(filePath, 'r')
  try {
    const stat = fs.fstatSync(fd)
    const reader = new Reader(fd, stat.size)
    const magic = reader.bytes(4).toString('latin1')
    if (magic !== 'GGUF') throw new Error('not a GGUF file (bad magic)')
    const version = reader.u32()
    if (version < 1 || version > 3) throw new Error(`unsupported GGUF version ${version}`)
    const tensorCount = version === 1 ? reader.u32() : reader.u64()
    const kvCount = version === 1 ? reader.u32() : reader.u64()
    const meta = {}
    for (let i = 0; i < kvCount; i++) {
      const key = reader.readString(1024)
      if (key === undefined || key.length === 0) throw new Error('invalid GGUF metadata key')
      const type = reader.u32()
      const keep = isInterestingKey(key)
      const value = readValue(reader, type, keep)
      if (keep && value !== undefined) meta[key] = value
    }
    const architecture = typeof meta['general.architecture'] === 'string' ? meta['general.architecture'] : ''
    const field = name => architecture ? meta[`${architecture}.${name}`] : undefined
    const fileType = Number.isFinite(meta['general.file_type']) ? meta['general.file_type'] : null
    return {
      version,
      tensorCount,
      kvCount,
      architecture: architecture || null,
      name: typeof meta['general.name'] === 'string' && meta['general.name'].trim() ? meta['general.name'].trim() : null,
      description: typeof meta['general.description'] === 'string' ? meta['general.description'].slice(0, 2000) : null,
      author: typeof meta['general.author'] === 'string' ? meta['general.author'] : null,
      license: typeof meta['general.license'] === 'string' ? meta['general.license'] : null,
      fileType,
      quant: quantLabel(fileType),
      quantizationVersion: Number.isFinite(meta['general.quantization_version']) ? meta['general.quantization_version'] : null,
      layers: positiveInt(field('block_count') ?? field('layer_count')),
      contextLength: positiveInt(field('context_length')),
      embeddingLength: positiveInt(field('embedding_length')),
      headCount: positiveInt(field('attention.head_count') ?? field('head_count')),
      headCountKv: positiveInt(field('attention.head_count_kv') ?? field('head_count_kv') ?? field('attention.head_count') ?? field('head_count')),
      keyLength: positiveInt(field('attention.key_length') ?? field('key_length')),
      valueLength: positiveInt(field('attention.value_length') ?? field('value_length')),
      expertCount: positiveInt(field('expert_count')),
      expertUsedCount: positiveInt(field('expert_used_count')),
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    }
  } finally {
    fs.closeSync(fd)
  }
}

export function looksLikeGguf(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r')
    try {
      const buf = Buffer.alloc(4)
      return fs.readSync(fd, buf, 0, 4, 0) === 4 && buf.toString('latin1') === 'GGUF'
    } finally { fs.closeSync(fd) }
  } catch { return false }
}
