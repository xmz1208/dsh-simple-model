/** Shared constants for dsh-simple-model. */

export const PLUGIN_NAME = 'dsh-simple-model'
export const ROUTE = 'simple-model'
export const PROVIDER_NAME = 'Simple Model'
export const DATA_DIR_NAME = 'simple-model'
export const API_PREFIX = '/_dsh/simple-model'

/** Author support links (configured for the published repository). */
export const SUPPORT_GITHUB_URL = 'https://github.com/xmz1208/dsh-simple-model'
export const SUPPORT_WECHAT_URL = 'https://cdn.tuchuang.cloud/image/212939757871627.jpg'
export const SUPPORT_ALIPAY_URL = 'https://cdn.tuchuang.cloud/image/595520886255364.jpg'

/** Suffixes accepted by the importer and offered by the download page: only GGUF is runnable by llama.cpp. */
export const RECOGNIZED_EXTENSIONS = ['.gguf']
export const RUNNABLE_EXTENSIONS = ['.gguf']

/** KV cache types accepted by llama-server, ordered from safest to most compressed. */
export const CACHE_TYPES = ['f16', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1']

/** Preferred GGUF quantisations when a repository offers more than one file. */
export const QUANT_PREFERENCE = [
  'Q4_K_M', 'Q4_K_S', 'Q5_K_M', 'Q3_K_M', 'Q4_0', 'Q5_K_S', 'Q3_K_S',
  'Q6_K', 'Q2_K', 'Q8_0', 'IQ4_XS', 'IQ4_NL', 'Q4_1', 'Q5_0', 'Q5_1', 'F16', 'BF16',
]

export const DEFAULT_OVERRIDES = Object.freeze({
  nGpuLayers: null,
  ctxSize: null,
  flashAttn: null,
  cacheTypeK: null,
  cacheTypeV: null,
  batchSize: null,
  ubatchSize: null,
  parallel: null,
  threads: null,
})

export const OVERRIDE_KEYS = Object.freeze(Object.keys(DEFAULT_OVERRIDES))

/** Numeric override limits, shared by validation and the client form. */
export const OVERRIDE_LIMITS = Object.freeze({
  nGpuLayers: { min: -1, max: 9999, integer: true },
  ctxSize: { min: 128, max: 1048576, integer: true },
  batchSize: { min: 1, max: 65536, integer: true },
  ubatchSize: { min: 1, max: 65536, integer: true },
  parallel: { min: 1, max: 64, integer: true },
  threads: { min: 1, max: 512, integer: true },
})

/** Download categories exposed by the download page. */
export const DOWNLOAD_CATEGORIES = [
  { id: 'all', label: '全部', query: '' },
  { id: 'code', label: '代码', query: 'coder code' },
  { id: 'writing', label: '写文章', query: 'writer writing novel' },
  { id: 'chat', label: '对话', query: 'chat instruct' },
  { id: 'reasoning', label: '推理', query: 'reasoning thinking r1' },
  { id: 'multimodal', label: '多模态', query: 'vision vl multimodal' },
  { id: 'translate', label: '翻译', query: 'translate translation' },
  { id: 'tools', label: '工具调用', query: 'tool use function calling' },
]

export const SUPPORT_ASSETS = ['wechat.png', 'wechat.svg', 'alipay.png', 'alipay.svg']
