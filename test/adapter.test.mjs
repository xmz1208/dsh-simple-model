import test from 'node:test'
import assert from 'node:assert/strict'
import { toOpenAiMessages, toOpenAiTools, mapUsage, streamOpenAiSse, SimpleModelAdapter } from '../lib/adapter.js'

async function collect(iterator) {
  const chunks = []
  for await (const chunk of iterator) chunks.push(chunk)
  return chunks
}

test('converts DSH history to OpenAI chat messages', () => {
  const messages = toOpenAiMessages({
    system: 'top system',
    messages: [
      { role: 'system', content: [{ type: 'text', text: 'leading' }] },
      { role: 'user', content: [{ type: 'text', text: 'hello' }, { type: 'image', attachment: {} }] },
      { role: 'assistant', content: [{ type: 'reasoning', text: 'hidden' }, { type: 'text', text: 'calling' }, { type: 'tool-call', id: 'call_1', name: 'bash', arguments: '{"cmd":"ls"}' }] },
      { role: 'tool', toolCallId: 'call_1', content: [{ type: 'text', text: 'file.txt' }] },
      { role: 'developer', content: [{ type: 'tool-addition', toolName: 'x' }] },
      { role: 'developer', content: [{ type: 'text', text: 'later system' }] },
    ],
  })
  assert.equal(messages[0].role, 'system')
  assert.match(messages[0].content, /top system/)
  assert.match(messages[0].content, /leading/)
  assert.equal(messages[1].role, 'user')
  assert.match(messages[1].content, /hello/)
  assert.match(messages[1].content, /image omitted/)
  assert.equal(messages[2].role, 'assistant')
  assert.equal(messages[2].content, 'calling')
  assert.equal(messages[2].tool_calls[0].function.name, 'bash')
  assert.equal(messages[3].role, 'tool')
  assert.equal(messages[3].tool_call_id, 'call_1')
  assert.equal(messages[4].role, 'user')
  assert.match(messages[4].content, /later system/)
})

test('converts tool declarations and filters deferred tools', () => {
  const tools = toOpenAiTools([
    { name: 'bash', description: 'run', parameters: { type: 'object' } },
    { name: 'deferred', description: '', parameters: {}, deferLoading: true },
  ])
  assert.equal(tools.length, 1)
  assert.equal(tools[0].type, 'function')
  assert.equal(tools[0].function.name, 'bash')
  assert.deepEqual(toOpenAiTools(undefined), [])
})

test('maps disjoint token usage', () => {
  const usage = mapUsage({ prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, prompt_tokens_details: { cached_tokens: 2 }, completion_tokens_details: { reasoning_tokens: 3 } })
  assert.deepEqual(usage, { inputTokens: 8, outputTokens: 5, totalTokens: 15, cacheReadTokens: 2, reasoningTokens: 3 })
  assert.equal(mapUsage(null), undefined)
})

test('streams reasoning, text, tool calls, usage and finish chunks from SSE', async () => {
  const frames = [
    { choices: [{ delta: { reasoning_content: 'think' } }] },
    { choices: [{ delta: { content: 'Hi' } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'bash', arguments: '{"cmd":' } }] } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '"ls"}' } }] } }] },
    { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
    { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, prompt_tokens_details: { cached_tokens: 2 } } },
  ]
  const sse = frames.map(frame => 'data: ' + JSON.stringify(frame)).join('\n\n') + '\n\ndata: [DONE]\n\n'
  const response = new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  const chunks = await collect(streamOpenAiSse({ response, signal: undefined, modelId: 'm1' }))
  const starts = chunks.filter(c => c.type === 'block-start').map(c => c.blockType)
  assert.deepEqual(starts, ['reasoning', 'text', 'tool-call'])
  assert.equal(chunks.filter(c => c.type === 'reasoning-delta').map(c => c.text).join(''), 'think')
  assert.equal(chunks.filter(c => c.type === 'text-delta').map(c => c.text).join(''), 'Hi')
  const toolEnd = chunks.find(c => c.type === 'block-end' && c.block.type === 'tool-call')
  assert.equal(toolEnd.block.id, 'call_1')
  assert.equal(toolEnd.block.name, 'bash')
  assert.equal(toolEnd.block.arguments, '{"cmd":"ls"}')
  const usage = chunks.find(c => c.type === 'usage')
  assert.equal(usage.usage.inputTokens, 8)
  assert.equal(usage.usage.cacheReadTokens, 2)
  const finish = chunks[chunks.length - 1]
  assert.equal(finish.type, 'finish')
  assert.equal(finish.reason.kind, 'tool-calls')
})

test('reports SSE error payloads as a finish error', async () => {
  const sse = 'data: ' + JSON.stringify({ error: { message: 'boom' } }) + '\n\n'
  const response = new Response(sse, { status: 200 })
  const chunks = await collect(streamOpenAiSse({ response, signal: undefined, modelId: 'm1' }))
  const finish = chunks[chunks.length - 1]
  assert.equal(finish.type, 'finish')
  assert.equal(finish.reason.kind, 'error')
  assert.match(finish.reason.failure.message, /boom/)
})

test('adapter reports a clear failure when the model is not running', async () => {
  const adapter = new SimpleModelAdapter({ runningModelIds: () => [], getModel: () => undefined, getServerPort: () => null, getSystem: async () => ({}) })
  const chunks = await collect(adapter.stream({ provider: 'simple-model', model: 'm1', messages: [] }))
  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].reason.failure.code, 'INVALID_CONFIG')
  assert.equal(adapter.providerInfo('simple-model').name, 'dsh-simple-model')
  assert.equal(typeof adapter.providerRetryPolicy, 'function')
  assert.equal(adapter.providerRetryPolicy('simple-model'), undefined)
  assert.equal(typeof adapter.imageRequestPricing, 'function')
  assert.equal(adapter.imageRequestPricing('simple-model', 'm1'), undefined)
  assert.equal(typeof adapter.imageRequestTarget, 'function')
})
