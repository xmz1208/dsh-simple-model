/** Host half of dsh-simple-model: llama.cpp model manager, provider adapter, and HTTP API. */
import { createRuntime } from './lib/plugin.js'

export const name = 'dsh-simple-model'
export const inject = ['llm']

export function apply(ctx, config) {
  createRuntime(ctx, config ?? {})
}
