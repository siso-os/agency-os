// origin: siso build. Agents that work here by themselves: each takes its waiting jobs one at a time, within its hours and purse,
// calling the exact same MCP door as an agent from outside. State is kept as one JSON value so a pause or restart picks up where it stood.
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { minorDigits, parseDecimal, roundHalfUpDiv, safeInt } from '@siso-blocks/bos'
import { callModel, fetchOpenRouterPrice, microsToMinor, priceOf, providerById, resumeLoop, runLoop, startLoop, stepLoop, usageMicros, type LoopState, type Message as LoopMessage, type ModelPrice, type ModelTarget, type Protocol, type ToolDef } from '@siso-blocks/loop'
import { finishInBites, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { hrefOf, itemName, type On } from '../base/links.ts'
import { newId, type Held, type Kinds, type House, type Job, type Kind, type Person, type Rate } from '../base/model.ts'
import { FENCE, marked } from '../base/theirs.ts'
import { isHeld } from '../agents/hold.ts'
import { monthAt, purseOf, shortSays, tellSpent, toKeep, type MoneyAsk } from '../agents/purse.ts'
import type { AiUse } from '../agents/worth.ts'
import { dayIn, fromWall, wallOf, zoneOf } from '../calendar/clock.ts'
import { isBlown } from '../hands/fuse.ts'
import { LIST } from '../hands/mcp.ts'
import { openSpans } from '../inbox/opening.ts'
import { later } from '../base/cut.ts'
import { OPEN_END, type Door } from '../masks/door.ts'
import { rateOn, ratesOf } from '../pay/abroad.ts'
import { inBites } from './big-query.ts'
import type { BigTables } from './big-tables.ts'
import { keepsSmall, SMALL_KINDS, smallInBites, smallTurn } from './small-kept.ts'
import { asSeen, sees } from './sight.ts'
import { partsFor } from '../ask/sight.ts'
import { veiled } from './veil.ts'
import { isOut } from './reach.ts'
import { isZeroEgress, type EnvReader } from './egress.ts'
import { LOCAL_TARIFF, isAllowedManagedLocalUrl, isManagedLocalTarget, localModelFetch, localModelMark, resolveManagedLocalModel, type LocalModelConfig } from './local-model.ts'
import { afterSpend, answer as checkAnswer, beforeSpend, budgetReport, findSecrets, incoming, observed, Refused, retryAt, setBudget, spread, type ServiceKey } from './foundation.ts'
import { safely } from './say.ts'
import type { Keep } from './sql.ts'
import type { Values, Vault } from './vault.ts'

/** Prepare a paged seat outside the write queue. The caller must check the log position again when
 * installing the seat and subscribing it to changes. A paper or feed can leave out page history. */
export function openSeatBites(box: Box, big: BigTables, who: string, shut: boolean, settled: () => boolean, past = true) {
  return smallTurn(big, () => inBites(settled, function* (): Bites<{ held: Held; at: number } | undefined> {
    for (;;) {
      const me = box.one('person', who)
      if (!me || me.left) return
      const look = { box, here: box, me, as: undefined }
      const cached = keepsSmall(look) ? (yield* smallInBites(big, look)).smallHeld as Held : undefined
      const at = big.logN(), held: Held = {}
      for (const of of past ? [...SMALL_KINDS, 'past' as const] : SMALL_KINDS) {
        const ready = cached && of !== 'past' ? cached[of] ?? [] : undefined
        if (ready && !shut) { Object.assign(held, { [of]: ready }); continue }
        const items: Kinds[Kind][] = []
        for (const [n, one] of (ready ?? box.all(of)).entries()) {
          if (n % 64 === 0) yield
          if (!ready && !sees(box, who, of, one)) continue
          const seen = ready ? one : asSeen(box, who, of, one)
          const shown = shut ? veiled(of, seen, seen) : seen
          if (shown) items.push(shown)
        }
        Object.assign(held, { [of]: items })
      }
      if (big.logN() === at && box.one('person', who) === me) return { held, at }
    }
  }))
}

export const AI_SERVICE_MAP: Record<string, { provider: string; protocol: Protocol }> = {
  'ai-anthropic': { provider: 'anthropic', protocol: 'anthropic' },
  'ai-openai': { provider: 'openai', protocol: 'openai' },
  'ai-openrouter': { provider: 'openrouter', protocol: 'openai' },
  'ai-google': { provider: 'google', protocol: 'openai' },
  'ai-custom': { provider: 'custom', protocol: 'openai' },
  anthropic: { provider: 'anthropic', protocol: 'anthropic' },
  openai: { provider: 'openai', protocol: 'openai' },
  openrouter: { provider: 'openrouter', protocol: 'openai' },
  google: { provider: 'google', protocol: 'openai' },
  custom: { provider: 'custom', protocol: 'openai' },
}

export const AI_SERVICES = ['ai-anthropic', 'ai-openai', 'ai-openrouter', 'ai-google', 'ai-custom'] as const
export const AI_SPEND_SCOPE = 'ai:house'
const MOST_POINTS = 8
const DEFAULT_TURN_LIMIT_MS = 4 * 60_000
const MAX_USES_KEPT = 240

/** Refuses private, loopback, link-local, or malformed addresses for a custom model service (`server/reach.ts`). */
export async function guardModelAddress(address: string, resolveHost: (host: string) => Promise<string[]> = async (host) => (await lookup(host, { all: true })).map((one) => one.address)): Promise<true | 'address' | 'inside'> {
  let url: URL
  try { url = new URL(address.trim()) } catch { return 'address' }
  if (url.protocol !== 'https:') return 'address'
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!host) return 'address'
  if (host === 'localhost' || host.endsWith('.localhost')) return 'inside'
  if (isIP(host)) return isOut(host) ? true : 'inside'
  try {
    const ips = await resolveHost(host)
    if (!ips.length) return 'address'
    return ips.every(isOut) ? true : 'inside'
  } catch {
    return 'address'
  }
}

const fromProcess: EnvReader = (name) => process.env[name]

/**
 * The model address guard of this install. The pinned managed local endpoint (`local-model.ts`) is let in; under ZERO_EGRESS=1 every
 * other address is refused before any name is looked up; otherwise `guardModelAddress` decides exactly as it always has.
 */
export async function guardInstallModelAddress(
  address: string,
  read: EnvReader = fromProcess,
  guard: (address: string) => Promise<true | 'address' | 'inside'> = guardModelAddress,
): Promise<true | 'address' | 'inside' | 'egress'> {
  if (isAllowedManagedLocalUrl(address, resolveManagedLocalModel(read))) return true
  if (isZeroEgress(read)) return 'egress'
  return guard(address)
}

/** Builds a ModelTarget from vault values for one connected model service. */
export function targetFromVault(service: string, values: Values | null, model: string): ModelTarget | null {
  if (!values || !model.trim()) return null
  const key = values.key?.trim()
  if (!key) return null
  const mapped = AI_SERVICE_MAP[service]
  if (!mapped) return null
  const spec = providerById(mapped.provider)
  const baseUrl = mapped.provider === 'custom' ? (values.address?.trim() ?? '') : (spec?.baseUrl ?? '')
  if (!baseUrl) return null
  const protocol: Protocol = mapped.provider === 'custom' && values.protocol === 'anthropic' ? 'anthropic' : mapped.protocol
  return { protocol, baseUrl, apiKey: key, model: model.trim(), provider: spec?.name ?? service }
}

/** True when `now` falls inside the agent's (or house's) configured working hours. No hours configured means always open. */
export function withinHours(house: House | undefined, agent: Person, now = Date.now()): boolean {
  const own = agent.work
  if (!own && !house?.hours) return true
  const spans = openSpans(house, now, now + 1, own)
  return spans.length > 0
}

/** Returns USD rate info for the house's currency, or null when the house is not in USD and no USD rate is written down. */
export function usdRateFor(box: Pick<Box, 'one' | 'all'>, now = Date.now()): { kind: 'usd' } | { kind: 'rate'; rate: Rate } | null {
  const house = box.one('house', 'house')
  const currency = house?.currency ?? 'USD'
  if (currency === 'USD') return { kind: 'usd' }
  const rate = rateOn(ratesOf(box), 'USD', dayIn(now, zoneOf(box as Box)))
  return rate ? { kind: 'rate', rate } : null
}

/** Converts exact USD micro-dollars into whole minor units of the house's currency. Returns null if non-USD with no USD rate. */
export function microsToHouseMinor(box: Pick<Box, 'one' | 'all'>, micros: number, now = Date.now()): number | null {
  const fx = usdRateFor(box, now)
  if (!fx) return null
  if (micros <= 0) return 0
  if (fx.kind === 'usd') return microsToMinor(micros, 2, 1)
  const currency = box.one('house', 'house')?.currency ?? 'USD'
  const { value, scale } = parseDecimal(fx.rate.rate, { maxDecimals: MOST_POINTS })
  const digits = 10n ** BigInt(minorDigits(currency))
  const raw = fx.rate.per === 'ours'
    ? roundHalfUpDiv(BigInt(Math.round(micros)) * scale * digits, 1_000_000n * value)
    : roundHalfUpDiv(BigInt(Math.round(micros)) * value * digits, 1_000_000n * scale)
  return safeInt(raw)
}

/** Floor version of microsToHouseMinor so remainder micro-dollars can be carried over across many small answers. */
function floorMicrosToHouseMinor(box: Pick<Box, 'one' | 'all'>, micros: number, now = Date.now()): number | null {
  const fx = usdRateFor(box, now)
  if (!fx) return null
  if (micros <= 0) return 0
  if (fx.kind === 'usd') return Math.floor(micros / 10_000)
  const currency = box.one('house', 'house')?.currency ?? 'USD'
  const { value, scale } = parseDecimal(fx.rate.rate, { maxDecimals: MOST_POINTS })
  const digits = 10n ** BigInt(minorDigits(currency))
  const m = BigInt(Math.floor(micros))
  const raw = fx.rate.per === 'ours'
    ? (m * scale * digits) / (1_000_000n * value)
    : (m * value * digits) / (1_000_000n * scale)
  return safeInt(raw)
}

/** Converts whole minor units of the house's currency into exact USD micro-dollars. Returns null if non-USD with no USD rate. */
export function houseMinorToMicros(box: Pick<Box, 'one' | 'all'>, minor: number, now = Date.now()): number | null {
  const fx = usdRateFor(box, now)
  if (!fx) return null
  if (minor <= 0) return 0
  if (fx.kind === 'usd') return Math.round(minor * 10_000)
  const currency = box.one('house', 'house')?.currency ?? 'USD'
  const { value, scale } = parseDecimal(fx.rate.rate, { maxDecimals: MOST_POINTS })
  const digits = 10n ** BigInt(minorDigits(currency))
  const raw = fx.rate.per === 'ours'
    ? roundHalfUpDiv(BigInt(Math.round(minor)) * 1_000_000n * value, digits * scale)
    : roundHalfUpDiv(BigInt(Math.round(minor)) * 1_000_000n * scale, digits * value)
  return safeInt(raw)
}

/** Remaining spending room for a job in USD micro-dollars, undefined when uncapped, or null when USD rate is missing. A free model needs no rate: a spent limit still stops it, any room left is never reached. */
function budgetMicrosFor(box: Pick<Box, 'one' | 'all'>, job: Job, now: number, free = false): number | undefined | null {
  const house = box.one('house', 'house')
  const limits: number[] = []
  if (job.pass) {
    limits.push(Math.max(0, job.pass.from + job.pass.cents - job.cost))
  } else if (job.most !== undefined) {
    limits.push(Math.max(0, job.most - job.cost))
  }
  const month = monthAt(box, now)
  const housePurse = purseOf(box, null, month, job.id)
  if (housePurse && !job.pass) limits.push(housePurse.left)
  if (house?.ai?.holds && !job.pass) {
    const agentPurse = purseOf(box, job.agent, month, job.id)
    if (agentPurse) limits.push(agentPurse.left)
  }
  if (!limits.length) return undefined
  const leftMinor = Math.min(...limits)
  if (leftMinor <= 0) return 0
  if (free) return undefined
  return houseMinorToMicros(box, leftMinor, now)
}

interface AtWorkRecord {
  jobId: string
  agentId: string
  turn?: string
  loop: LoopState
  seenLines: number
  reportedMinor: number
  waitingDeed?: string
  /** Set while the job runs on the install's own local model, at no cost (`local-model.ts`). */
  local?: { origin: string; model: string; sha256?: string }
  at: number
}

const KEY_PREFIX = 'atwork/job/'
const keyFor = (jobId: string) => `${KEY_PREFIX}${jobId}`
const DEFAULT_MAX_STEPS = 24
const ONCE_TOOLS = new Set(LIST.filter((one) => {
  const props = (one.inputSchema as { properties?: Record<string, unknown> }).properties
  return !!props && 'once' in props
}).map((one) => one.name))

export interface RpcReply {
  result?: { structuredContent?: { deedId?: string; jobId?: string }; content?: { type: string; text: string }[]; isError?: boolean; instructions?: string; tools?: ToolDef[] }
  error?: { code: number; message: string }
}

export interface AtWorkDeps {
  box: Box
  keep: Pick<Keep, 'secrets'> & Partial<Pick<Keep, 'beside'>>
  vault: Pick<Vault, 'get'>
  models: Pick<Door, 'agentHide' | 'agentShow'>
  /** Executes one JSON-RPC MCP call through the exact same door as an outside agent (`models.agent` + `hands`). */
  rpc: (agentId: string, method: string, params?: Record<string, unknown>) => Promise<RpcReply>
  /** Executes one read-only MCP call with the exact rights and seat of the person asking. */
  readRpc?: (who: string, hushed: boolean, method: string, params?: Record<string, unknown>) => Promise<RpcReply>
  /** Returns the seat box of the person asking so cited records are verified against what they may see. */
  seatOf?: (who: string, hushed: boolean) => Promise<Box>
  /** Serialized server turn for writing agent chat replies, usage records, and job asks cleanly. */
  inTurn?: <T>(run: () => Promise<T>) => Promise<T>
  /** Address guard re-checked before every custom model call. Defaults to `guardModelAddress`. */
  guardAddress?: (address: string) => Promise<true | 'address' | 'inside'>
  /** Reads ZERO_EGRESS, LOCAL_ONLY and LOCAL_MODEL_* for every model call. Defaults to the process environment. */
  env?: EnvReader
  fetch?: typeof fetch
  now?: () => number
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  maxSteps?: number
  /** Maximum wall-clock time for one background agent turn before pausing cleanly for the next look. */
  turnLimitMs?: number
  /** Test hook called right after each persisted state save. */
  onSaved?: (record: AtWorkRecord) => void | Promise<void>
}

export interface CitedRecord { of: string; id: string; title: string; href: string }
export interface AskResult { answer: string; sources: CitedRecord[] }
/** While an answer is made: what is looked at, and the whole of what is written so far. */
export type AskNews = { say: string } | { step: { id: string; what: string; state: 'running' | 'done' | 'failed' } }

const REF_RE = /\b(row|page|doc|table|bill|order|person|room|thread|job|deed)\/([\w-]+(?:\.[\w-]+)*)/g
const READ_LIMIT = 8, MOST_LOOKED = 3

/** Picks a connected model target together with its service id and optional agent. */
export async function pickModelTarget(box: Pick<Box, 'all'>, vault: Pick<Vault, 'get'>, agentId?: string): Promise<{ service: string; target: ModelTarget; agent?: Person } | null> {
  if (agentId) {
    const agent = box.all('person').find((one) => one.id === agentId && one.agent && !one.off && !one.left)
    if (!agent?.mind?.on) return null
    const target = targetFromVault(agent.mind.service, await vault.get(agent.mind.service), agent.mind.model)
    return target ? { service: agent.mind.service, target, agent } : null
  }
  for (const agent of box.all('person')) {
    if (!agent.agent || agent.off || agent.left || !agent.mind?.on) continue
    const target = targetFromVault(agent.mind.service, await vault.get(agent.mind.service), agent.mind.model)
    if (target) return { service: agent.mind.service, target, agent }
  }
  for (const service of AI_SERVICES) {
    const values = await vault.get(service)
    if (!values?.key?.trim()) continue
    const spec = providerById(AI_SERVICE_MAP[service]!.provider)
    const model = values.model?.trim() || spec?.models[0]?.id || ''
    const target = targetFromVault(service, values, model)
    if (target) return { service, target }
  }
  return null
}

/** Picks a connected model target: the named agent's choice, else any active agent's choice, else the first connected model service. */
export async function defaultModelTarget(box: Pick<Box, 'all'>, vault: Pick<Vault, 'get'>, agentId?: string): Promise<ModelTarget | null> {
  return (await pickModelTarget(box, vault, agentId))?.target ?? null
}

/** The places an answer names, out of the words people read: they stand below it with their names. One that is the subject of a sentence is called by its name. */
/** What of an answer that is still being written can be shown already: whole words only, and nothing of a stand-in or an address that is cut in half. */
export function sofar(text: string): string {
  let out = text.slice(0, OPEN_END.exec(text)?.index ?? text.length)
  for (const [open, close] of [['(', ')'], ['[', ']']] as const) { const at = out.lastIndexOf(open); if (at >= 0 && !out.includes(close, at) && out.length - at < 160) out = out.slice(0, at) }
  if ((out.match(/`/g)?.length ?? 0) % 2) out = out.slice(0, out.lastIndexOf('`'))
  return out.replace(/\S*$/, '').trimEnd()
}
export function withoutRefs(answer: string, titleOf: (ref: string) => string | undefined): string {
  const tidy = (inner: string) => inner.replace(REF_RE, '').replace(/`\s*`/g, '').replace(/([,;:·])(?:\s*[,;:·])+/g, '$1').replace(/^[\s,;:·]+|[\s,;:·]+$/g, '').replace(/ {2,}/g, ' ')
  return answer
    .replace(new RegExp(`\\[([^\\]]+)\\]\\(${REF_RE.source}\\)`, 'g'), '$1')
    .replace(/ ?[([]([^()[\]]*)[)\]]/g, (whole, inner: string) => { if (inner.search(REF_RE) < 0) return whole; const rest = tidy(inner); return rest ? ` (${rest})` : '' })
    .replace(new RegExp(`\`?${REF_RE.source}\`?`, 'g'), (whole) => titleOf(whole.replaceAll('`', '')) ?? '')
    .replace(/ +([,.;:!?])/g, '$1').replace(/ {2,}/g, ' ').trim()
}

function resolveCited(seatBox: Box, refs: Iterable<string>): CitedRecord[] {
  const out: CitedRecord[] = [], seen = new Set<string>()
  for (const raw of refs) {
    const cut = raw.indexOf('/')
    if (cut < 1) continue
    const kindRaw = raw.slice(0, cut), id = raw.slice(cut + 1)
    const of = (kindRaw === 'page' ? 'doc' : kindRaw) as Kind
    const key = `${of}/${id}`
    if (seen.has(key)) continue
    const item = seatBox.one(of, id) as { name?: string; title?: string; number?: string; who?: string | { name?: string }; told?: string; bin?: number } | undefined
    if (!item || item.bin) continue
    seen.add(key)
    const title = itemName(seatBox)(of, id) || item.title || item.name || item.number || (typeof item.who === 'string' ? item.who : item.who?.name) || item.told?.slice(0, 60) || key
    const href = of === 'table' ? `#/tables/${id}` : hrefOf(seatBox, { of, id } as On)
    out.push({ of, id, title, href })
    if (out.length >= 12) break
  }
  return out
}

function formatLines(job: Job, from: number, box: Pick<Box, 'one'>): string {
  return job.lines.slice(from).map((one) => {
    const who = box.one('person', one.by)?.name ?? one.by
    const text = marked(one.words, job.outside)
    return `${who}: ${text}`
  }).join('\n\n')
}

function parseTurn(text: string): string | undefined {
  return /\bwith turn ([a-z0-9_-]+)/i.exec(text)?.[1]
}

function noRateText(currency: string, lang: House['lang'], owner: boolean): { words: string; detail: string; to: string; toLabel: string } {
  if (lang === 'vi') {
    return {
      words: `Mô hình tính phí bằng USD nhưng doanh nghiệp (${currency}) chưa có tỷ giá USD.`,
      detail: owner ? 'Chưa ai ghi USD đáng giá bao nhiêu. Hãy ghi tỷ giá USD trong Cài đặt trước khi tiếp tục.' : 'Chủ cần ghi tỷ giá USD trong Cài đặt trước khi mô hình có thể trả lời.',
      to: '#/settings/house',
      toLabel: 'Mở Cài đặt',
    }
  }
  return {
    words: `Models are billed in USD and this business (${currency}) has no USD exchange rate yet.`,
    detail: owner ? 'Nobody wrote down what USD is worth yet. Add a USD rate in Settings before continuing.' : 'An owner needs to add a USD exchange rate in Settings before models can run.',
    to: '#/settings/house',
    toLabel: 'Open Settings',
  }
}

function noPriceText(model: string, agentId: string | undefined, lang: House['lang'], owner: boolean): { words: string; detail: string; to?: string; toLabel?: string } {
  if (lang === 'vi') {
    return {
      words: `Chưa có bảng giá cho mô hình ${model}, mà đang có giới hạn chi tiêu.`,
      detail: owner ? 'Hãy nhập giá mỗi 1 triệu token (hoặc 0 nếu miễn phí) trên trang trợ lý rồi thử lại.' : 'Chủ cần nhập giá mô hình trên trang trợ lý trước khi chạy.',
      ...(agentId ? { to: `#/agents/${agentId}`, toLabel: 'Mở trang trợ lý' } : {}),
    }
  }
  return {
    words: `No price is listed for ${model} yet, and a spending limit applies.`,
    detail: owner ? 'Enter its price per 1M tokens (or 0 for free) on the agent page before continuing.' : 'An owner needs to set this model’s price on the agent page before it can run.',
    ...(agentId ? { to: `#/agents/${agentId}`, toLabel: 'Set price on agent page' } : {}),
  }
}

function noMoneyText(lang: House['lang']): string {
  return lang === 'vi'
    ? 'Mức chi cho AI trong tháng này đã hết, nên không gọi mô hình nữa.'
    : 'This month’s AI spending limit has been reached, so no model was called.'
}

function noMoneyUsdText(lang: House['lang']): string {
  return lang === 'vi'
    ? 'Hạn mức chi cho trợ lý AI trong tháng này đã hết, nên không gọi mô hình nữa.'
    : 'This month’s assistant USD spending limit has been reached, so no model was called.'
}

function dailyPersonLimitText(limit: number, lang: House['lang']): string {
  return lang === 'vi'
    ? `Hôm nay bạn đã hỏi đủ ${limit} câu. Ngày mai thử lại nhé.`
    : `You have reached today’s limit of ${limit} assistant questions. Try again tomorrow.`
}

type AskFailureKind = 'billing' | 'day-rate' | 'minute-rate' | 'auth' | 'other'

function classifyAskError(kind: string | undefined, message: string): AskFailureKind {
  const low = message.toLowerCase().replace(/https?:\/\/\S+/g, '')
  if (/requests?\s+per\s+day|tokens?\s+per\s+day|\brpd\b|\btpd\b|per\s+day|daily\s+limit|hết\s+lượt\s+ngày/.test(low)) return 'day-rate'
  if (kind === 'rate' || /\b429\b|\b413\b|asked us to slow down|request too large|rate[_\s-]*limit|too\s+many\s+requests|requests?\s+per\s+minute|tokens?\s+per\s+minute|\brpm\b|\btpm\b|overloaded|busy|\b503\b/.test(low)) return 'minute-rate'
  if (/credit\s*balance|insufficient[_\s-]*quota|billing|payment\s*required|\b402\b/.test(low)) return 'billing'
  if (kind === 'auth' || /\b401\b|\b403\b|invalid[_\s-]*api[_\s-]*key|unauthorized|forbidden|authentication/.test(low)) return 'auth'
  return 'other'
}

function plainAskFailureText(kind: AskFailureKind, lang: House['lang']): string {
  if (lang === 'vi') {
    if (kind === 'billing') return 'Tài khoản AI đã hết hạn mức thanh toán nên chưa trả lời được.'
    if (kind === 'day-rate') return 'Trợ lý AI đã hết lượt hỏi trong hôm nay cho toàn cửa hàng. Vui lòng thử lại vào ngày mai.'
    if (kind === 'minute-rate') return 'Trợ lý AI đang bận, vui lòng thử lại sau một phút.'
    if (kind === 'auth') return 'Trợ lý AI chưa được kết nối hoặc khoá kết nối chưa đúng.'
    return 'Trợ lý AI tạm thời không trả lời được. Vui lòng thử lại sau.'
  }
  if (kind === 'billing') return 'The AI provider account has no credit left.'
  if (kind === 'day-rate') return 'Today’s shop-wide AI question limit has been reached. Try again tomorrow.'
  if (kind === 'minute-rate') return 'The AI assistant is busy right now. Please try again in a minute.'
  if (kind === 'auth') return 'The AI assistant is not connected or its key is invalid.'
  return 'The AI assistant could not answer right now. Please try again later.'
}

function spentUsdMicros(house: House | undefined, month: string): number {
  const seen = new Set<string>()
  let total = 0
  for (const use of house?.ai?.uses ?? []) {
    if (seen.has(use.id)) continue
    seen.add(use.id)
    if (use.month !== month) continue
    total += use.usdTotalMicros ?? 0
  }
  return total
}

function usdBudgetLeftMicros(house: House | undefined, month: string): number | undefined {
  const mostUsd = house?.ai?.mostUsd
  if (mostUsd === undefined) return undefined
  return Math.max(0, Math.round(mostUsd * 10_000) - spentUsdMicros(house, month))
}

const TOTALS_RE = /\b(doanh thu|doanh so|ban duoc|ban chay|ban nhieu|ban it|hom qua|thang nay|thang truoc|tuan nay|tuan truoc|so voi|cong no|no nhieu|ai no|con no|phai thu|phai tra|nhap them|dat them|dat lai|nhap lai|can nhap|sap het|best\s*sell|top\s*sell|revenue|sales|debt|owe|reorder|compare|doi thu|noi khac|ben khac|cho khac|competitors?|rivals?)\b/
const STOCK_ONLY_RE = /\b(ton kho|con hang|het hang|het|so luong|gia ban|gia|bao nhieu cai|sku|ma hang|san pham|hang)\b/
const NEED_FULL_RE = /\b(khach|don hang|hoa don|cong no|no|phai thu|phai tra|doanh thu|ban duoc|hom nay|thang nay|tuan nay|bao cao|nhan vien|tai lieu|tin nhan|viec|duyet|deed|bill|order|invoice|customer|staff|task|doc|room|thread|sales|revenue|debt)\b/
function selectAskTools(tools: ToolDef[], question: string): ToolDef[] {
  const folded = fold(question)
  if (TOTALS_RE.test(folded)) {
    const slim = tools.filter((one) => one.name === 'totals' || one.name === 'sku' || one.name === 'find')
    if (slim.length) return slim
  }
  if (STOCK_ONLY_RE.test(folded) && !NEED_FULL_RE.test(folded)) {
    const slim = tools.filter((one) => one.name === 'sku' || one.name === 'rows' || one.name === 'find')
    if (slim.length) return slim
  }
  const needWhose = /\b(duyet|ai duyet|ai quyet|xin phep|approve|owner|permission)\b/.test(folded)
  const needFree = /\b(lich|ranh|ban|gio|ngay nghi|ca lam|calendar|free|busy|slot|leave)\b/.test(folded)
  return tools.filter((one) => {
    if (one.name === 'whose_yes') return needWhose
    if (one.name === 'free') return needFree
    return one.name === 'look' || one.name === 'find' || one.name === 'open' || one.name === 'rows' || one.name === 'sku' || one.name === 'totals'
  })
}

const ASK_DAILY_KEY = 'atwork/ask-daily'
const BLOCK_MS: Record<'billing' | 'auth' | 'day-rate', number> = {
  billing: 5 * 60_000,
  auth: 10 * 60_000,
  'day-rate': 15 * 60_000,
}

function noAnswerText(lang: House['lang']): string {
  return lang === 'vi'
    ? 'Đã xem nhiều chỗ mà chưa tìm ra câu trả lời. Hãy hỏi hẹp hơn, hoặc nêu tên mục cần xem.'
    : 'I looked in several places and did not find the answer. Ask it more narrowly, or name what to look at.'
}

function badAddressText(lang: House['lang']): string {
  return lang === 'vi'
    ? 'Địa chỉ dịch vụ mô hình trỏ về mạng nội bộ hoặc không hợp lệ nên đã bị chặn.'
    : 'The custom model service address points to a private network or is invalid and was blocked.'
}

function noEgressText(lang: House['lang']): string {
  return lang === 'vi'
    ? 'Bản cài đặt này giữ dữ liệu tại chỗ (ZERO_EGRESS=1), nên không gọi dịch vụ mô hình nào bên ngoài.'
    : 'This install keeps its data at home (ZERO_EGRESS=1), so no model service outside it was called.'
}

/** What a job asks when its model may not be called, by why. */
function refusedAsk(why: 'address' | 'egress', lang: House['lang']): NonNullable<Job['ask']> {
  return { words: why === 'egress' ? noEgressText(lang) : badAddressText(lang), to: '#/settings/apps', toLabel: lang === 'vi' ? 'Mở Cài đặt' : 'Open Settings' }
}

export function openAtWork({
  box,
  keep,
  vault,
  models,
  rpc,
  readRpc,
  seatOf,
  inTurn,
  guardAddress = guardModelAddress,
  env = fromProcess,
  fetch: way,
  now = Date.now,
  sleep,
  maxSteps = DEFAULT_MAX_STEPS,
  turnLimitMs = DEFAULT_TURN_LIMIT_MS,
  onSaved,
}: AtWorkDeps) {
  const activeAgents = new Set<string>()
  const running = new Set<Promise<void>>()
  const shutdown = new AbortController()
  let blockedState: { sig: string; kind: 'billing' | 'auth' | 'day-rate'; until: number } | null = null

  const targetSig = (service: string, target: ModelTarget) => `${service}|${target.baseUrl}|${target.model}`
  const currentBlock = (service: string, target: ModelTarget, at: number): 'billing' | 'auth' | 'day-rate' | null => {
    if (!blockedState) return null
    if (blockedState.sig !== targetSig(service, target) || at >= blockedState.until) { blockedState = null; return null }
    return blockedState.kind
  }
  const setBlock = (service: string, target: ModelTarget, kind: 'billing' | 'auth' | 'day-rate', at: number) => {
    blockedState = { sig: targetSig(service, target), kind, until: at + BLOCK_MS[kind] }
  }

  async function loadAskDaily(at: number): Promise<Record<string, Record<string, number>>> {
    const raw = await keep.secrets.get(ASK_DAILY_KEY)
    const today = dayIn(at, zoneOf(box)), yesterday = dayIn(at - 86_400_000, zoneOf(box))
    if (!raw) return {}
    try {
      const parsed = JSON.parse(raw) as Record<string, Record<string, number>>
      return Object.fromEntries(Object.entries(parsed).filter(([day]) => day === today || day === yesterday))
    } catch { return {} }
  }

  async function bumpAskDaily(who: string, at: number): Promise<void> {
    const today = dayIn(at, zoneOf(box)), daily = await loadAskDaily(at)
    const mine = (daily[today] ??= {})
    mine[who] = (mine[who] ?? 0) + 1
    await keep.secrets.put(ASK_DAILY_KEY, JSON.stringify(daily))
  }

  const serialize = async <T>(run: () => Promise<T>): Promise<T> => (inTurn ? inTurn(run) : run())

  async function load(jobId: string): Promise<AtWorkRecord | null> {
    const raw = await keep.secrets.get(keyFor(jobId))
    if (!raw) return null
    try { return JSON.parse(raw) as AtWorkRecord } catch { return null }
  }

  async function save(record: AtWorkRecord): Promise<void> {
    const next = { ...record, at: now() }
    await keep.secrets.put(keyFor(record.jobId), JSON.stringify(next))
    await onSaved?.(next)
  }

  async function clear(jobId: string): Promise<void> {
    await keep.secrets.take(keyFor(jobId))
  }

  /** The only way out for a job's tool calls. What a model wrote is checked first (`checkAnswer`): a key or a secret in it stops the call here;
   *  who has to say yes to it first is the door's to say (`hands/deeds.ts`): to customers and suppliers always a person, unless an owner let this agent go ahead. */
  const callTool = async (agentId: string, name: string, args: Record<string, unknown>, work?: { job: string; lease?: string; run?: string; step?: string }): Promise<{ text: string; isError: boolean; deedId?: string; jobId?: string }> => {
    await checkAnswer(keep, JSON.stringify({ name, arguments: args }))
    const reply = await rpc(agentId, 'tools/call', { name, arguments: args, work })
    if (reply.error) return { text: reply.error.message, isError: true }
    const text = reply.result?.content?.map((one) => one.text).join('\n') ?? ''
    return { ...reply.result?.structuredContent, text, isError: Boolean(reply.result?.isError) }
  }

  async function resolvePrice(service: string, modelId: string, house: House | undefined, signal?: AbortSignal): Promise<ModelPrice | null> {
    if (house?.ai?.prices && modelId in house.ai.prices) return house.ai.prices[modelId]!
    const builtin = priceOf(modelId)
    if (builtin) return builtin
    if (service === 'ai-openrouter' || service === 'openrouter') {
      return fetchOpenRouterPrice(modelId, { fetch: way, signal })
    }
    return null
  }

  /** What this month still holds for answers outside jobs, in the house's own money. Undefined where nobody set a limit. */
  function purseLeft(agent: Person | undefined, at: number, butJobId?: string): number | undefined {
    const month = monthAt(box, at)
    const purses = [purseOf(box, null, month, butJobId), agent && box.one('house', 'house')?.ai?.holds ? purseOf(box, agent.id, month, butJobId) : null]
    const left = purses.flatMap((one) => (one ? [one.left] : []))
    return left.length ? Math.min(...left) : undefined
  }

  const houseCurrency = (house: House | undefined) => {
    const c = house?.currency?.trim().toUpperCase() ?? 'USD'
    return /^[A-Z]{3}$/.test(c) ? c : 'USD'
  }
  const monthWindow = (at: number) => {
    const zone = zoneOf(box), month = monthAt(box, at)
    const [y, m] = month.split('-').map(Number)
    const nextYear = m === 12 ? y! + 1 : y!
    const nextMonth = m === 12 ? 1 : m! + 1
    const nextStr = `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`
    return { month, startsAt: fromWall(wallOf(`${month}-01`), zone), endsAt: fromWall(wallOf(`${nextStr}-01`), zone) }
  }
  const syncHouseBudget = async (at: number) => {
    const house = box.one('house', 'house')
    const capMinor = house?.ai?.most
    if (capMinor === undefined || !Number.isSafeInteger(capMinor) || capMinor < 1) return null
    const { month, startsAt, endsAt } = monthWindow(at)
    const scope = `${AI_SPEND_SCOPE}:${month}`, currency = houseCurrency(house)
    await setBudget(keep, { scope, capMinor, currency, startsAt, endsAt, setBy: 'owner' }, at)
    return { scope, currency }
  }
  const isBreakerTripped = async (at: number, checkMonthly: boolean): Promise<boolean> => {
    const explicit = await budgetReport(keep, AI_SPEND_SCOPE, at)
    if (explicit?.level === 'HARD_STOP') return true
    if (!checkMonthly) return false
    const synced = await syncHouseBudget(at)
    if (!synced) return false
    const monthly = await budgetReport(keep, synced.scope, at)
    return monthly?.level === 'HARD_STOP'
  }
  const minorForCurrency = (deltaMicros: number, currency: string, at: number, houseMinor?: number): number => {
    if (deltaMicros <= 0) return 0
    if (currency === houseCurrency(box.one('house', 'house')) && houseMinor !== undefined) return Math.max(0, houseMinor)
    if (currency === 'USD') return microsToMinor(deltaMicros, 2, 1)
    return Math.max(0, microsToHouseMinor(box, deltaMicros, at) ?? 0)
  }
  const beginModelSpend = async (
    at: number,
    options: { agent?: Person; jobId?: string; local: boolean },
  ): Promise<{ settle: (deltaMicros: number, houseMinor?: number) => Promise<void> } | null> => {
    const house = box.one('house', 'house')
    const currency = houseCurrency(house)
    const explicit = await budgetReport(keep, AI_SPEND_SCOPE, at)
    const synced = options.local ? null : await syncHouseBudget(at)
    const left = purseLeft(options.agent, at, options.jobId)
    const targets: { id: string; scope: string; currency: string; wallet?: () => { availableMinor: number; currency: string } }[] = []
    if (explicit) {
      targets.push({ id: `spend-${newId()}`, scope: AI_SPEND_SCOPE, currency: explicit.currency })
    }
    if (synced) {
      targets.push({
        id: `spend-${newId()}`,
        scope: synced.scope,
        currency: synced.currency,
        ...(left === undefined ? {} : { wallet: () => ({ availableMinor: left, currency: synced.currency }) }),
      })
    } else if (!options.local && left !== undefined) {
      targets.push({
        id: `spend-${newId()}`,
        scope: `${AI_SPEND_SCOPE}:${monthAt(box, at)}`,
        currency,
        wallet: () => ({ availableMinor: left, currency }),
      })
    }
    if (!targets.length) return { settle: async () => {} }
    const reserved: typeof targets = []
    try {
      for (const target of targets) {
        await beforeSpend(keep, {
          id: target.id,
          scope: target.scope,
          kind: 'model',
          amountMinor: 1,
          currency: target.currency,
          ...(target.wallet ? { wallet: target.wallet } : {}),
        }, at)
        reserved.push(target)
      }
    } catch (error) {
      for (const item of reserved) await afterSpend(keep, item.id, 0, at).catch(() => {})
      if (error instanceof Refused) return null
      throw error
    }
    let settled = false
    return {
      settle: async (deltaMicros: number, houseMinor?: number) => {
        if (settled) return
        settled = true
        const settledAt = now()
        for (const item of reserved) {
          const actualMinor = options.local ? 0 : minorForCurrency(deltaMicros, item.currency, settledAt, houseMinor)
          await afterSpend(keep, item.id, actualMinor, settledAt).catch(() => {})
        }
      },
    }
  }

  type Preflight =
    | { ok: true; price: ModelPrice | null; local: LocalModelConfig | null }
    | { ok: false; why: 'address' | 'no-rate' | 'no-price' | 'no-money' | 'no-money-usd' | 'egress' }

  /** The install's own local model, where this target is it (`local-model.ts`). */
  const localOf = (target: ModelTarget): LocalModelConfig | null => {
    const config = resolveManagedLocalModel(env)
    return isManagedLocalTarget(target, config) ? config : null
  }

  /** Per-model retry key so a minute-limit pause on the primary model never blocks its fallback model (`120b -> 20b`). */
  const retryKeyOf = (target: ModelTarget): ServiceKey => target.model.trim() ? `model:${target.model.trim()}` : 'model'
  /** The fetch a model call goes out on: to the local model it can reach that one address only. */
  const admitted = (target: ModelTarget): ModelTarget => {
    const key = retryKeyOf(target)
    return { ...target, spread, admit: async attempt => !await retryAt(keep, key, attempt > 0, now()) }
  }
  const fetchFor = (local: LocalModelConfig | null, target: ModelTarget): typeof fetch => {
    const ask = local ? localModelFetch(local, way) : way ?? fetch
    const key = retryKeyOf(target)
    return (url, init) => observed(keep, key, () => ask(url, init), now)
  }

  async function preflight(
    service: string,
    target: ModelTarget,
    options: { job?: Job; agent?: Person; checkPurse?: boolean; usdDirect?: boolean; at: number; signal?: AbortSignal },
  ): Promise<Preflight> {
    const house = box.one('house', 'house')
    if (await isBreakerTripped(options.at, Boolean(options.checkPurse))) return { ok: false, why: 'no-money' }
    const local = localOf(target)
    if (local) {
      // The local tariff is nothing in any money: no USD rate and no price list is asked for. A spent purse still stops it.
      if (options.checkPurse) {
        const left = purseLeft(options.agent, options.at)
        if (left !== undefined && left <= 0) return { ok: false, why: 'no-money' }
      }
      return { ok: true, price: LOCAL_TARIFF, local }
    }
    // Nothing leaves a zero-egress install: refused before any address is looked up or any price is fetched.
    if (isZeroEgress(env)) return { ok: false, why: 'egress' }
    if (service === 'ai-custom' || service === 'custom') {
      const checked = await guardAddress(target.baseUrl)
      if (checked !== true) return { ok: false, why: 'address' }
    }
    const month = monthAt(box, options.at)
    const usdLeft = usdBudgetLeftMicros(house, month)
    if (options.checkPurse && usdLeft !== undefined && usdLeft <= 0) return { ok: false, why: 'no-money-usd' }
    const skipRate = house?.ai?.mostUsd !== undefined || Boolean(options.usdDirect && !house?.ai?.most && !options.agent?.budget && !options.job?.most)
    if (!skipRate && !usdRateFor(box, options.at)) return { ok: false, why: 'no-rate' }
    const price = await resolvePrice(service, target.model, house, options.signal)
    const hasLimit = options.job?.most !== undefined
      || house?.ai?.mostUsd !== undefined
      || purseOf(box, null, month) !== undefined
      || (!!house?.ai?.holds && options.agent?.budget !== undefined)
    if (options.checkPurse) {
      const left = purseLeft(options.agent, options.at)
      if (left !== undefined && left <= 0) return { ok: false, why: 'no-money' }
    }
    if (!price && hasLimit) return { ok: false, why: 'no-price' }
    return { ok: true, price, local: null }
  }

  async function recordUsage(kind: AiUse['kind'], agentId: string | undefined, deltaMicros: number, at: number, costUnknown = false): Promise<number> {
    let recordedMinor = 0
    await serialize(async () => {
      const house = box.one('house', 'house')
      if (!house) return
      const month = monthAt(box, at)
      const id = `${month}:${kind}${agentId ? `:${agentId}` : ''}`
      const existing = house.ai?.uses ?? []
      const prev = existing.find((one) => one.id === id)
      const addMicros = Math.max(0, Math.round(deltaMicros))
      const totalMicros = (prev?.micros ?? 0) + addMicros
      const fx = usdRateFor(box, at)
      const addedMinor = fx ? (floorMicrosToHouseMinor(box, totalMicros, at) ?? 0) : 0
      recordedMinor = addedMinor
      const consumedMicros = fx && addedMinor > 0 ? (houseMinorToMicros(box, addedMinor, at) ?? 0) : 0
      const nextMicros = Math.max(0, totalMicros - consumedMicros)
      const updated: AiUse = {
        id,
        month,
        kind,
        ...(agentId ? { agent: agentId } : {}),
        cents: (prev?.cents ?? 0) + addedMinor,
        micros: nextMicros,
        usdTotalMicros: (prev?.usdTotalMicros ?? 0) + addMicros,
        many: (prev?.many ?? 0) + 1,
        ...(costUnknown || prev?.costUnknown ? { costUnknown: true as const } : {}),
      }
      const nextUses = [updated, ...existing.filter((one) => one.id !== id)].slice(0, MAX_USES_KEPT)
      box.quietly(() => {
        box.patch('house', 'house', { ai: { ...house.ai, uses: nextUses } })
        tellSpent(box, at)
      })
      await box.settled()
    })
    return recordedMinor
  }

  /** Which spending limit stopped a job that has no room left, so it asks the right person cleanly. */
  function moneyAskFor(job: Job, at: number): MoneyAsk {
    const house = box.one('house', 'house'), month = monthAt(box, at)
    const purses = [house?.ai?.holds && purseOf(box, job.agent, month, job.id), purseOf(box, null, month, job.id)].filter((one): one is NonNullable<typeof one> => !!one)
    if (job.most !== undefined && job.cost >= job.most) return { of: 'job', needs: Math.max(1, job.most), left: 0 }
    const needs = Math.max(1, toKeep(box, job, purses))
    const short = purses.filter((one) => needs > one.left).sort((a, z) => a.left - z.left)[0]
    return short ? { of: short.of, needs, left: short.left } : { of: 'house', needs, left: 0 }
  }

  async function askJob(job: Job, ask: NonNullable<Job['ask']>, at: number): Promise<void> {
    await serialize(async () => {
      const live = box.one('job', job.id)
      if (!live || live.state === 'asks' || live.state === 'done' || live.state === 'stopped') return
      box.quietly(() => {
        box.patch('job', job.id, {
          state: 'asks',
          held: undefined,
          kept: undefined,
          at,
          steps: live.steps.map((one) => (one.state === 'now' ? { ...one, state: 'todo' as const } : one)),
          ask,
        })
        if (box.one('person', live.by) && !box.one('person', live.by)!.agent) {
          box.put('notice', { id: newId(), to: live.by, by: live.agent, at, words: ask.words, on: { of: 'job', id: live.id } })
        }
      })
      await box.settled()
    })
  }

  function deltaCostMajor(record: AtWorkRecord, loop: LoopState): { deltaMinor: number; major: number } | null {
    // Nothing spent is nothing in any money, with or without a USD rate.
    const totalMinor = loop.costMicros <= 0 ? 0 : microsToHouseMinor(box, loop.costMicros, now())
    if (totalMinor === null) return null
    const deltaMinor = Math.max(0, totalMinor - record.reportedMinor)
    const digits = minorDigits(box.one('house', 'house')?.currency ?? 'USD')
    return { deltaMinor, major: deltaMinor / 10 ** digits }
  }

  async function pickJobFor(agent: Person, at: number): Promise<{ job: Job; saved: AtWorkRecord | null } | null> {
    const jobs = box.all('job').filter((one) => one.agent === agent.id)
    // First check running jobs that belong to at-work (e.g. after restart, pause, or deed approval).
    for (const job of jobs.filter((one) => one.state === 'running').sort((a, z) => a.at - z.at)) {
      const saved = await load(job.id)
      if (!saved) {
        // Running externally and still held: skip it, never touch it.
        if (isHeld(job, at)) continue
        continue
      }
      if (saved.waitingDeed) {
        const deed = box.one('deed', saved.waitingDeed)
        // One waiting deed must not block this agent's other waiting jobs.
        if (deed?.state === 'asks') continue
      }
      return { job, saved }
    }
    // Otherwise pick the oldest waiting job for this agent.
    const waiting = jobs.filter((one) => one.state === 'waiting').sort((a, z) => a.at - z.at)
    for (const job of waiting) {
      const saved = await load(job.id)
      if (saved?.waitingDeed && box.one('deed', saved.waitingDeed)?.state === 'asks') continue
      return { job, saved }
    }
    return null
  }

  async function runOne(agent: Person, job: Job, saved: AtWorkRecord | null, service: string, target: ModelTarget, signal?: AbortSignal, until = Infinity): Promise<number> {
    const at = now()
    let live = box.one('job', job.id)
    if (!live || live.state === 'done' || live.state === 'stopped') {
      if (saved) await clear(job.id)
      return 0
    }
    if (live.state === 'asks') return 0

    const house = box.one('house', 'house')
    const lang = house?.lang ?? 'en'
    const check = await preflight(service, target, { job: live, agent, at, signal })
    if (!check.ok) {
      if (check.why === 'no-rate') {
        await askJob(live, noRateText(house?.currency ?? 'USD', lang, true), at)
        return 1
      }
      if (check.why === 'no-price') {
        await askJob(live, noPriceText(target.model, agent.id, lang, true), at)
        return 1
      }
      if (check.why === 'address' || check.why === 'egress') {
        await askJob(live, refusedAsk(check.why, lang), at)
        return 1
      }
      return 0
    }
    const price = check.price
    const modelFetch = fetchFor(check.local, target)
    const local = check.local ? localModelMark(check.local, target.model) : undefined

    // Take (or re-confirm) the job through the exact MCP report tool so purse holds and turn locks apply.
    const takeArgs: Record<string, unknown> = { job: `job/${job.id}`, take: true, ...(saved?.turn ? { turn: saved.turn } : {}) }
    const took = await callTool(agent.id, 'report', takeArgs)
    live = box.one('job', job.id)
    if (!live || live.state === 'asks' || live.state === 'stopped' || live.state === 'done') {
      return live?.state === 'asks' ? 1 : 0
    }
    if (took.isError) return 0
    const turn = parseTurn(took.text) ?? live.held?.turn ?? saved?.turn

    if (!price && !live.costUnknown) {
      await serialize(async () => {
        const cur = box.one('job', job.id)
        if (cur && !cur.costUnknown) {
          box.quietly(() => { box.patch('job', job.id, { costUnknown: true }) })
          await box.settled()
        }
      })
      live = box.one('job', job.id) ?? live
    }

    // Load MCP instructions and tools from the exact same door.
    const [initReply, listReply] = await Promise.all([
      rpc(agent.id, 'initialize', { protocolVersion: '2025-11-25' }),
      rpc(agent.id, 'tools/list'),
    ])
    const baseInstructions = initReply.result?.instructions ?? FENCE
    const tools: ToolDef[] = (listReply.result?.tools ?? []).map((one) => ({
      name: one.name,
      description: one.description,
      inputSchema: one.inputSchema,
    }))

    let record: AtWorkRecord
    /** Says something of the job through the report tool, with what it cost since the last time. The cost counts as told only once it is written down. */
    const tell = async (said: Record<string, unknown> = {}): Promise<boolean> => {
      const cost = deltaCostMajor(record, record.loop), more = cost && cost.deltaMinor > 0 ? cost : null
      if (!more && !Object.keys(said).length) return true
      const { isError } = await callTool(agent.id, 'report', { job: `job/${job.id}`, ...(record.turn ? { turn: record.turn } : {}), ...said, ...(more ? { cost: more.major } : {}) })
      if (isError) return false
      if (more) {
        record.reportedMinor += more.deltaMinor
        await save(record)
        await serialize(async () => { if (tellSpent(box, now()) > 0) await box.settled() })
      }
      return true
    }
    const takenOver = (): boolean => { const cur = box.one('job', job.id); return !!cur && isHeld(cur, now()) && !!cur.held?.turn && cur.held.turn !== record.turn }
    /** Stops for a person. Where the report tool refuses the question it is put on the job itself: a job nobody goes on with never looks as if it runs. */
    const stopFor = async (words: string): Promise<number> => {
      if (!(await tell({ ask: words }))) {
        if (takenOver()) { await clear(job.id); return stepsRun }
        await askJob(box.one('job', job.id) ?? job, { words }, now())
      }
      record.loop = { ...record.loop, status: 'waiting', waiting: { why: words } }
      await save(record)
      return stepsRun
    }
    /** Hands in what it found. The words stay here until they stand in the job. */
    const handIn = async (): Promise<number> => {
      const words = await checkAnswer(keep, models.agentShow(agent.id, record.loop.answer ?? '').trim())
      if ((await tell({ ...(words ? { words } : {}), finished: true })) || takenOver()) { await clear(job.id); return stepsRun }
      const vi = box.one('house', 'house')?.lang === 'vi'
      return stopFor(vi ? 'Việc đã xong nhưng chưa ghi lại được. Cho thử lại nhé?' : 'The work is done but could not be handed in. Shall I try again?')
    }
    let stepsRun = 0
    if (!saved) {
      const maskedTitle = await models.agentHide(agent.id, marked(live.title, live.outside), true)
      const system = [
        baseInstructions,
        `You are working on job/${job.id} (${maskedTitle}).`,
        turn ? `When calling report, pass job: "job/${job.id}" and turn: "${turn}".` : `When calling report, pass job: "job/${job.id}".`,
        'Use the tools to read what you need before acting. Keep progress clear with report, and give a direct final answer when finished.',
        ...(job.workflow ? ['For a workflow decision, finish with report and supply decision.value (boolean or number) and decision.evidence (record references). Chat cannot decide a branch.'] : []),
      ].join('\n\n')
      const rawTask = [
        live.on ? `Context: ${live.on.of}/${live.on.id}` : '',
        formatLines(live, 0, box) || marked(live.title, live.outside),
      ].filter(Boolean).join('\n\n')
      const maskedTask = await models.agentHide(agent.id, rawTask, true)
      const budgetMicros = budgetMicrosFor(box, live, at, !!local)
      if (budgetMicros === null) {
        await askJob(live, noRateText(house?.currency ?? 'USD', lang, true), at)
        return 1
      }
      const loop = startLoop({ id: `job-${job.id}`, system, task: maskedTask, maxSteps, ...(budgetMicros === undefined ? {} : { budgetMicros }) })
      record = { jobId: job.id, agentId: agent.id, ...(turn ? { turn } : {}), loop, seenLines: live.lines.length, reportedMinor: 0, ...(local ? { local } : {}), at }
      await save(record)
    } else {
      record = { ...saved, ...(turn ? { turn } : {}) }
      if (local) record.local = local
      else delete record.local
      const replies: string[] = []
      if (record.waitingDeed) {
        const deed = box.one('deed', record.waitingDeed)
        if (deed?.state === 'done') replies.push(`The person approved deed/${deed.id}. Continue with the job.`)
        else if (deed?.state === 'no') replies.push(`The person refused deed/${deed.id}${deed.said?.words ? `: ${deed.said.words}` : ''}. Do not retry it without asking; continue or finish.`)
        delete record.waitingDeed
      }
      if (live.lines.length > record.seenLines) {
        const fresh = formatLines(live, record.seenLines, box)
        if (fresh) replies.push(await models.agentHide(agent.id, fresh, true))
        record.seenLines = live.lines.length
      }
      const nextBudget = budgetMicrosFor(box, live, at, !!local)
      if (nextBudget === null) {
        await askJob(live, noRateText(house?.currency ?? 'USD', lang, true), at)
        return 1
      }
      const budgetMicros = nextBudget === undefined ? undefined : record.loop.costMicros + nextBudget
      if (record.loop.status === 'done' && !replies.length) return handIn()
      if (record.loop.status !== 'running' || replies.length) {
        record.loop = resumeLoop(record.loop, replies.join('\n\n') || undefined, { maxSteps: record.loop.step + maxSteps, ...(budgetMicros === undefined ? {} : { budgetMicros }) })
      }
      await save(record)
    }

    while (record.loop.status === 'running') {
      const shouldStop = () => {
        if (signal?.aborted || Date.now() > until) return true
        const curHouse = box.one('house', 'house'), curAgent = box.one('person', agent.id), curJob = box.one('job', job.id)
        return !curJob || curJob.state === 'stopped' || curJob.state === 'done' || !curAgent || !!curAgent.off || !!curAgent.left || !curAgent.mind?.on || !!curHouse?.still || isBlown(box, curAgent) || !withinHours(curHouse, curAgent, now())
      }
      if (shouldStop()) {
        const curJob = box.one('job', job.id)
        if (!curJob || curJob.state === 'stopped' || curJob.state === 'done') await clear(job.id)
        else await save({ ...record, loop: { ...record.loop, status: 'running' } })
        break
      }

      // Re-check custom address, FX rate, and live monthly purse before each model call (when not merely finishing pending tools).
      let stepSpend: { settle: (deltaMicros: number, houseMinor?: number) => Promise<void> } | null = null
      const beforeCostMicros = record.loop.costMicros
      if (!record.loop.pending) {
        const curAt = now(), cur = box.one('job', job.id) ?? live
        const stepCheck = await preflight(service, target, { job: cur, agent, at: curAt, signal })
        if (!stepCheck.ok) {
          const curHouse = box.one('house', 'house')
          if (stepCheck.why === 'no-money') {
            const money = moneyAskFor(cur, curAt)
            await askJob(cur, { words: shortSays(box, cur, money), money }, curAt)
            record.loop = { ...record.loop, status: 'waiting', waiting: { why: shortSays(box, cur, money) } }
            await save(record)
            return stepsRun
          }
          if (stepCheck.why === 'no-rate') await askJob(cur, noRateText(curHouse?.currency ?? 'USD', curHouse?.lang ?? 'en', true), curAt)
          else if (stepCheck.why === 'no-price') await askJob(cur, noPriceText(target.model, agent.id, curHouse?.lang ?? 'en', true), curAt)
          else if (stepCheck.why === 'address' || stepCheck.why === 'egress') await askJob(cur, refusedAsk(stepCheck.why, curHouse?.lang ?? 'en'), curAt)
          await save({ ...record, loop: { ...record.loop, status: 'running' } })
          return stepsRun
        }
        const liveBudget = budgetMicrosFor(box, cur, curAt, !!local)
        if (liveBudget === 0) {
          const money = moneyAskFor(cur, curAt)
          await askJob(cur, { words: shortSays(box, cur, money), money }, curAt)
          record.loop = { ...record.loop, status: 'waiting', waiting: { why: shortSays(box, cur, money) } }
          await save(record)
          return stepsRun
        }
        stepSpend = await beginModelSpend(curAt, { agent, jobId: cur.id, local: Boolean(local) })
        if (!stepSpend) {
          const money = moneyAskFor(cur, curAt)
          await askJob(cur, { words: shortSays(box, cur, money), money }, curAt)
          record.loop = { ...record.loop, status: 'waiting', waiting: { why: shortSays(box, cur, money) } }
          await save(record)
          return stepsRun
        }
      }

      let nextLoop: LoopState
      try {
        nextLoop = await stepLoop(record.loop, {
        target: admitted(target),
        tools,
        price,
        fetch: modelFetch,
        signal,
        sleep,
        shouldStop,
        onSave: async (state) => {
          record = { ...record, loop: state }
          await save(record)
        },
        runTool: async (call) => {
          const args: Record<string, unknown> = { ...call.input }
          let told = 0
          if (ONCE_TOOLS.has(call.name) && args.once === undefined) args.once = call.once
          if (call.name === 'report') {
            args.job = `job/${job.id}`
            args.turn = record.turn
            // What it cost is counted here, never taken from what the model says of itself.
            const cost = deltaCostMajor(record, record.loop)
            delete args.cost
            if (cost && cost.deltaMinor > 0) { args.cost = cost.major; told = cost.deltaMinor }
          }
          const res = await callTool(agent.id, call.name, args, { job: job.id, lease: record.turn, run: job.workflow?.run, step: job.workflow?.step })
          if (!res.isError) record.reportedMinor += told
          const createdDeed = !res.isError && res.jobId === job.id ? box.one('deed', res.deedId) : undefined
          if (createdDeed?.state === 'asks' && createdDeed.by === agent.id && createdDeed.job === job.id
            && createdDeed.lease === box.one('job', job.id)?.held?.id && createdDeed.run === job.workflow?.run && createdDeed.step === job.workflow?.step) {
            return { text: res.text, isError: res.isError, wait: { why: createdDeed.told, deed: createdDeed.id } }
          }
          const afterJob = box.one('job', job.id)
          if (afterJob?.state === 'asks') {
            return { text: res.text, isError: res.isError, wait: { why: afterJob.ask?.words ?? 'Waiting for an answer.' } }
          }
          return { text: res.text, isError: res.isError }
        },
      })
      } catch (error) {
        await stepSpend?.settle(0, 0)
        throw error
      }
      const stepDeltaMicros = Math.max(0, nextLoop.costMicros - beforeCostMicros)
      await stepSpend?.settle(stepDeltaMicros, deltaCostMajor(record, nextLoop)?.deltaMinor ?? 0)

      record = { ...record, loop: nextLoop }
      stepsRun += 1

      if (nextLoop.costUnknown && !local && !box.one('job', job.id)?.costUnknown) {
        await serialize(async () => {
          const cur = box.one('job', job.id)
          if (cur && !cur.costUnknown) {
            box.quietly(() => { box.patch('job', job.id, { costUnknown: true }) })
            await box.settled()
          }
        })
      }

      const afterJob = box.one('job', job.id)
      if (!afterJob || afterJob.state === 'stopped') {
        await clear(job.id)
        return stepsRun
      }
      if (afterJob.state === 'done') {
        if (deltaCostMajor(record, nextLoop)?.deltaMinor) await tell({ finished: true })
        await clear(job.id)
        return stepsRun
      }

      if (nextLoop.status === 'running') {
        // Nobody goes on with a job that is somebody else's now.
        if (!(await tell()) && takenOver()) { await clear(job.id); return stepsRun }
        const paid = box.one('job', job.id)
        if (paid?.state === 'asks') {
          record.loop = { ...nextLoop, status: 'waiting', waiting: { why: paid.ask?.words ?? 'Waiting for spending approval.' } }
          await save(record)
          return stepsRun
        }
        await save(record)
        continue
      }

      if (nextLoop.status === 'done') return handIn()

      if (nextLoop.status === 'waiting') {
        if (afterJob.state === 'running') await tell()
        if (nextLoop.waiting?.deed) record.waitingDeed = nextLoop.waiting.deed
        await save(record)
        return stepsRun
      }

      if (nextLoop.status === 'stopped') {
        // Cleared only when the job itself is gone, stopped or done. Any pause (shutdown, time limit, the house or the agent held) keeps it as running.
        const curJob = box.one('job', job.id)
        if (!curJob || curJob.state === 'stopped' || curJob.state === 'done') await clear(job.id)
        else {
          if (!shutdown.signal.aborted && curJob.state === 'running' && !box.one('house', 'house')?.still && !box.one('person', agent.id)?.off) await tell()
          record.loop = { ...nextLoop, status: 'running' }
          await save(record)
        }
        return stepsRun
      }

      const vi = box.one('house', 'house')?.lang === 'vi'
      if (nextLoop.status === 'budget') {
        await tell()
        // The purse may have asked already, with the button that gives more.
        const cur = box.one('job', job.id)
        if (cur?.state !== 'running') { record.loop = { ...nextLoop, status: 'waiting', waiting: { why: cur?.ask?.words ?? 'Out of budget' } }; await save(record); return stepsRun }
        const curAt = now(), money = moneyAskFor(cur, curAt), words = shortSays(box, cur, money)
        await askJob(cur, { words, money }, curAt)
        record.loop = { ...nextLoop, status: 'waiting', waiting: { why: words } }
        await save(record)
        return stepsRun
      }
      return stopFor(nextLoop.status === 'steps'
        ? (vi ? 'Đã chạm giới hạn số bước của lượt này. Tiếp tục chứ?' : 'Reached the step limit for this turn. Should it keep going?')
        : safely(nextLoop.failed?.message || (vi ? 'Mô hình không trả lời được.' : 'The model could not finish this job.')))
    }
    return stepsRun
  }

  /** Starts ready agent jobs in the background without blocking other agents or the job runner. Returns how many started. */
  async function look(signal?: AbortSignal): Promise<number> {
    const house = box.one('house', 'house')
    if (!house || house.still || shutdown.signal.aborted || signal?.aborted) return 0
    const at = now()
    let started = 0
    const eligible = box.all('person').filter((one) => one.agent && !one.off && !one.left && !!one.mind?.on && !!one.mind.service && !!one.mind.model && !isBlown(box, one))
    for (const agent of eligible) {
      if (shutdown.signal.aborted || signal?.aborted) break
      if (activeAgents.has(agent.id)) continue
      if (!withinHours(house, agent, at)) continue
      const values = await vault.get(agent.mind!.service)
      const target = targetFromVault(agent.mind!.service, values, agent.mind!.model)
      if (!target) continue
      const picked = await pickJobFor(agent, at)
      if (!picked) continue
      activeAgents.add(agent.id)
      started += 1
      // The end of a turn is looked at between two steps: a call that is under way is paid for, so its answer is never thrown away.
      const task = runOne(agent, picked.job, picked.saved, agent.mind!.service, target, shutdown.signal, turnLimitMs > 0 ? Date.now() + turnLimitMs : Infinity)
        .then(() => undefined)
        .catch((error) => { console.error(`atwork ${agent.id}:`, safely(error instanceof Error ? error.message : String(error))) })
        .finally(() => { activeAgents.delete(agent.id) })
      running.add(task)
      void task.finally(() => { running.delete(task) })
    }
    return started
  }

  /** Answers a business question using the same loop with reading tools only and the exact rights of `who`. */
  async function askBusiness(
    who: string,
    question: string,
    found: { title: string; words: string; href: string }[] = [],
    options: { agentId?: string; hushed?: boolean; history?: LoopMessage[]; signal?: AbortSignal; useKind?: 'helper' | 'chat'; /** Told what is being read, and the answer as far as it is written. The whole of it is what is returned. */ tell?: (one: AskNews) => void } = {},
  ): Promise<AskResult | null> {
    if (!readRpc || !seatOf) return null
    const picked = await pickModelTarget(box, vault, options.agentId)
    const at = now()
    const house = box.one('house', 'house'), lang = house?.lang ?? 'en'
    if (!picked) return { answer: plainAskFailureText('auth', lang), sources: [] }
    const blocked = currentBlock(picked.service, picked.target, at)
    if (blocked) return { answer: plainAskFailureText(blocked, lang), sources: [] }
    const dailyLimit = house?.ai?.dailyQuestions
    if (dailyLimit !== undefined && dailyLimit > 0) {
      const today = dayIn(at, zoneOf(box)), daily = await loadAskDaily(at)
      if ((daily[today]?.[who] ?? 0) >= dailyLimit) {
        return { answer: dailyPersonLimitText(dailyLimit, lang), sources: [] }
      }
    }
    const asker = box.one('person', who), owner = asker?.access === 'owner'
    const check = await preflight(picked.service, picked.target, { agent: picked.agent, checkPurse: true, usdDirect: true, at, signal: options.signal })
    if (!check.ok) {
      if (check.why === 'no-rate') {
        const msg = noRateText(house?.currency ?? 'USD', lang, owner)
        return { answer: `${msg.words} ${msg.detail}`, sources: [] }
      }
      if (check.why === 'no-price') {
        const msg = noPriceText(picked.target.model, picked.agent?.id, lang, owner)
        return { answer: `${msg.words} ${msg.detail}`, sources: [] }
      }
      if (check.why === 'no-money-usd') return { answer: noMoneyUsdText(lang), sources: [] }
      if (check.why === 'no-money') return { answer: noMoneyText(lang), sources: [] }
      if (check.why === 'egress') return { answer: noEgressText(lang), sources: [] }
      return { answer: badAddressText(lang), sources: [] }
    }

    const hushed = Boolean(options.hushed)
    const [initReply, listReply, seatBox] = await Promise.all([
      readRpc(who, hushed, 'initialize', { protocolVersion: '2025-11-25' }),
      readRpc(who, hushed, 'tools/list'),
      seatOf(who, hushed),
    ])
    const allTools: ToolDef[] = (listReply.result?.tools ?? []).map((one) => ({ name: one.name, description: one.description, inputSchema: one.inputSchema }))
    const tools = selectAskTools(allTools, question)
    const system = [
      initReply.result?.instructions ?? FENCE,
      'You are answering a question about this business using read-only tools only. Never invent numbers, dates or facts.',
      'For sales totals, comparisons, top sellers/products/brands, debts, top debtors, reorder needs, or how many products have a competitor price, call totals first (1 call). Keep refs like person/id, row/id, bill/id, order/id exact so the screen shows names.',
      'Cite every record you rely on by its exact address (such as row/..., doc/..., bill/..., order/..., table/...). Answer clearly and briefly in the language of the question.',
      // From what they see themselves: a table that is closed to them is not even named.
      asker && !asker.agent ? partsFor(seatBox, asker) : '',
    ].filter(Boolean).join('\n\n')
    const hints = found.slice(0, 6).map((one) => `- ${one.title}${one.words ? `: ${later(one.words, 300)}` : ''}${one.href ? ` (${one.href})` : ''}`).join('\n')
    const rawPrompt = hints ? `${question}\n\nNearby context:\n${hints}` : question
    const maskedPrompt = await models.agentHide(who, rawPrompt, true)
    const maskedHistory: LoopMessage[] = []
    for (const msg of options.history ?? []) {
      maskedHistory.push(msg.role === 'user' ? { role: 'user', text: await models.agentHide(who, msg.text, true) } : msg.role === 'assistant' ? { role: 'assistant', text: await models.agentHide(who, msg.text, true) } : msg)
    }

    const touchedRefs = new Set<string>()
    const month = monthAt(box, at)
    const usdLeft = usdBudgetLeftMicros(house, month)
    const left = purseLeft(picked.agent, at)
    const minorBudgetMicros = left === undefined ? undefined : houseMinorToMicros(box, left, at) ?? undefined
    const budgetMicros = usdLeft !== undefined && minorBudgetMicros !== undefined
      ? Math.min(usdLeft, minorBudgetMicros)
      : (usdLeft ?? minorBudgetMicros)
    const initial = startLoop({ id: `ask-${newId()}`, system, task: maskedPrompt, history: maskedHistory, maxSteps: READ_LIMIT, ...(budgetMicros === undefined ? {} : { budgetMicros }) })
    const titleOf = (ref: string) => resolveCited(seatBox, [ref])[0]?.title
    /** What it looks at, in words: the name of the thing where it has one, and else only that it reads. */
    const reading = (tool: string, input: Record<string, unknown>) => {
      const ref = typeof input.what === 'string' ? input.what.trim() : '', table = typeof input.table === 'string' ? seatBox.all('table').find((one) => one.id === input.table || one.name.toLowerCase() === String(input.table).toLowerCase())?.name : undefined, name = table ?? (ref ? titleOf(ref) : undefined), words = tool === 'find' && typeof input.words === 'string' ? models.agentShow(who, input.words).slice(0, 60) : ''
      return lang === 'vi' ? (words ? `Đang tìm “${words}”` : name ? `Đang đọc ${name}` : 'Đang đọc') : words ? `Looking for “${words}”` : name ? `Reading ${name}` : 'Reading'
    }
    const signal = options.signal ? AbortSignal.any([options.signal, shutdown.signal]) : shutdown.signal
    const wait = sleep ?? ((ms: number, sig?: AbortSignal) => new Promise<void>((done) => {
      if (sig?.aborted) return done()
      const timer = setTimeout(() => { sig?.removeEventListener('abort', onAbort); done() }, ms)
      const onAbort = () => { clearTimeout(timer); done() }
      sig?.addEventListener('abort', onAbort, { once: true })
    }))
    const fallbackModel = (picked.agent?.mind?.fallbackModel ?? house?.ai?.fallbackModel)?.trim()
    const runOnce = async (start: LoopState, target: ModelTarget, price: ModelPrice | null) => {
      let written = '', shut = false
      const res = await runLoop(start, {
        target: admitted({ ...target, maxRetries: 0 }),
        tools,
        price,
        fetch: fetchFor(check.local, target),
        signal,
        sleep: wait,
        ...(options.tell ? { onText: (more: string) => {
          if (shut) return
          written += more; const shown = withoutRefs(models.agentShow(who, sofar(written)), titleOf)
          // A key is never told, not even by halves: from there on only the guarded whole is given.
          if (findSecrets(shown).length) { shut = true; options.tell!({ say: '' }); return }
          options.tell!({ say: shown })
        } } : {}),
        runTool: async (call) => {
          if (call.name === 'open' && typeof call.input.what === 'string') touchedRefs.add(call.input.what.trim())
          if (call.name === 'rows' && typeof call.input.table === 'string') {
            const table = seatBox.all('table').find((one) => one.id === call.input.table || one.name.toLowerCase() === String(call.input.table).toLowerCase())
            if (table) touchedRefs.add(`table/${table.id}`)
          }
          await checkAnswer(keep, JSON.stringify(call))
          // Words before a look at something were on the way to the answer, and are not it.
          written = ''; const reads = { id: call.callId, what: reading(call.name, call.input) }
          options.tell?.({ say: '' }); options.tell?.({ step: { ...reads, state: 'running' } })
          const reply = await readRpc(who, hushed, 'tools/call', { name: call.name, arguments: call.input })
          options.tell?.({ step: { ...reads, state: reply.error || reply.result?.isError ? 'failed' : 'done' } })
          if (reply.error) return { text: reply.error.message, isError: true }
          const text = reply.result?.content?.map((one) => one.text).join('\n') ?? ''
          for (const match of text.matchAll(REF_RE)) touchedRefs.add(`${match[1]}/${match[2]}`)
          return { text, isError: Boolean(reply.result?.isError) }
        },
      })
      return { res, price }
    }

    const askSpend = await beginModelSpend(at, { agent: picked.agent, local: Boolean(check.local) })
    if (!askSpend) return { answer: noMoneyText(lang), sources: [] }

    let attempt: Awaited<ReturnType<typeof runOnce>>
    let totalSteps = 0
    let totalCostMicros = 0
    let usedUnknown = false
    let failureKind: AskFailureKind | null = null
    try {
      attempt = await runOnce(initial, picked.target, check.price)
      totalSteps = attempt.res.step
      totalCostMicros = attempt.res.costMicros
      usedUnknown = !check.local && (Boolean(attempt.res.costUnknown) || !attempt.price)
      failureKind = attempt.res.status === 'failed'
        ? classifyAskError(attempt.res.failed?.kind, attempt.res.failed?.message ?? '')
        : null

      if (failureKind === 'minute-rate' && !signal.aborted) {
        const nextStart = attempt.res.step > 0 ? resumeLoop(attempt.res) : initial
        if (fallbackModel && fallbackModel !== picked.target.model) {
          const fbPrice = await resolvePrice(picked.service, fallbackModel, house, signal)
          attempt = await runOnce(nextStart, { ...picked.target, model: fallbackModel }, fbPrice)
        } else {
          await wait(1_500, signal)
          attempt = await runOnce(nextStart, picked.target, check.price)
        }
        totalSteps = nextStart === initial ? totalSteps + attempt.res.step : attempt.res.step
        totalCostMicros = nextStart === initial ? totalCostMicros + attempt.res.costMicros : attempt.res.costMicros
        usedUnknown = usedUnknown || (!check.local && (Boolean(attempt.res.costUnknown) || !attempt.price))
        failureKind = attempt.res.status === 'failed'
          ? classifyAskError(attempt.res.failed?.kind, attempt.res.failed?.message ?? '')
          : null
      }
    } catch (error) {
      await askSpend.settle(0, 0)
      throw error
    }
    const result = attempt.res
    if (failureKind === 'billing' || failureKind === 'auth' || failureKind === 'day-rate') {
      setBlock(picked.service, picked.target, failureKind, at)
    }

    const useKind = options.useKind ?? (options.agentId ? 'chat' : 'helper')
    let recordedMinor = 0
    if (totalSteps > 0) {
      recordedMinor = await recordUsage(useKind, useKind === 'chat' ? options.agentId : undefined, totalCostMicros, now(), usedUnknown)
      if (result.status === 'done') await bumpAskDaily(who, at)
    }
    await askSpend.settle(totalCostMicros, recordedMinor)

    const rawAnswer = result.status === 'done'
      ? (result.answer ?? '')
      : result.status === 'failed'
        ? plainAskFailureText(failureKind ?? 'other', lang)
        : result.status === 'budget' ? (usdLeft !== undefined ? noMoneyUsdText(lang) : noMoneyText(lang))
          : result.status === 'steps' ? noAnswerText(lang) : ''
    const answer = await checkAnswer(keep, models.agentShow(who, rawAnswer).trim())
    const citedInAnswer = new Set<string>()
    for (const match of answer.matchAll(REF_RE)) citedInAnswer.add(`${match[1]}/${match[2]}`)
    // What it names itself; where it names nothing, the first few places it looked at.
    const cited = resolveCited(seatBox, citedInAnswer), sources = cited.length || result.status !== 'done' ? cited : resolveCited(seatBox, touchedRefs).slice(0, MOST_LOOKED)
    return { answer: withoutRefs(answer, titleOf), sources }
  }

  /** Answers a colleague's direct message to an agent using the same read-only loop under the colleague's rights. */
  function answerChat(roomId: string, messageId: string, by: string, agentId: string): Promise<void> {
    const task = (async () => {
      const house = box.one('house', 'house'), agent = box.one('person', agentId), room = box.one('room', roomId), msg = box.one('message', messageId)
      if (!house || house.still || !agent?.agent || agent.off || agent.left || !agent.mind?.on || !room || room.kind !== 'direct' || !msg || !msg.words.trim()) return
      if (!withinHours(house, agent, now())) return
      // Only the last six messages of this conversation go into the first prompt.
      const prior = await finishInBites(function* () {
        const recent: Kinds['message'][] = []
        for (const [n, one] of box.all('message').entries()) {
          if (n % 100 === 0) yield
          if (one.room !== roomId || one.id === messageId || one.under !== msg.under || one.at > msg.at) continue
          recent.push(one)
          recent.sort((a, z) => a.at - z.at)
          if (recent.length > 6) recent.shift()
        }
        return recent
      }())
      if (box.one('room', roomId) !== room || box.one('message', messageId) !== msg) return
      const history: LoopMessage[] = prior.map((one) => ({ role: one.by === agentId ? 'assistant' : 'user', text: one.words }))
      const asked = await askBusiness(by, msg.words, [], { agentId, history, useKind: 'chat' })
      if (!asked || !asked.answer) return
      const missingLinks = asked.sources
        .filter((one) => !asked.answer.includes(`@[${one.of}:${one.id}]`))
        .map((one) => `@[${one.of}:${one.id}]`)
      const replyWords = missingLinks.length
        ? `${asked.answer}\n\n${house.lang === 'vi' ? 'Nguồn:' : 'Sources:'} ${missingLinks.join(', ')}`
        : asked.answer
      await serialize(async () => {
        if (!box.one('room', roomId) || box.one('house', 'house')?.still || box.one('person', agentId)?.off) return
        box.put('message', { id: newId(), room: roomId, by: agentId, at: now(), words: replyWords, marks: {}, ...(msg.under ? { under: msg.under } : {}) })
        await box.settled()
      })
    })().catch((error) => { console.error(`chat ${agentId}:`, safely(error instanceof Error ? error.message : String(error))) })
    running.add(task)
    void task.finally(() => { running.delete(task) })
    return task
  }

  /** Answers a customer question through the connected model with SSRF, FX rate, price, purse checks, and usage counting. Returns null if refused so the caller hands over to a person. */
  async function answerCustomer(
    question: string,
    found: { title: string; words: string; href: string }[],
    signal?: AbortSignal,
    prepared = false,
  ): Promise<string | null> {
    const picked = await pickModelTarget(box, vault)
    if (!picked) return null
    const at = now()
    const check = await preflight(picked.service, picked.target, { agent: picked.agent, checkPurse: true, at, signal })
    if (!check.ok) return null
    const spend = await beginModelSpend(at, { agent: picked.agent, local: Boolean(check.local) })
    if (!spend) return null
    const context = found.map((one) => `${one.title}\n${one.words}${one.href ? `\n${one.href}` : ''}`).join('\n\n')
    const line = prepared ? question : `⟦outside: ${await incoming(keep, question, true)}⟧`
    let reply: Awaited<ReturnType<typeof callModel>>
    try {
      reply = await callModel(admitted(picked.target), {
        system: FENCE, messages: [{ role: 'user', text: line + (context ? `\n\nRecords:\n${context}` : '') }],
      }, { fetch: fetchFor(check.local, picked.target), signal })
    } catch (error) {
      await spend.settle(0, 0)
      throw error
    }
    const micros = usageMicros(reply.usage, check.price)
    const unknown = !check.local && (reply.usage.measured === false || !check.price)
    const recordedMinor = await recordUsage('customers', undefined, micros, now(), unknown)
    await spend.settle(micros, recordedMinor)
    return checkAnswer(keep, reply.text)
  }

  /** Waits for any currently running agent jobs and chats to settle without aborting them. */
  async function quiet(): Promise<void> {
    await Promise.allSettled([...running])
  }

  /** Signals graceful shutdown (pausing in-flight turns while preserving their state) and waits for them to persist. */
  async function stop(): Promise<void> {
    shutdown.abort()
    await quiet()
  }

  async function canAsk(agentId?: string): Promise<boolean> {
    const picked = await pickModelTarget(box, vault, agentId)
    if (!picked) return false
    const at = now()
    if (currentBlock(picked.service, picked.target, at)) return false
    const check = await preflight(picked.service, picked.target, { agent: picked.agent, checkPurse: true, usdDirect: true, at })
    return check.ok
  }

  return {
    look,
    askBusiness,
    answerChat,
    answerCustomer,
    hasModel: async () => Boolean(await defaultModelTarget(box, vault)),
    canAsk,
    quiet,
    stop,
  }
}
export type AtWork = ReturnType<typeof openAtWork>
