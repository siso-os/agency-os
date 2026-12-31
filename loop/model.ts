// origin: siso build. Two ways to speak to a model (Anthropic Messages and OpenAI Chat Completions), with tools, usage,
// retries, pricing, and key checks. Plain TypeScript over fetch, with no packages and no workspace imports.

export type Protocol = 'anthropic' | 'openai'
export type ProviderId = 'anthropic' | 'openai' | 'openrouter' | 'google' | 'custom'

export interface ModelPrice {
  /** USD per million uncached input tokens. */
  input: number
  /** USD per million output tokens. */
  output: number
  /** USD per million cache-read input tokens. Defaults to 0.1x input when omitted. */
  cacheRead?: number
  /** USD per million cache-creation input tokens (5m TTL). Defaults to 1.25x input when omitted. */
  cacheWrite?: number
}

export interface ModelSpec extends ModelPrice {
  id: string
  name: string
  free?: boolean
}

export interface ProviderSpec {
  id: ProviderId
  name: string
  protocol: Protocol
  /** Empty for a custom service whose address the owner supplies. */
  baseUrl: string
  /** Page where an owner finds or creates a key. */
  where: string
  /** Official pricing or model catalogue address read for the built-in prices below. */
  from?: string
  models: ModelSpec[]
}

/** When the built-in prices below were read from each provider's own pricing page; an owner can override any model's price. */
export const PRICES_DATE = '2026-12-26'

export const PROVIDERS: readonly ProviderSpec[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    where: 'https://console.anthropic.com/settings/keys',
    from: 'https://platform.claude.com/docs/en/about-claude/pricing',
    models: [
      { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
      { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
      { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    where: 'https://platform.openai.com/api-keys',
    from: 'https://developers.openai.com/api/docs/pricing',
    models: [
      { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', input: 2, output: 10, cacheRead: 0.1 },
      { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', input: 1, output: 5, cacheRead: 0.05 },
      { id: 'gpt-6-luna', name: 'GPT-6 Luna', input: 0.1, output: 0.5, cacheRead: 0.01 },
      { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', input: 8, output: 40, cacheRead: 0.4 },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    where: 'https://openrouter.ai/keys',
    from: 'https://openrouter.ai/api/v1/models',
    models: [],
  },
  {
    id: 'google',
    name: 'Google',
    protocol: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    where: 'https://aistudio.google.com/apikey',
    from: 'https://ai.google.dev/gemini-api/docs/pricing',
    models: [
      { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', input: 1.5, output: 7.5, cacheRead: 0.075 },
      { id: 'gemini-4-neon', name: 'Gemini 4 Neon', input: 3, output: 15, cacheRead: 0.15 },
      { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', input: 4, output: 20, cacheRead: 0.2 },
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', input: 0.75, output: 3.75, cacheRead: 0.075 },
      { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', input: 0.3, output: 2.5, cacheRead: 0.03 },
      { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite', input: 0.1, output: 0.4, cacheRead: 0.01 },
    ],
  },
  {
    id: 'custom',
    name: 'Another model service',
    protocol: 'openai',
    baseUrl: '',
    where: 'https://developers.cloudflare.com/workers-ai/',
    models: [],
  },
]

export const providerById = (id: string): ProviderSpec | undefined => PROVIDERS.find((one) => one.id === id)

/** Base URL for Cloudflare Workers AI chat completions. */
export const cloudflareBase = (accountId: string): string => `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId.trim())}/ai/v1`

const priceEntry = (one: ModelPrice): ModelPrice => ({
  input: one.input,
  output: one.output,
  ...(one.cacheRead === undefined ? {} : { cacheRead: one.cacheRead }),
  ...(one.cacheWrite === undefined ? {} : { cacheWrite: one.cacheWrite }),
})

export function priceOf(modelId: string, overrides?: Record<string, ModelPrice>): ModelPrice | null {
  if (overrides && modelId in overrides) return priceEntry(overrides[modelId]!)
  for (const provider of PROVIDERS) {
    const exact = provider.models.find((one) => one.id === modelId)
    if (exact) return priceEntry(exact)
  }
  const bare = modelId.includes('/') ? modelId.slice(modelId.indexOf('/') + 1) : modelId
  for (const provider of PROVIDERS) {
    const match = provider.models.find((one) => one.id === bare || one.id.endsWith(`/${bare}`))
    if (match) return priceEntry(match)
  }
  return null
}

const OPENROUTER_TTL = 15 * 60_000
let openRouterCache: { at: number; baseUrl: string; models: ModelSpec[] } | null = null

const perMillion = (raw: unknown): number | undefined => {
  if (raw === undefined || raw === null || raw === '') return undefined
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return undefined
  return Math.round(n * 1_000_000 * 10_000) / 10_000
}

/** Reads OpenRouter's public model catalogue and live per-1M USD pricing without needing an API key. */
export async function fetchOpenRouterModels(options: { baseUrl?: string; fetch?: typeof fetch; signal?: AbortSignal; timeoutMs?: number; fresh?: boolean } = {}): Promise<ModelSpec[]> {
  const baseUrl = (options.baseUrl ?? 'https://openrouter.ai/api/v1').trim().replace(/\/+$/, '')
  const now = Date.now()
  if (!options.fresh && openRouterCache && openRouterCache.baseUrl === baseUrl && now - openRouterCache.at < OPENROUTER_TTL) {
    return openRouterCache.models
  }
  const way = options.fetch ?? fetch
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 12_000)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  const response = await way(endpointOf(baseUrl, '/models'), { method: 'GET', redirect: 'error', signal })
  if (!response.ok) return []
  const raw = (await response.json()) as { data?: { id?: unknown; name?: unknown; pricing?: Record<string, unknown> }[] }
  if (!Array.isArray(raw?.data)) return []
  const out: ModelSpec[] = []
  for (const item of raw.data) {
    if (typeof item?.id !== 'string' || !item.id.trim()) continue
    const p = item.pricing ?? {}
    const input = perMillion(p.prompt)
    const output = perMillion(p.completion)
    if (input === undefined || output === undefined) continue
    const cacheRead = perMillion(p.input_cache_read)
    const cacheWrite = perMillion(p.input_cache_write)
    out.push({
      id: item.id.trim(),
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : item.id.trim(),
      input,
      output,
      ...(cacheRead === undefined ? {} : { cacheRead }),
      ...(cacheWrite === undefined ? {} : { cacheWrite }),
      ...(input === 0 && output === 0 ? { free: true as const } : {}),
    })
  }
  openRouterCache = { at: now, baseUrl, models: out }
  return out
}

export async function fetchOpenRouterPrice(modelId: string, options: { baseUrl?: string; fetch?: typeof fetch; signal?: AbortSignal } = {}): Promise<ModelPrice | null> {
  try {
    const models = await fetchOpenRouterModels(options)
    const hit = models.find((one) => one.id === modelId)
    return hit ? priceEntry(hit) : null
  } catch {
    return null
  }
}

export interface Usage {
  /** Uncached input tokens. */
  input: number
  /** Output tokens. */
  output: number
  /** Cached input tokens read from prompt cache. */
  cacheRead?: number
  /** Cached input tokens written to prompt cache. */
  cacheWrite?: number
  /** False when the provider omitted usage figures; omitted when usage came from the provider. */
  measured?: false
}

/** Exact cost in USD micro-dollars (1_000_000 = $1.00, 10_000 = $0.01). */
export function usageMicros(usage: Usage, price: ModelPrice | null): number {
  if (!price) return 0
  const readRate = price.cacheRead ?? price.input * 0.1
  const writeRate = price.cacheWrite ?? price.input * 1.25
  return Math.round(
    usage.input * price.input
    + (usage.cacheRead ?? 0) * readRate
    + (usage.cacheWrite ?? 0) * writeRate
    + usage.output * price.output,
  )
}

/** Converts USD micro-dollars to whole cents (or minor units with an exchange rate). */
export function microsToMinor(micros: number, minorDigits = 2, usdToCurrency = 1): number {
  if (micros <= 0) return 0
  return Math.round((micros / 1_000_000) * usdToCurrency * 10 ** minorDigits)
}

export interface ToolDef {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
}

export type Message =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; calls?: ToolCall[] }
  | { role: 'tool'; callId: string; name: string; text: string; isError?: boolean }

export interface ModelTarget {
  protocol: Protocol
  baseUrl: string
  apiKey: string
  model: string
  provider?: string
  headers?: Record<string, string>
  maxTokens?: number
  temperature?: number
  timeoutMs?: number
  maxRetries?: number
  /** Optional host admission at the only retry layer. */
  admit?: (attempt: number) => Promise<boolean>
  spread?: (ceiling: number) => number
}

export interface ModelRequest {
  system?: string
  messages: Message[]
  tools?: ToolDef[]
}

export interface ModelReply {
  text: string
  calls: ToolCall[]
  usage: Usage
  stop: 'end' | 'tools' | 'length' | 'stop'
}

export type ModelErrorKind = 'auth' | 'rate' | 'server' | 'bad' | 'overflow' | 'network' | 'timeout' | 'abort'

export class ModelError extends Error {
  readonly kind: ModelErrorKind
  readonly status?: number
  readonly retryAfterMs?: number
  constructor(kind: ModelErrorKind, message: string, options: { status?: number; retryAfterMs?: number } = {}) {
    super(message)
    this.name = 'ModelError'
    this.kind = kind
    if (options.status !== undefined) this.status = options.status
    if (options.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs
  }
}

export interface CallDeps {
  fetch?: typeof fetch
  signal?: AbortSignal
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  /** Told the words of the answer as they come. Set, the service is asked to stream; the reply that is returned is the same either way. */
  onText?: (more: string) => void
}

const DEFAULT_TIMEOUT = 180_000
const DEFAULT_RETRIES = 3
const DEFAULT_MAX_TOKENS = 4096
const ANTHROPIC_VERSION = '2023-06-01'

function scrub(text: string, secret: string): string {
  if (!secret || secret.length < 4) return text
  return text.split(secret).join('[redacted]')
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((done, fail) => {
    if (signal?.aborted) return fail(new ModelError('abort', 'Stopped before waiting to try again.'))
    const onAbort = () => { clearTimeout(timer); fail(new ModelError('abort', 'Stopped while waiting to try again.')) }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); done() }, Math.max(0, ms))
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined
  const seconds = Number(header.trim())
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(60_000, Math.round(seconds * 1000))
  const at = Date.parse(header)
  if (Number.isFinite(at)) return Math.min(60_000, Math.max(0, at - Date.now()))
  return undefined
}

function endpointOf(baseUrl: string, suffix: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '')
  if (clean.endsWith(suffix)) return clean
  return `${clean}${suffix}`
}

function parseObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>
    } catch { /* return empty object when model emitted malformed JSON */ }
  }
  return {}
}

const TOO_LONG_PATTERNS = [
  /context[_\s-]?length[_\s-]?exceeded/i,
  /context[_\s-]?window[_\s-]?exceeded/i,
  /context[_\s-]?overflow/i,
  /maximum\s+context\s+length/i,
  /(?:prompt|input|message|messages|request|conversation|chat)\s+(?:is\s+)?too\s+long/i,
  /(?:request|payload)\s+(?:entity\s+)?too\s+large/i,
  /request[_\s-]?too[_\s-]?large/i,
  /too\s+many\s+tokens/i,
  /(?:exceeds?|exceeded|over)\s+(?:the\s+)?(?:model'?s?\s+)?(?:maximum\s+)?(?:context|token|input|prompt)\s*(?:window|length|limit|size|count)?/i,
  /(?:context\s+window|token\s+limit|input\s+token\s+count).*(?:exceed|overflow|limit|too\s+long|maximum)/i,
]

function isTooLongResponse(status: number, rawText: string, detail: string): boolean {
  if (status === 413) return true
  if (status !== 400 && status !== 422) return false
  let code = ''
  try {
    const body = JSON.parse(rawText) as { error?: { code?: unknown; type?: unknown } }
    if (typeof body.error?.code === 'string') code += ` ${body.error.code}`
    if (typeof body.error?.type === 'string') code += ` ${body.error.type}`
  } catch { /* non-JSON error body */ }
  const text = `${detail}${code} ${rawText.slice(0, 1000)}`
  return TOO_LONG_PATTERNS.some((pattern) => pattern.test(text))
}

function extractErrorMessage(raw: string, secret: string): string {
  try {
    const body = JSON.parse(raw) as { error?: { message?: unknown } | string; message?: unknown; errors?: { message?: unknown }[] }
    const msg = typeof body.error === 'string'
      ? body.error
      : typeof body.error?.message === 'string'
        ? body.error.message
        : typeof body.message === 'string'
          ? body.message
          : typeof body.errors?.[0]?.message === 'string'
            ? body.errors[0].message
            : ''
    if (msg) return scrub(msg.slice(0, 300), secret)
  } catch { /* non-JSON error body */ }
  return scrub(raw.replace(/\s+/g, ' ').trim().slice(0, 200), secret)
}

function toAnthropic(target: ModelTarget, req: ModelRequest): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const messages: { role: 'user' | 'assistant'; content: unknown }[] = []
  for (const msg of req.messages) {
    if (msg.role === 'user') {
      const prev = messages.at(-1)
      const block = { type: 'text', text: msg.text }
      if (prev?.role === 'user' && Array.isArray(prev.content)) prev.content.push(block)
      else messages.push({ role: 'user', content: [block] })
    } else if (msg.role === 'assistant') {
      const content: unknown[] = []
      if (msg.text) content.push({ type: 'text', text: msg.text })
      for (const call of msg.calls ?? []) content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.input })
      if (!content.length) content.push({ type: 'text', text: '' })
      messages.push({ role: 'assistant', content })
    } else {
      const block = { type: 'tool_result', tool_use_id: msg.callId, content: msg.text, ...(msg.isError ? { is_error: true } : {}) }
      const prev = messages.at(-1)
      if (prev?.role === 'user' && Array.isArray(prev.content)) prev.content.push(block)
      else messages.push({ role: 'user', content: [block] })
    }
  }
  const lastMsg = messages.at(-1)
  if (lastMsg && Array.isArray(lastMsg.content) && lastMsg.content.length) {
    const tail = lastMsg.content.at(-1) as Record<string, unknown>
    lastMsg.content[lastMsg.content.length - 1] = { ...tail, cache_control: { type: 'ephemeral' } }
  }
  const tools = req.tools?.length
    ? req.tools.map((one, i, all) => ({
      name: one.name,
      description: one.description,
      input_schema: one.inputSchema,
      ...(i === all.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}),
    }))
    : undefined
  const body: Record<string, unknown> = {
    model: target.model,
    max_tokens: target.maxTokens ?? DEFAULT_MAX_TOKENS,
    messages,
    ...(req.system ? { system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }] } : {}),
    ...(target.temperature === undefined ? {} : { temperature: target.temperature }),
    ...(tools ? { tools } : {}),
  }
  return {
    url: endpointOf(target.baseUrl, '/v1/messages'),
    headers: {
      'content-type': 'application/json',
      'x-api-key': target.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      ...target.headers,
    },
    body,
  }
}

function fromAnthropic(raw: Record<string, unknown>): ModelReply {
  const blocks = Array.isArray(raw.content) ? raw.content as Record<string, unknown>[] : []
  const texts: string[] = [], calls: ToolCall[] = []
  for (const block of blocks) {
    if (block.type === 'text' && typeof block.text === 'string') texts.push(block.text)
    else if (block.type === 'tool_use' && typeof block.name === 'string') {
      calls.push({ id: typeof block.id === 'string' && block.id ? block.id : `call_${calls.length + 1}`, name: block.name, input: parseObject(block.input) })
    }
  }
  const rawUsage = raw.usage && typeof raw.usage === 'object' && !Array.isArray(raw.usage) ? raw.usage as Record<string, unknown> : null
  const hasIn = rawUsage !== null && typeof rawUsage.input_tokens === 'number' && Number.isFinite(rawUsage.input_tokens) && rawUsage.input_tokens >= 0
  const hasOut = rawUsage !== null && typeof rawUsage.output_tokens === 'number' && Number.isFinite(rawUsage.output_tokens) && rawUsage.output_tokens >= 0
  const u = rawUsage ?? {}
  const usage: Usage = {
    input: hasIn ? (u.input_tokens as number) : 0,
    output: hasOut ? (u.output_tokens as number) : 0,
    ...(Number(u.cache_read_input_tokens) ? { cacheRead: Number(u.cache_read_input_tokens) } : {}),
    ...(Number(u.cache_creation_input_tokens) ? { cacheWrite: Number(u.cache_creation_input_tokens) } : {}),
    ...(!hasIn || !hasOut ? { measured: false as const } : {}),
  }
  const reason = String(raw.stop_reason ?? '')
  const stop: ModelReply['stop'] = calls.length || reason === 'tool_use' ? 'tools' : reason === 'max_tokens' ? 'length' : reason === 'stop_sequence' ? 'stop' : 'end'
  return { text: texts.join('\n').trim(), calls, usage, stop }
}

function toOpenAI(target: ModelTarget, req: ModelRequest): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const messages: Record<string, unknown>[] = []
  if (req.system) messages.push({ role: 'system', content: req.system })
  for (const msg of req.messages) {
    if (msg.role === 'user') {
      messages.push({ role: 'user', content: msg.text })
    } else if (msg.role === 'assistant') {
      messages.push({
        role: 'assistant',
        content: msg.text || '',
        ...(msg.calls?.length
          ? { tool_calls: msg.calls.map((call) => ({ id: call.id, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.input) } })) }
          : {}),
      })
    } else {
      messages.push({ role: 'tool', tool_call_id: msg.callId, name: msg.name, content: msg.text })
    }
  }
  const body: Record<string, unknown> = {
    model: target.model,
    messages,
    ...(target.maxTokens === undefined ? {} : { max_tokens: target.maxTokens }),
    ...(target.temperature === undefined ? {} : { temperature: target.temperature }),
    ...(req.tools?.length
      ? { tools: req.tools.map((one) => ({ type: 'function', function: { name: one.name, description: one.description, parameters: one.inputSchema } })) }
      : {}),
  }
  return {
    url: endpointOf(target.baseUrl, '/chat/completions'),
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${target.apiKey}`,
      ...target.headers,
    },
    body,
  }
}

function fromOpenAI(raw: Record<string, unknown>): ModelReply {
  const choice = (Array.isArray(raw.choices) ? raw.choices[0] : undefined) as Record<string, unknown> | undefined
  const message = (choice?.message ?? {}) as Record<string, unknown>
  const content = message.content
  const text = typeof content === 'string'
    ? content.trim()
    : Array.isArray(content)
      ? content.map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : '')).join('\n').trim()
      : ''
  const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls as Record<string, unknown>[] : []
  const calls: ToolCall[] = rawCalls.flatMap((one, index) => {
    const fn = (one.function ?? {}) as Record<string, unknown>
    const name = typeof fn.name === 'string' ? fn.name : typeof one.name === 'string' ? one.name : ''
    if (!name) return []
    const id = typeof one.id === 'string' && one.id ? one.id : `call_${index + 1}`
    return [{ id, name, input: parseObject(fn.arguments ?? one.arguments) }]
  })
  const rawUsage = raw.usage && typeof raw.usage === 'object' && !Array.isArray(raw.usage) ? raw.usage as Record<string, unknown> : null
  const inRaw = rawUsage?.prompt_tokens ?? rawUsage?.input_tokens
  const outRaw = rawUsage?.completion_tokens ?? rawUsage?.output_tokens
  const hasIn = typeof inRaw === 'number' && Number.isFinite(inRaw) && inRaw >= 0
  const hasOut = typeof outRaw === 'number' && Number.isFinite(outRaw) && outRaw >= 0
  const details = (rawUsage?.prompt_tokens_details && typeof rawUsage.prompt_tokens_details === 'object' ? rawUsage.prompt_tokens_details : {}) as Record<string, unknown>
  const promptTotal = hasIn ? inRaw : 0
  const cached = Math.min(promptTotal, Math.max(0, Number(details.cached_tokens) || 0))
  const usage: Usage = {
    input: Math.max(0, promptTotal - cached),
    output: hasOut ? outRaw : 0,
    ...(cached ? { cacheRead: cached } : {}),
    ...(!hasIn || !hasOut ? { measured: false as const } : {}),
  }
  const reason = String(choice?.finish_reason ?? '')
  const stop: ModelReply['stop'] = calls.length || reason === 'tool_calls' ? 'tools' : reason === 'length' ? 'length' : reason === 'content_filter' ? 'stop' : 'end'
  return { text, calls, usage, stop }
}

type Raw = Record<string, unknown>
/** The events of a stream, one at a time. A line that is cut in half waits for the rest of it. */
async function* eventsOf(body: ReadableStream<Uint8Array>): AsyncGenerator<Raw> {
  const reader = body.getReader(), decoder = new TextDecoder(); let held = ''
  try {
    for (;;) {
      const { done, value } = await reader.read(); held += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const lines = held.split(/\r?\n/); held = done ? '' : lines.pop()!
      for (const line of lines) {
        const data = line.startsWith('data:') ? line.slice(5).trim() : ''; if (!data || data === '[DONE]') continue
        let one: unknown; try { one = JSON.parse(data) } catch { continue }
        if (one && typeof one === 'object') yield one as Raw
      }
      if (done) return
    }
  } finally { void reader.cancel().catch(() => {}) }
}
/** Puts a streamed answer together into the very shape the service sends when it does not stream, so there is one reader for both. `whole` is false when it was cut off. */
async function gather(protocol: Protocol, body: ReadableStream<Uint8Array>, onText: (more: string) => void): Promise<{ raw: Raw; whole: boolean; broke?: string }> {
  if (protocol === 'anthropic') {
    const blocks: Raw[] = [], json: string[] = []; let usage: Raw = {}, stop: unknown, whole = false, said = false
    for await (const event of eventsOf(body)) {
      const at = Number(event.index) || 0, delta = (event.delta ?? {}) as Raw
      if (event.type === 'message_start') usage = { ...((event.message as Raw | undefined)?.usage as Raw | undefined) }
      else if (event.type === 'content_block_start') { blocks[at] = { ...(event.content_block as Raw) }; json[at] = ''; if (blocks[at].type === 'text') { if (said) onText('\n'); if (blocks[at].text) { said = true; onText(String(blocks[at].text)) } } }
      else if (event.type === 'content_block_delta' && blocks[at]) {
        if (delta.type === 'text_delta' && typeof delta.text === 'string') { blocks[at].text = `${blocks[at].text ?? ''}${delta.text}`; said = true; onText(delta.text) }
        else if (delta.type === 'input_json_delta') json[at] += String(delta.partial_json ?? '')
      } else if (event.type === 'message_delta') { stop = delta.stop_reason ?? stop; usage = { ...usage, ...(event.usage as Raw | undefined) } }
      else if (event.type === 'message_stop') whole = true
      else if (event.type === 'error') return { raw: {}, whole: false, broke: String((event.error as Raw | undefined)?.message ?? '') }
    }
    return { raw: { content: blocks.filter(Boolean).map((one, at) => (one.type === 'tool_use' && json[at] ? { ...one, input: json[at] } : one)), usage, stop_reason: stop }, whole }
  }
  const calls: { id?: unknown; function: { name: string; arguments: string } }[] = []; let text = '', usage: unknown, finish: unknown
  for await (const event of eventsOf(body)) {
    if (event.error) return { raw: {}, whole: false, broke: String((event.error as Raw).message ?? '') }
    if (event.usage) usage = event.usage
    const choice = (Array.isArray(event.choices) ? event.choices[0] : undefined) as Raw | undefined, delta = (choice?.delta ?? {}) as Raw
    if (typeof delta.content === 'string' && delta.content) { text += delta.content; onText(delta.content) }
    for (const one of Array.isArray(delta.tool_calls) ? delta.tool_calls as Raw[] : []) {
      const at = Number(one.index) || 0, fn = (one.function ?? {}) as Raw, had = calls[at] ??= { function: { name: '', arguments: '' } }
      if (one.id) had.id = one.id
      if (typeof fn.name === 'string') had.function.name += fn.name
      if (typeof fn.arguments === 'string') had.function.arguments += fn.arguments
    }
    if (choice?.finish_reason) finish = choice.finish_reason
  }
  return { raw: { choices: [{ message: { content: text, tool_calls: calls.filter(Boolean) }, finish_reason: finish }], usage }, whole: finish !== undefined }
}

/** Sends one request to the model, retrying 429 and 5xx with backoff. Never leaks the key in any error. */
export async function callModel(target: ModelTarget, request: ModelRequest, deps: CallDeps = {}): Promise<ModelReply> {
  const way = deps.fetch ?? fetch
  const sleep = deps.sleep ?? defaultSleep
  const maxRetries = target.maxRetries ?? DEFAULT_RETRIES
  const timeoutMs = target.timeoutMs ?? DEFAULT_TIMEOUT
  const label = target.provider ?? (target.protocol === 'anthropic' ? 'Anthropic' : 'the model service')
  if (!target.baseUrl.trim()) throw new ModelError('bad', `No address is set for ${label}.`)
  if (!target.apiKey.trim()) throw new ModelError('auth', `No API key is set for ${label}.`)
  if (!target.model.trim()) throw new ModelError('bad', `No model is chosen for ${label}.`)

  const built = target.protocol === 'anthropic' ? toAnthropic(target, request) : toOpenAI(target, request)
  let lastError: ModelError | null = null
  // A service of the owner's own may not know how to stream: it is then asked once more the plain way.
  let streams = !!deps.onText
  // Words that were told cannot be taken back, so an answer that broke off after them is not begun again.
  let told = false

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (deps.signal?.aborted) throw new ModelError('abort', 'Stopped before calling the model.')
    if (target.admit && !await target.admit(attempt)) throw lastError ?? new ModelError('rate', 'Model requests are paused.')
    const delay = () => target.spread?.(500 * 2 ** attempt) ?? 500 * 2 ** attempt
    const timeout = AbortSignal.timeout(timeoutMs)
    const combined = deps.signal ? AbortSignal.any([deps.signal, timeout]) : timeout
    let response: Response
    try {
      response = await way(built.url, { method: 'POST', headers: built.headers, body: JSON.stringify(streams ? { ...built.body, stream: true, ...(target.protocol === 'openai' ? { stream_options: { include_usage: true } } : {}) } : built.body), redirect: 'error', signal: combined })
    } catch (error) {
      if (deps.signal?.aborted) throw new ModelError('abort', 'Stopped while waiting for the model.')
      const causeMsg = error instanceof Error && error.cause instanceof Error ? error.cause.message : ''
      const errMsg = error instanceof Error ? `${error.message} ${causeMsg}` : String(error)
      if (/redirect/i.test(errMsg)) {
        throw new ModelError('bad', `${label} tried to redirect and was blocked.`)
      }
      const isTimeout = timeout.aborted || (error instanceof Error && error.name === 'TimeoutError')
      lastError = new ModelError(isTimeout ? 'timeout' : 'network', isTimeout ? `${label} took too long to answer.` : `Could not reach ${label}.`)
      // A call that took too long is paid for all the same: it is tried once more, never four times.
      if (attempt < (isTimeout ? Math.min(1, maxRetries) : maxRetries)) { await sleep(delay(), deps.signal); continue }
      throw lastError
    }

    if (streams && response.ok && response.body && /text\/event-stream/i.test(response.headers.get('content-type') ?? '')) {
      const read = target.protocol === 'anthropic' ? fromAnthropic : fromOpenAI
      const got = await gather(target.protocol, response.body, (more) => { told = true; deps.onText!(more) }).catch(() => {
        if (deps.signal?.aborted) throw new ModelError('abort', 'Stopped while the model was answering.')
        return { raw: {}, whole: false, broke: timeout.aborted ? undefined : '' }
      })
      if (got.whole) return read(got.raw)
      lastError = new ModelError(timeout.aborted ? 'timeout' : got.broke ? 'server' : 'network', timeout.aborted ? `${label} took too long to answer.` : `${label} broke off in the middle of an answer.${got.broke ? ` ${scrub(got.broke.slice(0, 300), target.apiKey)}` : ''}`)
      if (!told && attempt < maxRetries) { await sleep(delay(), deps.signal); continue }
      throw lastError
    }

    const rawText = await response.text().catch(() => {
      if (deps.signal?.aborted) throw new ModelError('abort', 'Stopped while the model was answering.')
      if (timeout.aborted) throw new ModelError('timeout', `${label} took too long to answer.`)
      return ''
    })
    if (response.ok) {
      let parsed: unknown
      try { parsed = JSON.parse(rawText) } catch { throw new ModelError('bad', `${label} sent back something that could not be read.`, { status: response.status }) }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new ModelError('bad', `${label} sent back an empty answer.`, { status: response.status })
      return target.protocol === 'anthropic' ? fromAnthropic(parsed as Record<string, unknown>) : fromOpenAI(parsed as Record<string, unknown>)
    }

    const detail = extractErrorMessage(rawText, target.apiKey)
    if (response.status === 401 || response.status === 403) {
      throw new ModelError('auth', `${label} refused the key. Check that the key is whole and still active.`, { status: response.status })
    }
    if (response.status === 429 || response.status >= 500) {
      const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'))
      const kind: ModelErrorKind = response.status === 429 ? 'rate' : 'server'
      lastError = new ModelError(kind, response.status === 429 ? `${label} asked us to slow down.${detail ? ` ${detail}` : ''}` : `${label} had a server error (${response.status}).${detail ? ` ${detail}` : ''}`, { status: response.status, retryAfterMs })
      if (attempt < maxRetries) { await sleep(retryAfterMs ?? delay(), deps.signal); continue }
      throw lastError
    }
    if (streams && (response.status === 400 || response.status === 422) && /stream/i.test(rawText)) { streams = false; continue }
    if (isTooLongResponse(response.status, rawText, detail)) {
      throw new ModelError('overflow', `${label} refused the request because the conversation is too long (${response.status}).${detail ? ` ${detail}` : ''}`, { status: response.status })
    }
    throw new ModelError('bad', `${label} refused the request (${response.status}).${detail ? ` ${detail}` : ''}`, { status: response.status })
  }
  throw lastError ?? new ModelError('server', `${label} did not answer.`)
}

export type KeyCheck = { ok: true; line?: string } | { ok: false; kind: 'auth' | 'quiet' }

/** Checks that a key opens the chosen model service without sending any business data. */
export async function tryModelKey(
  target: Pick<ModelTarget, 'protocol' | 'baseUrl' | 'apiKey' | 'headers'>,
  way: typeof fetch = fetch,
  timeoutMs = 12_000,
): Promise<KeyCheck> {
  if (!target.baseUrl.trim() || !target.apiKey.trim()) return { ok: false, kind: 'auth' }
  const clean = target.baseUrl.trim().replace(/\/+$/, '')
  const url = target.protocol === 'anthropic'
    ? endpointOf(clean, '/v1/models')
    : clean.endsWith('/chat/completions')
      ? `${clean.slice(0, -'/chat/completions'.length)}/models`
      : endpointOf(clean, '/models')
  const headers: Record<string, string> = target.protocol === 'anthropic'
    ? { 'x-api-key': target.apiKey, 'anthropic-version': ANTHROPIC_VERSION, ...target.headers }
    : { authorization: `Bearer ${target.apiKey}`, ...target.headers }
  try {
    const response = await way(url, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) })
    const text = (await response.text().catch(() => '')).slice(0, 200_000)
    if (response.status === 200) {
      try {
        const body = JSON.parse(text) as { data?: { id?: string }[] }
        const count = Array.isArray(body.data) ? body.data.length : 0
        return { ok: true, ...(count ? { line: `${count} models` } : {}) }
      } catch {
        return { ok: true }
      }
    }
    if (response.status === 401 || response.status === 403) return { ok: false, kind: 'auth' }
    if (response.status === 429 || response.status >= 500) return { ok: false, kind: 'quiet' }
    return { ok: false, kind: 'auth' }
  } catch {
    return { ok: false, kind: 'quiet' }
  }
}
