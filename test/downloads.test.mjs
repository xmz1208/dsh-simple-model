import test from 'node:test'
import assert from 'node:assert/strict'
import { groupGgufFiles, buildSearchQueries } from '../lib/downloads.js'

test('groups split GGUF shards and skips mmproj/other files', () => {
  const groups = groupGgufFiles([
    { path: 'q4/model-Q4_K_M-00002-of-00002.gguf', size: 1000 },
    { path: 'q4/model-Q4_K_M-00001-of-00002.gguf', size: 1200 },
    { path: 'model-Q4_K_M.gguf', size: 5000 },
    { path: 'mmproj-model-f16.gguf', size: 900 },
    { path: 'README.md', size: 50 },
    { path: 'broken.gguf', size: 0 },
  ])
  assert.equal(groups.length, 2)
  const single = groups.find(g => g.quant === 'Q4_K_M' && g.size === 5000)
  assert.ok(single)
  const split = groups.find(g => g.size === 2200)
  assert.ok(split)
  assert.equal(split.files.length, 2)
  assert.match(split.files[0].path, /00001-of-00002/)
  assert.equal(split.fileName, 'model-Q4_K_M-00001-of-00002.gguf')
})

test('prefers Q4_K_M over lower-ranked quantizations', () => {
  const groups = groupGgufFiles([
    { path: 'model-Q8_0.gguf', size: 9000 },
    { path: 'model-Q4_K_M.gguf', size: 5000 },
    { path: 'model-Q2_K.gguf', size: 3000 },
  ])
  assert.equal(groups[0].quant, 'Q4_K_M')
})

test('search queries stay inside the selected category', () => {
  assert.deepEqual(buildSearchQueries('modelscope', 'all', 'qwen'), ['qwen GGUF'])
  assert.deepEqual(buildSearchQueries('huggingface', 'all', 'qwen'), ['qwen'])
  const codeHf = buildSearchQueries('huggingface', 'code', '')
  assert.ok(codeHf.length > 0 && codeHf.every(q => /coder|code/i.test(q))
    || codeHf.some(q => /coder/i.test(q)))
  const codeWithQuery = buildSearchQueries('huggingface', 'code', 'qwen')
  assert.deepEqual(codeWithQuery, ['qwen coder'])
  const msCode = buildSearchQueries('modelscope', 'code', 'qwen')
  assert.ok(msCode[0].includes('qwen') && /coder/i.test(msCode[0]))
  assert.ok(msCode.every(q => /gguf/i.test(q)))
})
