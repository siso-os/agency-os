// origin: siso build. The agent loop: one step at a time over a single JSON state, so a restart picks up where it stood and
// no tool is called twice. Trims long answers, folds old ones when talk grows large, and stops after three identical failures.
import { callModel, ModelError, usageMicros, type CallDeps, type Message, type ModelPrice, type ModelTarget, type ToolCall, type ToolDef, type Usage } from './model.ts'

export type LoopStatus = 'running' | 'done' | 'waiting' | 'stopped' | 'budget' | 'steps' | 'failed'
export type FailKind = 'auth' | 'stuck' | 'error' | 'rate'

export interface PendingCall {
  id: string
  name: string
  input: Record<string, unknown>
  /** Deterministic idempotency key for this call, passed to the tool as `once`. */
  once: string
}

export interface DoneCall {
  id: string
  name: string
  once: string
  text: string
  isError?: boolean
  wait?: { why: string; deed?: string }
}

export interface PreparedSummary {
  /** Index in `messages` where the verbatim recent tail starts (`messages[1..anchorEnd-1]` were summarized). */
  anchorEnd: number
  /** Deterministic fingerprint of `system` and `messages.slice(0, anchorEnd)` when the summary was prepared. */
  fingerprint: string
  /** Concise summary standing in for `messages[1..anchorEnd-1]`. */
  text: string
}

export interface LoopState {
  id: string
  /** Per-run unique key isolating in-memory work when two clients or processes reuse the same chat id. */
  runKey?: string
  status: LoopStatus
  system: string
  messages: Message[]
  step: number
  maxSteps: number
  usage: Usage
  /** Exact USD cost in micro-dollars (1_000_000 = $1.00). */
  costMicros: number
  /** True when any model call lacked provider usage figures or a model price, so the cost is unknown rather than zero. */
  costUnknown?: true
  budgetMicros?: number
  /** Tool calls from the current assistant turn; persisted across calls so restarts never re-run finished tools. */
  pending?: { calls: PendingCall[]; done: DoneCall[] }
  /** Consecutive failure count per (tool, canonical input) signature. */
  failures: Record<string, number>
  /** Timestamp (ms) and model key of the latest model reply, used to detect a warm prompt cache. */
  cacheWarm?: { at: number; model: string }
  /** Summary of older turns prepared ahead while the prompt cache was warm; applied only when room is needed and still valid. */
  preparedSummary?: PreparedSummary
  answer?: string
  waiting?: { why: string; deed?: string }
  failed?: { kind: FailKind; message: string }
}

export interface ToolRunInput {
  callId: string
  name: string
  input: Record<string, unknown>
  /** Unique idempotency key for this specific tool invocation. */
  once: string
}

export interface ToolRunResult {
  text: string
  isError?: boolean
  /** Signals that the loop must pause and wait for a person's answer before continuing. */
  wait?: { why: string; deed?: string }
}

export interface LoopLimits {
  /** Max characters kept from a single tool answer. Default: 12_000. */
  maxToolChars?: number
  /** Fold older tool results when total message text exceeds this. Default: 80_000. */
  maxContextChars?: number
  /** How many recent messages stay unfolded during folding. Default: 6. */
  keepRecent?: number
  /** Stop after the exact same tool call fails this many times. Default: 3. */
  repeatFailures?: number
  /** Prepare a summary of older turns beside the running chat while the provider's prompt cache is warm. Default: true. */
  summarizeAhead?: boolean
  /** Start preparing a summary once message length reaches this share of maxContextChars. Default: 0.65. */
  summaryStartShare?: number
  /** Minimum characters of older turns required before preparing a summary. Default: 2_000. */
  minSummaryChars?: number
  /** Warm prompt-cache lifetime in ms; a summary is only started while the cache is still warm. Default: 270_000. */
  cacheWarmMs?: number
}

export interface StepDeps extends CallDeps {
  target: ModelTarget
  tools: ToolDef[]
  runTool: (call: ToolRunInput) => Promise<ToolRunResult> | ToolRunResult
  price?: ModelPrice | null
  limits?: LoopLimits
  /** Optional tenant/client isolation key for in-memory background summaries. */
  scope?: string
  /** Clock in milliseconds, used to check whether the provider's prompt cache is still warm. Default: Date.now. */
  now?: () => number
  /** Checked before each model call and before each tool call. */
  shouldStop?: () => Promise<boolean> | boolean
  /** Called whenever durable state advances (before and after each tool call, and at step end). */
  onSave?: (state: LoopState) => Promise<void> | void
}

export interface StartOptions {
  id: string
  system: string
  task: string
  history?: Message[]
  maxSteps?: number
  budgetMicros?: number
}

const DEFAULT_MAX_STEPS = 20
const DEFAULT_MAX_TOOL_CHARS = 12_000
const DEFAULT_MAX_CONTEXT_CHARS = 80_000
const DEFAULT_KEEP_RECENT = 6
const DEFAULT_REPEAT_FAILURES = 3
const DEFAULT_SUMMARY_START_SHARE = 0.8
const DEFAULT_MIN_SUMMARY_CHARS = 2_000
const DEFAULT_CACHE_WARM_MS = 270_000
const CHARS_PER_TOKEN = 4
const SUMMARY_MAX_TOKENS = 600
const SUMMARY_PREFIX = '[Summary of earlier conversation]\n'
const SUMMARY_PROMPT = 'Summarise the conversation above after the first user message so the agent can continue without the older turns. Keep it concise, factual, and self-contained. Preserve every instruction, preference, constraint, or correction from the user, all key facts, IDs, numbers, tool outcomes, errors, and open items. Do not call any tools. Reply with the summary text only.'
export const SHRINK_STEPS = [0.85, 0.7, 0.5, 0.35] as const

let runKeyCounter = 0
function newRunKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  runKeyCounter += 1
  return `${Date.now().toString(36)}-${runKeyCounter.toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function startLoop({ id, system, task, history = [], maxSteps = DEFAULT_MAX_STEPS, budgetMicros }: StartOptions): LoopState {
  return {
    id,
    runKey: newRunKey(),
    status: 'running',
    system,
    messages: [...history, { role: 'user', text: task }],
    step: 0,
    maxSteps,
    usage: { input: 0, output: 0 },
    costMicros: 0,
    ...(budgetMicros === undefined ? {} : { budgetMicros }),
    failures: {},
  }
}

/** Resumes a paused loop (e.g. after a person answered yes/no or sent a follow-up message). */
export function resumeLoop(state: LoopState, reply?: string, extra?: { maxSteps?: number; budgetMicros?: number }): LoopState {
  const { waiting: _waiting, failed: _failed, answer: _answer, ...rest } = state
  return {
    ...rest,
    status: 'running',
    ...(extra?.maxSteps === undefined ? {} : { maxSteps: extra.maxSteps }),
    ...(extra?.budgetMicros === undefined ? {} : { budgetMicros: extra.budgetMicros }),
    messages: reply && reply.trim() ? [...state.messages, { role: 'user', text: reply.trim() }] : state.messages,
  }
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`).join(',')}}`
}

export function trimToolText(text: string, maxChars = DEFAULT_MAX_TOOL_CHARS): string {
  if (text.length <= maxChars) return text
  const note = `\n[... trimmed: showing first ${maxChars} of ${text.length} characters. Narrow your query or open a smaller slice.]`
  return text.slice(0, maxChars) + note
}

export function messageChars(messages: Message[]): number {
  let total = 0
  for (const msg of messages) {
    if (msg.role === 'assistant') {
      total += msg.text.length
      if (msg.calls) total += JSON.stringify(msg.calls).length
    } else {
      total += msg.text.length
    }
  }
  return total
}

interface TurnGroup {
  start: number
  end: number
  messages: Message[]
  hasUser: boolean
  completeToolPair: boolean
}

/** Partitions messages into atomic units so an assistant tool-call turn and all of its tool answers never split. */
function groupTurns(messages: Message[]): TurnGroup[] {
  const groups: TurnGroup[] = []
  let i = 0
  while (i < messages.length) {
    const msg = messages[i]!
    if (msg.role === 'assistant' && msg.calls?.length) {
      let end = i + 1
      while (end < messages.length && messages[end]!.role === 'tool') end += 1
      const slice = messages.slice(i, end)
      const answered = new Set(slice.slice(1).filter((m): m is Extract<Message, { role: 'tool' }> => m.role === 'tool').map((m) => m.callId))
      const completeToolPair = msg.calls.every((call) => answered.has(call.id))
      groups.push({ start: i, end, messages: slice, hasUser: false, completeToolPair })
      i = end
      continue
    }
    groups.push({ start: i, end: i + 1, messages: [msg], hasUser: msg.role === 'user', completeToolPair: false })
    i += 1
  }
  return groups
}

function recentBoundary(groups: TurnGroup[], totalMessages: number, keepRecent: number): number {
  if (groups.length <= 1) return groups.length
  const rawCutoff = Math.max(groups[0]!.end, totalMessages - Math.max(1, keepRecent))
  let groupIndex = groups.length - 1
  for (let idx = 1; idx < groups.length; idx++) {
    if (groups[idx]!.end > rawCutoff) {
      groupIndex = idx
      break
    }
  }
  return Math.max(1, Math.min(groupIndex, groups.length - 1))
}

function foldToolOutput(msg: Extract<Message, { role: 'tool' }>): Extract<Message, { role: 'tool' }> {
  if (msg.text.startsWith('[Earlier ')) return msg
  const placeholder = `[Earlier ${msg.name} output folded (${msg.text.length} chars)]`
  return placeholder.length < msg.text.length ? { ...msg, text: placeholder } : msg
}

function foldAssistantBulk(msg: Extract<Message, { role: 'assistant' }>): Extract<Message, { role: 'assistant' }> {
  let changed = false
  let text = msg.text
  if (text.length > 240 && !text.startsWith('[Earlier ')) {
    const next = `${text.slice(0, 180)}... [folded ${text.length} chars]`
    if (next.length < text.length) { text = next; changed = true }
  }
  let calls = msg.calls
  if (calls?.length) {
    const nextCalls = calls.map((call) => {
      const rawLen = JSON.stringify(call.input).length
      if (rawLen <= 160) return call
      changed = true
      return { ...call, input: { _folded: `${rawLen} chars` } }
    })
    calls = nextCalls
  }
  if (!changed) return msg
  return { role: 'assistant', text, ...(calls?.length ? { calls } : {}) }
}

/** Folds older tool outputs to short placeholders when conversation length exceeds the budget, keeping recent tool pairs intact. */
export function foldMessages(messages: Message[], maxChars = DEFAULT_MAX_CONTEXT_CHARS, keepRecent = DEFAULT_KEEP_RECENT): Message[] {
  if (messageChars(messages) <= maxChars) return messages
  const groups = groupTurns(messages)
  const recentIdx = recentBoundary(groups, messages.length, keepRecent)
  const cutoff = groups[recentIdx]?.start ?? messages.length
  return messages.map((msg, index): Message => {
    if (index === 0 || index >= cutoff || msg.role !== 'tool') return msg
    return foldToolOutput(msg)
  })
}

/**
 * Progressively shrinks older turns to fit under `targetChars` without splitting tool-call/answer pairs,
 * touching the first message or the last turn, or dropping any user message.
 */
export function shrinkMessages(messages: Message[], targetChars: number, keepRecent = DEFAULT_KEEP_RECENT): Message[] {
  if (messageChars(messages) <= targetChars) return messages
  const groups = groupTurns(messages)
  if (groups.length <= 2) return messages
  const recentIdx = recentBoundary(groups, messages.length, keepRecent)
  const lastIdx = groups.length - 1

  const working: (TurnGroup | null)[] = groups.map((g) => ({ ...g, messages: [...g.messages] }))
  const totalChars = () => working.reduce((sum, g) => sum + (g ? messageChars(g.messages) : 0), 0)
  let total = totalChars()

  const foldOutputsInRange = (from: number, to: number) => {
    for (let gi = from; gi < to && total > targetChars; gi++) {
      const group = working[gi]
      if (!group || !group.completeToolPair) continue
      for (let mi = 0; mi < group.messages.length && total > targetChars; mi++) {
        const msg = group.messages[mi]!
        if (msg.role !== 'tool') continue
        const next = foldToolOutput(msg)
        if (next !== msg) {
          total -= msg.text.length - next.text.length
          group.messages[mi] = next
        }
      }
    }
  }

  const foldAssistantInRange = (from: number, to: number) => {
    for (let gi = from; gi < to && total > targetChars; gi++) {
      const group = working[gi]
      if (!group || group.hasUser) continue
      if (group.messages[0]?.role === 'assistant' && group.messages[0].calls?.length && !group.completeToolPair) continue
      for (let mi = 0; mi < group.messages.length && total > targetChars; mi++) {
        const msg = group.messages[mi]!
        if (msg.role !== 'assistant') continue
        const before = messageChars([msg])
        const next = foldAssistantBulk(msg)
        if (next !== msg) {
          total -= before - messageChars([next])
          group.messages[mi] = next
        }
      }
    }
  }

  const dropCompletedToolsInRange = (from: number, to: number) => {
    for (let gi = from; gi < to && total > targetChars; gi++) {
      const group = working[gi]
      if (!group || group.hasUser) continue
      if (group.completeToolPair) {
        total -= messageChars(group.messages)
        working[gi] = null
      } else if (group.messages.length === 1 && group.messages[0]!.role === 'assistant' && !group.messages[0]!.calls?.length) {
        const msg = group.messages[0]!
        const placeholder = '[Earlier reply folded]'
        if (placeholder.length < msg.text.length) {
          total -= msg.text.length - placeholder.length
          group.messages[0] = { role: 'assistant', text: placeholder }
        }
      }
    }
  }

  // First shrink the older turns before keepRecent, oldest first.
  foldOutputsInRange(1, recentIdx)
  if (total > targetChars) foldAssistantInRange(1, recentIdx)
  if (total > targetChars) dropCompletedToolsInRange(1, recentIdx)

  // If still too long, shrink older turns inside keepRecent while keeping the first message and the last turn whole.
  if (total > targetChars) foldOutputsInRange(recentIdx, lastIdx)
  if (total > targetChars) foldAssistantInRange(recentIdx, lastIdx)
  if (total > targetChars) dropCompletedToolsInRange(recentIdx, lastIdx)

  return working.flatMap((g) => (g ? g.messages : []))
}

function modelKey(target: ModelTarget): string {
  return `${target.protocol}:${target.baseUrl.trim()}:${target.model.trim()}`
}

/** Deterministic fingerprint of `system` and a message prefix, with zero Node-only imports. */
export function prefixFingerprint(system: string, messages: Message[]): string {
  const raw = stableJson([system, messages])
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b1
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01000193)
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b)
    h2 = (h2 << 13) | (h2 >>> 19)
  }
  return `${raw.length}:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}`
}

function summaryAnchorEnd(messages: Message[], keepRecent: number, maxContextChars: number): number {
  const groups = groupTurns(messages)
  if (groups.length <= 2) return 0
  let recentIdx = recentBoundary(groups, messages.length, keepRecent)
  const targetTailChars = Math.floor(maxContextChars * 0.35)
  while (recentIdx < groups.length - 1 && messageChars(messages.slice(groups[recentIdx]!.start)) > targetTailChars) {
    recentIdx += 1
  }
  if (recentIdx <= 1) return 0
  return groups[recentIdx]!.start
}

/**
 * Applies a previously prepared summary if it still matches the current system prompt and older turns,
 * does not split any tool pair, has not fallen too far behind, and actually shortens the conversation.
 */
export function applyPreparedSummary(
  system: string,
  messages: Message[],
  summary: PreparedSummary,
  maxContextChars = DEFAULT_MAX_CONTEXT_CHARS,
  keepRecent = DEFAULT_KEEP_RECENT,
): Message[] | null {
  const clean = summary.text.trim()
  if (!clean) return null
  if (summary.anchorEnd <= 1 || summary.anchorEnd > messages.length) return null
  if (prefixFingerprint(system, messages.slice(0, summary.anchorEnd)) !== summary.fingerprint) return null
  const tail = messages.slice(summary.anchorEnd)
  if (tail[0]?.role === 'tool') return null
  if (messageChars(tail) > Math.floor(maxContextChars * 0.75)) return null
  const summaryMsg: Message = { role: 'user', text: `${SUMMARY_PREFIX}${clean}` }
  const raw: Message[] = [messages[0]!, summaryMsg, ...tail]
  // Fold any older tool outputs in the tail outside keepRecent so swapping in the summary never rewrites bulky old tool blobs.
  const next = foldMessages(raw, 0, keepRecent)
  if (messageChars(next) >= messageChars(foldMessages(messages, 0, keepRecent))) return null
  return next
}

interface InflightSummary {
  runId: string
  anchorEnd: number
  fingerprint: string
  controller: AbortController
  status: 'pending' | 'ready' | 'failed'
  text?: string
  usage?: Usage
  costMicros: number
  costUnknown: boolean
  accounted: boolean
  promise: Promise<void>
}

const inflightSummaries = new Map<string, InflightSummary>()

function clearPreparedSummary(state: LoopState): LoopState {
  if (!state.preparedSummary) return state
  const { preparedSummary: _removed, ...rest } = state
  return rest
}

function prefixStillMatches(system: string, messages: Message[], anchorEnd: number, fingerprint: string): boolean {
  return anchorEnd > 1 && anchorEnd <= messages.length && prefixFingerprint(system, messages.slice(0, anchorEnd)) === fingerprint
}

function creditSummary(state: LoopState, entry: InflightSummary): LoopState {
  if (entry.accounted || entry.status !== 'ready' || !entry.usage) return state
  entry.accounted = true
  const nextUsage = addUsage(state.usage, entry.usage)
  const nextCost = state.costMicros + entry.costMicros
  const nextUnknown = state.costUnknown || entry.costUnknown
  const stillValid = Boolean(entry.text) && prefixStillMatches(state.system, state.messages, entry.anchorEnd, entry.fingerprint)
  const base = clearPreparedSummary({
    ...state,
    usage: nextUsage,
    costMicros: nextCost,
    ...(nextUnknown ? { costUnknown: true as const } : {}),
  })
  if (!stillValid || !entry.text) return base
  return {
    ...base,
    preparedSummary: { anchorEnd: entry.anchorEnd, fingerprint: entry.fingerprint, text: entry.text },
  }
}

function inflightKey(state: LoopState, deps: Pick<StepDeps, 'target' | 'scope'>): string {
  const targetHash = prefixFingerprint(deps.scope ?? '', [{
    role: 'user',
    text: `${deps.target.protocol}|${deps.target.baseUrl.trim()}|${deps.target.model.trim()}|${deps.target.apiKey}`,
  }])
  return `${state.runKey ?? ''}:${state.id}:${targetHash}`
}

function cancelInflightSummary(key: string): void {
  const entry = inflightSummaries.get(key)
  if (!entry) return
  if (entry.status === 'pending') entry.controller.abort()
  inflightSummaries.delete(key)
}

async function settleInflightSummary(
  initial: LoopState,
  key: string,
  options: { awaitMatching: boolean; signal?: AbortSignal },
): Promise<LoopState> {
  let state = initial
  if (state.preparedSummary && !prefixStillMatches(state.system, state.messages, state.preparedSummary.anchorEnd, state.preparedSummary.fingerprint)) {
    state = clearPreparedSummary(state)
  }
  const entry = inflightSummaries.get(key)
  if (!entry) return state

  const matches = prefixStillMatches(state.system, state.messages, entry.anchorEnd, entry.fingerprint)
  if (!matches) {
    if (entry.status === 'pending') entry.controller.abort()
    else if (entry.status === 'ready') state = creditSummary(state, entry)
    inflightSummaries.delete(key)
    return state
  }

  if (entry.status === 'pending' && options.awaitMatching) {
    if (options.signal?.aborted) {
      entry.controller.abort()
      inflightSummaries.delete(key)
      return state
    }
    const onAbort = () => entry.controller.abort()
    options.signal?.addEventListener('abort', onAbort, { once: true })
    try {
      await entry.promise
    } finally {
      options.signal?.removeEventListener('abort', onAbort)
    }
  }

  if (entry.status === 'ready') {
    state = creditSummary(state, entry)
    inflightSummaries.delete(key)
  } else if (entry.status === 'failed') {
    inflightSummaries.delete(key)
  }
  return state
}

/**
 * Checks whether preparing a warm-cache summary now is expected to save more money on likely remaining steps
 * than free tool-output folding alone, accounting for cached reads, cache writes, and summary output cost.
 */
function summaryIsWorthwhile(
  state: LoopState,
  candidateMessages: Message[],
  anchorEnd: number,
  keepRecent: number,
  maxContextChars: number,
  price: ModelPrice | null | undefined,
): boolean {
  const remainingSteps = Math.max(0, state.maxSteps - state.step)
  if (remainingSteps < 3) return false

  const olderMessages = candidateMessages.slice(1, anchorEnd)
  const foldedOlderChars = messageChars(olderMessages.map((m) => (m.role === 'tool' ? foldToolOutput(m) : m)))
  const persistentOlderTokens = foldedOlderChars / CHARS_PER_TOKEN
  const estOutTokens = Math.min(SUMMARY_MAX_TOKENS, Math.max(100, Math.round(persistentOlderTokens * 0.25)))
  const persistentSavedTokens = persistentOlderTokens - estOutTokens
  if (persistentSavedTokens <= 100) return false

  const groups = groupTurns(candidateMessages)
  const turnCount = Math.max(1, groups.length - 1)
  const avgTurnTokens = Math.max(50, messageChars(candidateMessages.slice(1)) / turnCount / CHARS_PER_TOKEN)
  const recentIdx = recentBoundary(groups, candidateMessages.length, keepRecent)
  const recentWindowTokens = messageChars(candidateMessages.slice(groups[recentIdx]!.start)) / CHARS_PER_TOKEN

  const foldedNowChars = messageChars(foldMessages(candidateMessages, 0, keepRecent))
  const foldHeadroomTokens = Math.max(0, (maxContextChars - foldedNowChars) / CHARS_PER_TOKEN)
  const foldCycleSteps = Math.max(1, Math.floor(foldHeadroomTokens / avgTurnTokens) + 1)

  const postSummaryChars = messageChars([candidateMessages[0]!]) + estOutTokens * CHARS_PER_TOKEN + recentWindowTokens * CHARS_PER_TOKEN
  const summaryHeadroomTokens = Math.max(0, (maxContextChars - postSummaryChars) / CHARS_PER_TOKEN)
  const summaryCycleSteps = Math.max(1, Math.floor(summaryHeadroomTokens / avgTurnTokens) + 1)
  if (summaryCycleSteps < 2) return false

  const p = price ?? { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 }
  const readRate = p.cacheRead ?? p.input * 0.1
  const writeRate = p.cacheWrite ?? p.input
  const outRate = p.output

  const prefixTokens = messageChars(candidateMessages.slice(0, anchorEnd)) / CHARS_PER_TOKEN
  const promptTokens = Math.ceil(SUMMARY_PROMPT.length / CHARS_PER_TOKEN)
  const expectedCost = prefixTokens * readRate + promptTokens * writeRate + estOutTokens * outRate + estOutTokens * writeRate

  const horizonSteps = Math.min(remainingSteps, summaryCycleSteps)
  const avoidedBusts = Math.max(0, Math.ceil(horizonSteps / foldCycleSteps) - 1)
  const hasFoldableTools = olderMessages.some((m) => m.role === 'tool' && !m.text.startsWith('[Earlier '))
  const bustSavings = hasFoldableTools ? avoidedBusts * Math.max(0, recentWindowTokens - avgTurnTokens) * writeRate : 0

  const likelySteps = Math.min(remainingSteps, Math.max(horizonSteps, Math.min(state.step, 12)))
  const readSavings = likelySteps * persistentSavedTokens * readRate
  const expectedSavings = bustSavings + readSavings

  // Require > 15% savings margin (115/100) using integer multipliers to avoid IEEE-754 1.15 drift.
  return expectedSavings * 100 > expectedCost * 115
}

function maybeStartSummaryAhead(state: LoopState, key: string, candidateMessages: Message[], deps: StepDeps, nowMs: number): void {
  if (deps.limits?.summarizeAhead === false) return
  if (state.status !== 'running') return
  if (state.step >= state.maxSteps) return
  if (state.budgetMicros !== undefined && state.costMicros >= state.budgetMicros) return
  if (deps.signal?.aborted) return

  const cacheWarmMs = deps.limits?.cacheWarmMs ?? DEFAULT_CACHE_WARM_MS
  if (!state.cacheWarm || state.cacheWarm.model !== modelKey(deps.target) || nowMs - state.cacheWarm.at > cacheWarmMs) return

  const maxContextChars = deps.limits?.maxContextChars ?? DEFAULT_MAX_CONTEXT_CHARS
  const startShare = deps.limits?.summaryStartShare ?? DEFAULT_SUMMARY_START_SHARE
  if (messageChars(candidateMessages) < Math.floor(maxContextChars * startShare)) return

  const keepRecent = deps.limits?.keepRecent ?? DEFAULT_KEEP_RECENT
  const anchorEnd = summaryAnchorEnd(candidateMessages, keepRecent, maxContextChars)
  if (anchorEnd <= 1) return

  const minSummaryChars = deps.limits?.minSummaryChars ?? DEFAULT_MIN_SUMMARY_CHARS
  if (messageChars(candidateMessages.slice(1, anchorEnd)) < minSummaryChars) return

  const prefix = candidateMessages.slice(0, anchorEnd)
  const fingerprint = prefixFingerprint(state.system, prefix)
  const usableTailLimit = Math.floor(maxContextChars * 0.75)

  if (
    state.preparedSummary
    && applyPreparedSummary(state.system, candidateMessages, state.preparedSummary, maxContextChars, keepRecent) !== null
  ) {
    return
  }

  const existing = inflightSummaries.get(key)
  if (existing && existing.status !== 'failed') {
    if (existing.fingerprint === fingerprint) return
    if (
      prefixStillMatches(state.system, candidateMessages, existing.anchorEnd, existing.fingerprint)
      && messageChars(candidateMessages.slice(existing.anchorEnd)) <= usableTailLimit
    ) {
      return
    }
    if (existing.status === 'pending') existing.controller.abort()
    inflightSummaries.delete(key)
  }

  if (!summaryIsWorthwhile(state, candidateMessages, anchorEnd, keepRecent, maxContextChars, deps.price)) return

  const controller = new AbortController()
  const onParentAbort = () => controller.abort()
  deps.signal?.addEventListener('abort', onParentAbort, { once: true })

  const summaryTarget: ModelTarget = {
    ...deps.target,
    maxTokens: Math.min(deps.target.maxTokens ?? 4096, SUMMARY_MAX_TOKENS),
    maxRetries: Math.min(deps.target.maxRetries ?? 1, 1),
  }
  const entry: InflightSummary = {
    runId: state.id,
    anchorEnd,
    fingerprint,
    controller,
    status: 'pending',
    costMicros: 0,
    costUnknown: false,
    accounted: false,
    promise: Promise.resolve(),
  }
  entry.promise = callModel(
    summaryTarget,
    { system: state.system, messages: [...prefix, { role: 'user', text: SUMMARY_PROMPT }], tools: deps.tools },
    { fetch: deps.fetch, signal: controller.signal, sleep: deps.sleep },
  ).then(
    (reply) => {
      entry.usage = reply.usage
      entry.costMicros = usageMicros(reply.usage, deps.price ?? null)
      entry.costUnknown = reply.usage.measured === false || !deps.price
      entry.text = reply.text.trim()
      entry.status = 'ready'
    },
    () => {
      entry.status = 'failed'
    },
  ).finally(() => {
    deps.signal?.removeEventListener('abort', onParentAbort)
  })
  inflightSummaries.set(key, entry)
}

function addUsage(a: Usage, b: Usage): Usage {
  const cacheRead = (a.cacheRead ?? 0) + (b.cacheRead ?? 0)
  const cacheWrite = (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0)
  const measured = a.measured === false || b.measured === false ? false : undefined
  return {
    input: a.input + b.input,
    output: a.output + b.output,
    ...(cacheRead ? { cacheRead } : {}),
    ...(cacheWrite ? { cacheWrite } : {}),
    ...(measured === false ? { measured } : {}),
  }
}

function toPending(runId: string, step: number, calls: ToolCall[]): PendingCall[] {
  return calls.map((call, index) => ({
    id: call.id,
    name: call.name,
    input: call.input,
    once: `${runId}-s${step}-c${index + 1}`,
  }))
}

const NUM_RE = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/

function fitValue(value: unknown, schema: Record<string, unknown> | undefined): unknown {
  if (!schema || typeof schema !== 'object') return value
  const variants = Array.isArray(schema.anyOf)
    ? schema.anyOf
    : Array.isArray(schema.oneOf)
      ? schema.oneOf
      : undefined
  if (variants) {
    for (const branch of variants) {
      if (!branch || typeof branch !== 'object') continue
      const fitted = fitValue(value, branch as Record<string, unknown>)
      if (fitted !== value) return fitted
    }
    return value
  }
  const types = Array.isArray(schema.type)
    ? schema.type.filter((one): one is string => typeof one === 'string')
    : typeof schema.type === 'string'
      ? [schema.type]
      : []
  if (types.includes('string') && typeof value === 'string') return value
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (types.includes('boolean')) {
      if (trimmed === 'true') return true
      if (trimmed === 'false') return false
    }
    if ((types.includes('number') || types.includes('integer')) && NUM_RE.test(trimmed)) {
      const n = Number(trimmed)
      if (Number.isFinite(n) && (!types.includes('integer') || types.includes('number') || Number.isInteger(n))) return n
    }
    if (types.includes('array') && trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          const itemSchema = schema.items && typeof schema.items === 'object' ? schema.items as Record<string, unknown> : undefined
          return itemSchema ? parsed.map((one) => fitValue(one, itemSchema)) : parsed
        }
      } catch { /* leave invalid JSON string unchanged */ }
    }
    if (types.includes('object') && trimmed.startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(trimmed)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return fitInput(parsed as Record<string, unknown>, schema)
        }
      } catch { /* leave invalid JSON string unchanged */ }
    }
    return value
  }
  if (Array.isArray(value) && schema.items && typeof schema.items === 'object') {
    const itemSchema = schema.items as Record<string, unknown>
    return value.map((one) => fitValue(one, itemSchema))
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && schema.properties && typeof schema.properties === 'object') {
    return fitInput(value as Record<string, unknown>, schema)
  }
  return value
}

/** Fits stringified numbers, booleans, arrays, or objects in a tool call's input to its JSON schema without guessing. */
export function fitInput(input: Record<string, unknown>, schema?: Record<string, unknown>): Record<string, unknown> {
  if (!schema || typeof schema !== 'object' || !schema.properties || typeof schema.properties !== 'object') return input
  const props = schema.properties as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    const fieldSchema = props[key]
    out[key] = fieldSchema && typeof fieldSchema === 'object'
      ? fitValue(value, fieldSchema as Record<string, unknown>)
      : value
  }
  return out
}

async function save(state: LoopState, onSave?: StepDeps['onSave']): Promise<LoopState> {
  if (onSave) await onSave(state)
  return state
}

async function stopped(deps: Pick<StepDeps, 'signal' | 'shouldStop'>): Promise<boolean> {
  if (deps.signal?.aborted) return true
  if (deps.shouldStop) return Boolean(await deps.shouldStop())
  return false
}

/** Runs one step of the loop: either resumes pending tool calls after a restart, or asks the model once and runs its tools. */
export async function stepLoop(initial: LoopState, deps: StepDeps): Promise<LoopState> {
  if (initial.status !== 'running') return initial
  let state: LoopState = initial.runKey ? initial : { ...initial, runKey: newRunKey() }
  const summaryKey = inflightKey(state, deps)
  const maxToolChars = deps.limits?.maxToolChars ?? DEFAULT_MAX_TOOL_CHARS
  const maxContextChars = deps.limits?.maxContextChars ?? DEFAULT_MAX_CONTEXT_CHARS
  const keepRecent = deps.limits?.keepRecent ?? DEFAULT_KEEP_RECENT
  const repeatFailures = deps.limits?.repeatFailures ?? DEFAULT_REPEAT_FAILURES
  const now = deps.now ?? Date.now

  const finishTerminal = async (next: LoopState): Promise<LoopState> => {
    const settled = await settleInflightSummary(next, summaryKey, { awaitMatching: false })
    cancelInflightSummary(summaryKey)
    return save(settled, deps.onSave)
  }

  if (await stopped(deps)) return finishTerminal({ ...state, status: 'stopped' })

  // Only check budget and step limit before starting a new model turn (finishing pending tools costs no tokens).
  if (!state.pending) {
    const needsRoom = messageChars(state.messages) > maxContextChars
    state = await settleInflightSummary(state, summaryKey, { awaitMatching: needsRoom, signal: deps.signal })
    if (await stopped(deps)) return finishTerminal({ ...state, status: 'stopped' })

    if (state.budgetMicros !== undefined && state.costMicros >= state.budgetMicros) {
      return finishTerminal({ ...state, status: 'budget' })
    }
    if (state.step >= state.maxSteps) {
      return finishTerminal({ ...state, status: 'steps' })
    }

    let baseMessages = state.messages
    if (needsRoom && state.preparedSummary) {
      const summarized = applyPreparedSummary(state.system, baseMessages, state.preparedSummary, maxContextChars, keepRecent)
      state = clearPreparedSummary(state)
      if (summarized) baseMessages = summarized
    }

    let sent = foldMessages(baseMessages, maxContextChars, keepRecent)
    let reply
    let rejectedChars: number | undefined
    let triedSummaryOnOverflow = false
    for (let shrinkIndex = 0; ; shrinkIndex++) {
      try {
        reply = await callModel(deps.target, { system: state.system, messages: sent, tools: deps.tools }, { fetch: deps.fetch, signal: deps.signal, sleep: deps.sleep, onText: deps.onText })
        break
      } catch (error) {
        if (error instanceof ModelError && error.kind === 'abort') return finishTerminal({ ...state, status: 'stopped' })
        if (error instanceof ModelError && error.kind === 'auth') {
          return finishTerminal({ ...state, status: 'failed', failed: { kind: 'auth', message: error.message } })
        }
        if (error instanceof ModelError && error.kind === 'overflow') {
          if (!triedSummaryOnOverflow) {
            triedSummaryOnOverflow = true
            state = await settleInflightSummary(state, summaryKey, { awaitMatching: true, signal: deps.signal })
            if (await stopped(deps)) return finishTerminal({ ...state, status: 'stopped' })
            if (state.budgetMicros !== undefined && state.costMicros >= state.budgetMicros) {
              return finishTerminal({ ...state, status: 'budget' })
            }
            if (state.preparedSummary) {
              const summarized = applyPreparedSummary(state.system, sent, state.preparedSummary, maxContextChars, keepRecent)
              state = clearPreparedSummary(state)
              if (summarized && messageChars(summarized) < messageChars(sent)) {
                sent = summarized
                shrinkIndex -= 1
                continue
              }
            }
          }
          const step = SHRINK_STEPS[shrinkIndex]
          if (step !== undefined) {
            if (await stopped(deps)) return finishTerminal({ ...state, status: 'stopped' })
            const sentChars = messageChars(sent)
            rejectedChars ??= sentChars
            const targetChars = Math.min(Math.floor(rejectedChars * step), sentChars - 1)
            const shrunk = targetChars > 0 ? shrinkMessages(sent, targetChars, keepRecent) : sent
            if (messageChars(shrunk) < sentChars) {
              sent = shrunk
              continue
            }
          }
        }
        const message = error instanceof Error ? error.message : 'The model did not answer.'
        const kind: FailKind = error instanceof ModelError && error.kind === 'rate' ? 'rate' : 'error'
        return finishTerminal({ ...state, status: 'failed', failed: { kind, message } })
      }
    }

    const replyAt = now()
    const nextStep = state.step + 1
    const nextUsage = addUsage(state.usage, reply.usage)
    const nextCost = state.costMicros + usageMicros(reply.usage, deps.price ?? null)
    const nextUnknown = state.costUnknown || reply.usage.measured === false || !deps.price
    const assistantMsg: Message = { role: 'assistant', text: reply.text, ...(reply.calls.length ? { calls: reply.calls } : {}) }
    const nextWarm = { at: replyAt, model: modelKey(deps.target) }

    if (!reply.calls.length) {
      state = {
        ...state,
        status: 'done',
        step: nextStep,
        usage: nextUsage,
        costMicros: nextCost,
        ...(nextUnknown ? { costUnknown: true as const } : {}),
        cacheWarm: nextWarm,
        messages: [...sent, assistantMsg],
        answer: reply.text,
      }
      return finishTerminal(state)
    }

    // Persist pending calls before executing any tool, so a restart knows every call's deterministic once key.
    state = {
      ...state,
      step: nextStep,
      usage: nextUsage,
      costMicros: nextCost,
      ...(nextUnknown ? { costUnknown: true as const } : {}),
      cacheWarm: nextWarm,
      messages: [...sent, assistantMsg],
      pending: { calls: toPending(state.id, nextStep, reply.calls), done: [] },
    }
    await save(state, deps.onSave)

    // While tools run and the prompt cache is still warm, prepare a summary of older turns beside the running chat.
    maybeStartSummaryAhead(state, summaryKey, sent, deps, replyAt)
  }

  // Execute any remaining tool calls in state.pending, saving after each one.
  const pending = state.pending!
  const done = [...pending.done]
  let failures = { ...state.failures }
  let waitInfo: { why: string; deed?: string } | undefined = done.find((one) => one.wait)?.wait
  let stuckMessage: string | undefined
  let halted = false

  for (const call of pending.calls) {
    if (done.some((one) => one.id === call.id)) continue
    if (waitInfo) {
      done.push({ id: call.id, name: call.name, once: call.once, text: 'Not run yet: waiting for a person to answer the previous request.' })
      continue
    }
    if (await stopped(deps)) {
      halted = true
      break
    }

    const toolDef = deps.tools.find((one) => one.name === call.name)
    const fitted = fitInput(call.input, toolDef?.inputSchema)

    let result: ToolRunResult
    try {
      result = await deps.runTool({ callId: call.id, name: call.name, input: fitted, once: call.once })
    } catch (error) {
      result = { text: error instanceof Error ? error.message : 'The tool failed.', isError: true }
    }

    const trimmed = trimToolText(result.text, maxToolChars)
    const sig = `${call.name}:${stableJson(fitted)}`
    if (result.isError) {
      const count = (failures[sig] ?? 0) + 1
      failures = { ...failures, [sig]: count }
      if (count >= repeatFailures) {
        stuckMessage = `Stopped after ${call.name} failed ${count} times with the same input.`
      }
    } else if (failures[sig]) {
      failures = { ...failures, [sig]: 0 }
    }

    done.push({ id: call.id, name: call.name, once: call.once, text: trimmed, ...(result.isError ? { isError: true } : {}), ...(result.wait ? { wait: result.wait } : {}) })
    if (result.wait) waitInfo = result.wait
    state = { ...state, failures, pending: { calls: pending.calls, done: [...done] } }
    await save(state, deps.onSave)

    if (stuckMessage) {
      for (const rest of pending.calls) {
        if (!done.some((one) => one.id === rest.id)) {
          done.push({ id: rest.id, name: rest.name, once: rest.once, text: 'Stopped after repeated failures.', isError: true })
        }
      }
      break
    }
  }

  if (halted) {
    return finishTerminal({ ...state, status: 'stopped', pending: { calls: pending.calls, done } })
  }

  const toolMessages: Message[] = done.map((one) => ({
    role: 'tool',
    callId: one.id,
    name: one.name,
    text: one.text,
    ...(one.isError ? { isError: true } : {}),
  }))
  const { pending: _cleared, ...withoutPending } = state
  const nextMessages = [...state.messages, ...toolMessages]
  let endState: LoopState = { ...withoutPending, messages: nextMessages }

  if (stuckMessage) {
    return finishTerminal({ ...endState, status: 'failed', failed: { kind: 'stuck', message: stuckMessage } })
  }
  if (waitInfo) {
    return finishTerminal({ ...endState, status: 'waiting', waiting: waitInfo })
  }
  endState = await settleInflightSummary(endState, summaryKey, { awaitMatching: false })
  if (endState.budgetMicros !== undefined && endState.costMicros >= endState.budgetMicros) {
    return finishTerminal({ ...endState, status: 'budget' })
  }
  const saved = await save({ ...endState, status: 'running' }, deps.onSave)
  maybeStartSummaryAhead(saved, summaryKey, saved.messages, deps, now())
  return saved
}

/** Runs stepLoop until the task is done, waiting, stopped, out of money, out of steps, or failed. */
export async function runLoop(initial: LoopState, deps: StepDeps): Promise<LoopState> {
  let state = initial
  while (state.status === 'running') {
    state = await stepLoop(state, deps)
  }
  return state
}
