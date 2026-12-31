/// <reference types="node" />
// origin: siso build. A model the install runs itself (Ollama, llama.cpp, vLLM) on its own machine. It is let in at exactly one
// loopback address and port that whoever runs the install pinned, only where the install keeps its data at home (LOCAL_ONLY=1 or
// ZERO_EGRESS=1), and it costs nothing, so no USD rate and no outside price list is ever needed for it. Everything else fails closed.
import type { ModelPrice, ModelTarget } from '@siso-blocks/loop'
import { isLocalOnly, isZeroEgress, type EnvReader } from './egress.ts'

const fromProcess: EnvReader = (name) => process.env[name]

/** The one local model endpoint this install admits. */
export interface LocalModelConfig {
  /** Canonical base address without a trailing slash, e.g. `http://127.0.0.1:<port>/v1`. */
  url: string
  /** Canonical origin, e.g. `http://127.0.0.1:<port>` or `http://[::1]:<port>`. */
  origin: string
  host: '127.0.0.1' | '::1'
  port: number
  /** Base path without a trailing slash, `''` for the root. */
  path: string
  /** `LOCAL_MODEL_NAME`: where set, only this model id is admitted. */
  model?: string
  /** `LOCAL_MODEL_SHA256`: the pinned digest of the weights, lower-case hex, kept with every use of it. */
  sha256?: string
  zeroEgress: boolean
}

export type LocalUrl =
  | { ok: true; url: string; origin: string; host: '127.0.0.1' | '::1'; port: number; path: string }
  | { ok: false; why: 'scheme' | 'host' | 'port' | 'path' }

/** The model's own price on this install: nothing, in any money. */
export const LOCAL_TARIFF: Readonly<ModelPrice> = Object.freeze({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })

const SEGMENT = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/
const PORT = /^[1-9]\d{0,4}$/
const NAME = /^[\w.:/@+-]{1,200}$/
const SHA256 = /^[0-9a-f]{64}$/

/** Ollama answers for its `-cloud` models on this machine's own address and runs them on its servers: what is asked would leave the building. */
export const runsElsewhere = (model: string): boolean => /[:-]cloud$/i.test(model.trim())

/**
 * Reads an address only in its one canonical loopback form: `http://127.0.0.1:<port>[/path]` or `http://[::1]:<port>[/path]`.
 * No host name (not even `localhost`, which a hosts file can point anywhere), no short or hex IPv4 forms, no user, query or
 * fragment, no `.`/`..` or encoded path parts, and an explicit port without leading zeros.
 */
export function parseLocalModelUrl(raw: unknown): LocalUrl {
  if (typeof raw !== 'string') return { ok: false, why: 'scheme' }
  const text = raw.trim()
  if (!text.startsWith('http://')) return { ok: false, why: 'scheme' }
  const rest = text.slice('http://'.length)
  const cut = rest.search(/[/?#]/)
  const authority = cut < 0 ? rest : rest.slice(0, cut), tail = cut < 0 ? '' : rest.slice(cut)
  const bracket = authority.startsWith('[')
  const hostEnd = bracket ? authority.indexOf(']') + 1 : authority.lastIndexOf(':')
  const literal = hostEnd > 0 ? authority.slice(0, hostEnd) : authority
  if (literal !== '127.0.0.1' && literal !== '[::1]') return { ok: false, why: 'host' }
  const portText = authority.slice(literal.length)
  if (!portText.startsWith(':') || !PORT.test(portText.slice(1))) return { ok: false, why: 'port' }
  const port = Number(portText.slice(1))
  if (port > 65535) return { ok: false, why: 'port' }
  if (/[?#]/.test(tail)) return { ok: false, why: 'path' }
  const path = tail.replace(/\/+$/, '')
  if (path && !path.slice(1).split('/').every((one) => SEGMENT.test(one) && one !== '.' && one !== '..')) return { ok: false, why: 'path' }
  // The browser's own reading must agree, so nothing above was fooled by a form the URL parser rewrites.
  let parsed: URL
  try { parsed = new URL(text) } catch { return { ok: false, why: 'host' } }
  if (parsed.username || parsed.password || parsed.hostname !== literal) return { ok: false, why: 'host' }
  if (parsed.port !== (port === 80 ? '' : String(port))) return { ok: false, why: 'port' }
  const origin = `http://${literal}:${port}`
  return { ok: true, url: `${origin}${path}`, origin, host: literal === '[::1]' ? '::1' : '127.0.0.1', port, path }
}

/**
 * The managed local model of this install, or null. It is on only where `LOCAL_MODEL_URL` is set, the install keeps its data
 * at home (`LOCAL_ONLY=1` or `ZERO_EGRESS=1`), and every value given is well formed: one wrong value turns it off, never wider.
 */
export function resolveManagedLocalModel(read: EnvReader = fromProcess): LocalModelConfig | null {
  const raw = read('LOCAL_MODEL_URL')?.trim()
  if (!raw) return null
  const zeroEgress = isZeroEgress(read)
  if (!zeroEgress && !isLocalOnly(read)) return null
  const at = parseLocalModelUrl(raw)
  if (!at.ok) return null
  const model = read('LOCAL_MODEL_NAME')?.trim()
  if (model && (!NAME.test(model) || runsElsewhere(model))) return null
  const pin = read('LOCAL_MODEL_SHA256')?.trim().toLowerCase().replace(/^sha256:/, '')
  if (pin && !SHA256.test(pin)) return null
  return { url: at.url, origin: at.origin, host: at.host, port: at.port, path: at.path, zeroEgress, ...(model ? { model } : {}), ...(pin ? { sha256: pin } : {}) }
}

/** True only for an address on the pinned origin, at or under the pinned base path. */
export function isAllowedManagedLocalUrl(raw: unknown, config: LocalModelConfig | null): boolean {
  if (!config) return false
  const at = parseLocalModelUrl(raw)
  if (!at.ok || at.origin !== config.origin) return false
  return !config.path || at.path === config.path || at.path.startsWith(`${config.path}/`)
}

/** True when a model target is the managed local model itself: its exact base address, and its pinned model id where one is set. */
export function isManagedLocalTarget(target: Pick<ModelTarget, 'baseUrl' | 'model'>, config: LocalModelConfig | null): boolean {
  if (!config || runsElsewhere(target.model)) return false
  const at = parseLocalModelUrl(target.baseUrl)
  return at.ok && at.url === config.url && (!config.model || target.model.trim() === config.model)
}

/** What a use of the local model keeps for the record. */
export const localModelMark = (config: LocalModelConfig, model: string): { origin: string; model: string; sha256?: string } =>
  ({ origin: config.origin, model: model.trim(), ...(config.sha256 ? { sha256: config.sha256 } : {}) })

const urlOf = (input: RequestInfo | URL): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)

/**
 * A fetch that reaches the pinned local model and nothing else: every request is checked before it leaves, a redirect is an error
 * rather than a hop, and an answer that says it came from anywhere else is refused.
 */
export function localModelFetch(config: LocalModelConfig, base: typeof fetch = globalThis.fetch): typeof fetch {
  const pinned = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = urlOf(input)
    if (!isAllowedManagedLocalUrl(url, config)) throw new TypeError(`Local model refused: ${config.origin} is the only model address on this install.`)
    const response = await base(input, { ...init, redirect: 'error' })
    if (response.redirected || (response.url && !isAllowedManagedLocalUrl(response.url, config))) {
      throw new TypeError(`Local model refused a redirect away from ${config.origin}.`)
    }
    return response
  }
  return pinned as typeof fetch
}
