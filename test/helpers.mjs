/** Test helpers: build a tiny GGUF file with metadata but no tensors. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b }
function u64(n) { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b }
function str(s) { const b = Buffer.from(String(s), 'utf8'); return Buffer.concat([u64(b.length), b]) }
function kv(key, type, value) { return Buffer.concat([str(key), u32(type), value]) }

export function makeGgufBuffer(options = {}) {
  const arch = options.arch ?? 'llama'
  const kvs = []
  const s = (key, value) => kvs.push(kv(key, 8, str(value)))
  const n = (key, value) => kvs.push(kv(key, 4, u32(value)))
  s('general.architecture', arch)
  s('general.name', options.name ?? 'Test Model')
  n('general.file_type', options.fileType ?? 13)
  n(`${arch}.block_count`, options.layers ?? 32)
  n(`${arch}.context_length`, options.contextLength ?? 8192)
  n(`${arch}.embedding_length`, options.embeddingLength ?? 4096)
  n(`${arch}.attention.head_count`, options.headCount ?? 32)
  n(`${arch}.attention.head_count_kv`, options.headCountKv ?? 8)
  n(`${arch}.attention.key_length`, options.keyLength ?? 128)
  n(`${arch}.attention.value_length`, options.valueLength ?? 128)
  // A non-interesting string array exercises the array-skipping path.
  const tokens = Buffer.concat([u32(8), u64(3), str('a'), str('bb'), str('ccc')])
  kvs.push(kv('tokenizer.ggml.tokens', 9, tokens))
  return Buffer.concat([
    Buffer.from('GGUF', 'latin1'), u32(3), u64(0), u64(kvs.length),
    ...kvs,
    Buffer.from([1, 2, 3, 4]),
  ])
}

export function makeTempDir(prefix = 'dsm-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

export function writeGguf(dir, name, options) {
  const file = path.join(dir, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, makeGgufBuffer(options))
  return file
}
