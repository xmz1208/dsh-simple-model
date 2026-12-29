/** LLM adapter that forwards DSH chat requests to a running llama-server (OpenAI-compatible SSE). */
import { PROVIDER_NAME, ROUTE } from './constants.js'
import { computeAutoConfig, effectiveConfig } from './autoconfig.js'

const ATTRIBUTION_FALLBACK = 'deepseek-harness/0.3 (+https://github.com/deepseek-ai/deepseek-harness)'
let attributionPromise = null

function attributionHeaders() {
  if (!attributionPromise) {
    attributionPromise = (async () => {
      try {
        const mod = await import('@deepseek-ai/dsh-llm')
        const headers = typeof mod.attributionHeaders === 'function' ? mod.attributionHeaders() : undefined
        if (headers && typeof headers === 'object') return headers
      } catch { /* fall back to literal attribution */ }
      return { 'user-agent': ATTRIBUTION_FALLBACK }
    })()
  }
  return attributionPromise
}

function textOf(content) {
  if (!Array.isArray(content)) return typeof content === 'string' ? content : ''
  const parts = []
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('')
}

function systemTextOf(content) {
  if (!Array.isArray(content)) return ''
  return content.filter(b => b?.type === 'text' && typeof b.text === 'string' && b.text.length > 0).map(b => b.text).join('\n\n')
}

function userTextOf(content) {
  const parts = []
  for (const block of Array.isArray(content) ? content : []) {
    if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    else if (block?.type === 'image') parts.push('[image omitted]')
    else if (block?.type === 'file') parts.push(`[file: ${block.attachment?.name ?? block.attachment?.fileName ?? 'attachment'}]`)
  }
  return parts.join('\n')
}

/** Convert DSH request history into OpenAI chat-completions messages. */
export function toOpenAiMessages(options) {
  const out = []
  const systemParts = []
  if (typeof options.system === 'string' && options.system.trim()) systemParts.push(options.system)
  let index = 0
  const messages = Array.isArray(options.messages) ? options.messages : []
  while (index < messages.length && messages[index]?.role === 'system') {
    const text = systemTextOf(messages[index].content)
    if (text) systemParts.push(text)
    index++
  }
  if (systemParts.length > 0) out.push({ role: 'system', content: systemParts.join('\n\n') })
  for (; index < messages.length; index++) {
    const message = messages[index]
    if (!message) continue
    if (message.role === 'system' || message.role === 'developer') {
      const text = systemTextOf(message.content)
      if (text) out.push({ role: 'user', content: `<system-reminder>\n${text.replaceAll('</system-reminder>', '<\\/system-reminder>')}\n</system-reminder>` })
      continue
    }
    if (message.role === 'user') {
      const content = userTextOf(message.content)
      if (content.length > 0) out.push({ role: 'user', content })
      continue
    }
    if (message.role === 'assistant') {
      const text = textOf(message.content)
      const toolCalls = []
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block?.type === 'tool-call') {
          toolCalls.push({
            id: String(block.id ?? `call_${toolCalls.length}`),
            type: 'function',
            function: { name: String(block.name ?? ''), arguments: typeof block.arguments === 'string' ? block.arguments : JSON.stringify(block.arguments ?? {}) },
          })
        }
      }
      if (text.length === 0 && toolCalls.length === 0) continue
      const msg = { role: 'assistant', content: text }
      if (toolCalls.length > 0) msg.tool_calls = toolCalls
      out.push(msg)
      continue
    }
    if (message.role === 'tool') {
      out.push({ role: 'tool', tool_call_id: String(message.toolCallId ?? ''), content: textOf(message.content) || '(no output)' })
    }
  }
  return out
}

export function toOpenAiTools(tools) {
  if (!Array.isArray(tools)) return []
  return tools
    .filter(tool => tool && !tool.deferLoading && typeof tool.name === 'string' && tool.name.length > 0)
    .map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: typeof tool.description === 'string' ? tool.description : '',
        parameters: tool.parameters && typeof tool.parameters === 'object' ? tool.parameters : { type: 'object', properties: {} },
      },
    }))
}

export function mapUsage(usage) {
  if (!usage || typeof usage !== 'object') return undefined
  const prompt = Number(usage.prompt_tokens ?? usage.input_tokens ?? 0)
  const completion = Number(usage.completion_tokens ?? usage.output_tokens ?? 0)
  const cached = Number(usage.prompt_tokens_details?.cached_tokens ?? usage.input_tokens_details?.cached_tokens ?? 0)
  const reasoning = Number(usage.completion_tokens_details?.reasoning_tokens ?? usage.output_tokens_details?.reasoning_tokens ?? 0)
  const total = Number(usage.total_tokens ?? (prompt + completion))
  const map = {
    inputTokens: Math.max(0, (Number.isFinite(prompt) ? prompt : 0) - (Number.isFinite(cached) ? cached : 0)),
    outputTokens: Number.isFinite(completion) ? completion : 0,
  }
  if (Number.isFinite(total) && total > 0) map.totalTokens = total
  if (Number.isFinite(cached) && cached > 0) map.cacheReadTokens = cached
  if (Number.isFinite(reasoning) && reasoning > 0) map.reasoningTokens = reasoning
  return map
}

function failureCodeForStatus(status) {
  if (status === 401 || status === 403) return 'AUTH'
  if (status === 429) return 'RATE_LIMIT'
  if (status >= 400 && status < 500) return `HTTP_${status}`
  return 'SERVER'
}

function parseErrorBody(text) {
  try {
    const parsed = JSON.parse(text)
    return parsed?.error?.message || parsed?.message || text.slice(0, 500)
  } catch { return text.slice(0, 500) }
}

const REASONING_FIELDS = ['reasoning_content', 'reasoning', 'reasoning_text', 'thinking']

function reasoningOf(delta) {
  if (!delta || typeof delta !== 'object') return undefined
  for (const field of REASONING_FIELDS) {
    if (typeof delta[field] === 'string' && delta[field].length > 0) return delta[field]
  }
  return undefined
}

function finishKind(token) {
  if (token === 'tool_calls' || token === 'function_call') return { kind: 'tool-calls' }
  if (token === 'length') return { kind: 'max-tokens' }
  return { kind: 'stop' }
}

/** Convert one OpenAI streaming response into DSH StreamChunks. */
export async function* streamOpenAiSse({ response, signal, modelId }) {
  const pending = []
  let nextIndex = 0
  let current = null
  const toolBlocks = new Map()
  let usage = undefined
  let finishToken = null
  let sawDone = false
  let sawAnyOutput = false

  const push = chunk => pending.push(chunk)
  const closeCurrent = () => {
    if (!current) return
    if (current.type === 'text') push({ type: 'block-end', index: current.index, block: { type: 'text', text: current.text } })
    else if (current.type === 'reasoning') push({ type: 'block-end', index: current.index, block: { type: 'reasoning', text: current.text } })
    current = null
  }
  const ensureCurrent = type => {
    if (current && current.type === type) return current
    closeCurrent()
    current = { type, index: nextIndex++, text: '' }
    push({ type: 'block-start', index: current.index, blockType: type })
    return current
  }
  const handleText = delta => {
    if (typeof delta !== 'string' || delta.length === 0) return
    sawAnyOutput = true
    const block = ensureCurrent('text')
    block.text += delta
    push({ type: 'text-delta', index: block.index, text: delta })
  }
  const handleReasoning = delta => {
    if (typeof delta !== 'string' || delta.length === 0) return
    sawAnyOutput = true
    const block = ensureCurrent('reasoning')
    block.text += delta
    push({ type: 'reasoning-delta', index: block.index, text: delta })
  }
  const handleToolCall = call => {
    if (!call || typeof call !== 'object') return
    closeCurrent()
    const wireIndex = Number.isInteger(call.index) ? call.index : 0
    let entry = toolBlocks.get(wireIndex)
    if (!entry) {
      entry = { index: nextIndex++, id: null, name: '', arguments: '' }
      toolBlocks.set(wireIndex, entry)
      push({ type: 'block-start', index: entry.index, blockType: 'tool-call' })
    }
    const fn = call.function && typeof call.function === 'object' ? call.function : {}
    if (typeof call.id === 'string' && call.id.length > 0) entry.id = call.id
    if (typeof fn.name === 'string' && fn.name.length > 0) entry.name += fn.name
    const argsDelta = typeof fn.arguments === 'string' ? fn.arguments : (fn.arguments && typeof fn.arguments === 'object' ? JSON.stringify(fn.arguments) : '')
    if (argsDelta.length > 0) entry.arguments += argsDelta
    const id = entry.id ?? `call_${wireIndex}`
    sawAnyOutput = true
    const delta = { type: 'tool-call-delta', index: entry.index, id, argumentsDelta: argsDelta }
    if (entry.name) delta.name = entry.name
    push(delta)
  }

  const handleLine = line => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith(':')) return
    if (!trimmed.startsWith('data:')) return
    const data = trimmed.slice(5).trim()
    if (data === '[DONE]') { sawDone = true; return }
    let payload
    try { payload = JSON.parse(data) } catch { return }
    if (payload?.error) {
      const message = typeof payload.error === 'string' ? payload.error : (payload.error.message || 'llama-server 返回错误')
      const error = new Error(message)
      error.upstream = true
      throw error
    }
    if (payload?.usage) {
      const mapped = mapUsage(payload.usage)
      if (mapped) usage = mapped
    }
    const choice = Array.isArray(payload?.choices) ? payload.choices[0] : undefined
    if (!choice) return
    const delta = choice.delta ?? choice.message ?? {}
    const reasoning = reasoningOf(delta)
    if (reasoning !== undefined) handleReasoning(reasoning)
    if (typeof delta.content === 'string') handleText(delta.content)
    if (Array.isArray(delta.tool_calls)) {
      for (const call of delta.tool_calls) handleToolCall(call)
    }
    if (typeof choice.finish_reason === 'string' && choice.finish_reason.length > 0) finishToken = choice.finish_reason
  }

  let reader = null
  let decoder = new TextDecoder()
  let buffer = ''
  try {
    reader = response.body?.getReader()
    if (!reader) {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: 'llama-server 返回了空响应', code: 'INVALID_RESPONSE' } } }
      return
    }
    let finished = false
    while (!finished) {
      const { value, done } = await reader.read()
      if (done) { buffer += decoder.decode(); finished = true }
      else buffer += decoder.decode(value, { stream: true })
      let nl = buffer.indexOf('\n')
      while (nl >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, '')
        buffer = buffer.slice(nl + 1)
        handleLine(line)
        while (pending.length > 0) yield pending.shift()
        nl = buffer.indexOf('\n')
      }
    }
    if (buffer.trim()) {
      handleLine(buffer)
      while (pending.length > 0) yield pending.shift()
    }
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') {
      closeCurrent()
      for (const entry of toolBlocks.values()) {
        push({ type: 'block-end', index: entry.index, block: { type: 'tool-call', id: entry.id ?? `call_${entry.index}`, name: entry.name, arguments: entry.arguments } })
      }
      while (pending.length > 0) yield pending.shift()
      yield { type: 'finish', reason: { kind: 'aborted', failure: { message: '请求已取消', code: 'ABORTED' } } }
      return
    }
    if (reader) { try { await reader.cancel() } catch { /* ignore */ } }
    closeCurrent()
    const message = error?.upstream ? String(error.message) : `llama-server 连接中断：${error?.message ?? error}`
    yield { type: 'finish', reason: { kind: 'error', failure: { message, code: error?.upstream ? 'INVALID_RESPONSE' : 'STREAM_CLOSED' } } }
    return
  }

  closeCurrent()
  for (const entry of toolBlocks.values()) {
    push({ type: 'block-end', index: entry.index, block: { type: 'tool-call', id: entry.id ?? `call_${entry.index}`, name: entry.name, arguments: entry.arguments } })
  }
  while (pending.length > 0) yield pending.shift()
  if (usage) yield { type: 'usage', usage }
  if (finishToken === null && !sawDone && !sawAnyOutput) {
    yield { type: 'finish', reason: { kind: 'error', failure: { message: 'llama-server 在返回内容前关闭了连接', code: 'STREAM_CLOSED' } } }
    return
  }
  const reason = finishToken !== null
    ? finishKind(finishToken)
    : (toolBlocks.size > 0 && !sawDone ? { kind: 'tool-calls' } : (toolBlocks.size > 0 ? { kind: 'tool-calls' } : { kind: 'stop' }))
  const responseMeta = { finishReason: finishToken, model: modelId }
  yield { type: 'finish', reason, replayState: { response: responseMeta } }
}

export class SimpleModelAdapter {
  constructor(deps) {
    this.deps = deps
  }

  providerInfo(provider) {
    return { id: provider, name: PROVIDER_NAME }
  }

  providerRetryPolicy() {
    return undefined
  }

  imageRequestPricing() {
    return undefined
  }

  imageRequestTarget(_provider, _model, image) {
    const bytes = Number(image?.bytes) || 0
    return { width: Number(image?.width) || 0, height: Number(image?.height) || 0, maxImageBytes: bytes, imageTargetBytes: bytes }
  }

  async listModels(provider) {
    const ids = this.deps.runningModelIds()
    const models = []
    for (const id of ids) {
      const model = this.deps.getModel(id)
      if (!model) continue
      const system = await this.deps.getSystem()
      const config = effectiveConfig(model, system)
      models.push({
        provider,
        id: model.id,
        name: model.name,
        description: `本地 llama.cpp · ${config.ctxSize} 上下文 · ${model.gguf?.quant ?? 'GGUF'}`,
        inputModalities: ['text'],
      })
    }
    return models
  }

  async resolveModel(provider, modelId) {
    const model = this.deps.getModel(modelId)
    if (!model) return { provider, id: modelId, name: modelId }
    let config
    try { config = effectiveConfig(model, await this.deps.getSystem()) } catch { config = computeAutoConfig(model, {}) }
    return {
      provider,
      id: model.id,
      name: model.name,
      inputModalities: ['text'],
      context: { contextWindow: Math.max(128, Number(config.ctxSize) || 4096) },
    }
  }

  async prepareCall(provider, modelId) {
    const model = await this.resolveModel(provider, modelId)
    const port = this.deps.getServerPort(modelId)
    return { model, stream: options => this.streamWithPort(options, port) }
  }

  stream(options) {
    const port = this.deps.getServerPort(options.model)
    return this.streamWithPort(options, port)
  }

  async * streamWithPort(options, port) {
    if (!port) {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: `模型“${options.model}”尚未启动，请在 设置 → dsh-simple-model 中启动后重试。`, code: 'INVALID_CONFIG' } } }
      return
    }
    const messages = toOpenAiMessages(options)
    const tools = toOpenAiTools(options.tools)
    const body = {
      model: options.model,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      ...(Number.isFinite(options.temperature) ? { temperature: options.temperature } : {}),
      ...(Number.isFinite(options.maxTokens) ? { max_tokens: options.maxTokens } : {}),
      ...(Array.isArray(options.stop) && options.stop.length > 0 ? { stop: options.stop } : {}),
      ...(tools.length > 0 ? { tools, tool_choice: 'auto' } : {}),
    }
    let response
    try {
      const headers = await attributionHeaders()
      response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify(body),
        signal: options.signal,
      })
    } catch (error) {
      if (options.signal?.aborted || error?.name === 'AbortError') {
        yield { type: 'finish', reason: { kind: 'aborted', failure: { message: '请求已取消', code: 'ABORTED' } } }
        return
      }
      yield { type: 'finish', reason: { kind: 'error', failure: { message: `无法连接本地 llama-server：${error?.cause?.code || error?.message || error}`, code: 'TRANSPORT' } } }
      return
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      const detail = parseErrorBody(text)
      const code = failureCodeForStatus(response.status)
      yield { type: 'finish', reason: { kind: 'error', failure: { message: `llama-server 返回错误（${response.status}）${detail ? `：${detail}` : ''}`, code, status: response.status } } }
      return
    }
    try {
      yield* streamOpenAiSse({ response, signal: options.signal, modelId: options.model })
    } catch (error) {
      if (options.signal?.aborted) {
        yield { type: 'finish', reason: { kind: 'aborted', failure: { message: '请求已取消', code: 'ABORTED' } } }
      } else {
        yield { type: 'finish', reason: { kind: 'error', failure: { message: `解析 llama-server 响应失败：${error?.message ?? error}`, code: 'MALFORMED_RESPONSE' } } }
      }
    }
  }
}

export { ROUTE }
