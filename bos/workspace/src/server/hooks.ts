// origin: siso build. Messages between a rule and another program. Out: signed, written down before they leave and tried again for hours, so a
// restart or a short outage loses none. Every try carries the same delivery number (`x-hook-delivery` header and `id` in the body), so a receiver
// should drop a number it has already seen. In: signed, or by an address nobody else has; the same message never runs twice.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Box } from '../base/box.ts'
import { newId, type Act, type Rule } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { allActs, run, type Fire, type Sends } from '../rules/run.ts'
import { active, authority, bind, claim, fingerprint, finish, transport } from './effect.ts'
import { mustGo, type Holds } from './hold.ts'
import { NotThere, isOut, readAddress, type Post } from './reach.ts'
import { sees } from './sight.ts'
import type { Keep, Run, Written } from './sql.ts'

type HookCall = NonNullable<Rule['calls']>[number]

export const SIG_HEADER = 'x-hook-signature'
export const LAST_CALLS = 20
/** Given up on so many after one another, the rule stops and whoever made it hears why. */
export const STOP_AFTER = 5
export const REPLAY_WINDOW_SEC = 300
const MINUTE = 60_000
/** How long it waits after each try that went wrong. Then it gives up on that message. */
export const WAITS = [MINUTE, 10 * MINUTE, 60 * MINUTE, 6 * 60 * MINUTE] as const
export const MAX_TRIES = WAITS.length + 1
/** How long an in-flight try owns the delivery before a restarted process treats it as crashed and tries again. */
const LEASE = MINUTE
const BODY_LIMIT = 64_000, AT_ONCE = 6, MOST_WAITING = 500, MOST_FACTS = 60, LINE = 'hookout/'
/** What other programs call the number of one message: said twice, it is one. */
const NUMBERS = ['x-hook-delivery', 'webhook-id', 'idempotency-key', 'x-github-delivery', 'x-shopify-webhook-id']

/** `t=<seconds>,v1=<hex>` over `<seconds>.<body>`, HMAC-SHA256. */
export function signHook(secret: string, body: string, nowMs = Date.now()): string {
  const t = Math.floor(nowMs / 1000)
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`
}
/** Looked at in constant time, and not older than five minutes. */
export function verifyHook(secret: string, body: string, header: string | null | undefined, nowMs = Date.now()): boolean {
  if (!secret || !header) return false
  const parts = Object.fromEntries(header.split(',').map((one) => { const at = one.indexOf('='); return at > 0 ? [one.slice(0, at).trim(), one.slice(at + 1).trim()] : ['', ''] }))
  const t = Number(parts.t), v1 = parts.v1 ?? ''
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/i.test(v1) || Math.abs(Math.floor(nowMs / 1000) - t) > REPLAY_WINDOW_SEC) return false
  const expected = createHmac('sha256', secret).update(`${t}.${body}`).digest(), got = Buffer.from(v1, 'hex')
  return expected.length === got.length && timingSafeEqual(expected, got)
}

/** Where a message may go: https, to the open internet, and never back in at our own door. What a name leads to is looked at when the line is made (`reach.ts`). */
export function readTarget(said: string, own?: string): { ok: true; url: URL } | { ok: false; why: 'address' | 'inside' } {
  let plain: URL
  try { plain = new URL(said.trim()) } catch { return { ok: false, why: 'address' } }
  const host = plain.hostname.replace(/^\[|\]$/g, '').toLowerCase(), number = /^[\d.]+$/.test(host) || host.includes(':')
  if (host === 'localhost' || /\.(local|internal|localhost)$/.test(host) || (number && !isOut(host))) return { ok: false, why: 'inside' }
  const url = readAddress(said)
  if (!url || url.protocol !== 'https:') return { ok: false, why: 'address' }
  return own && url.host === new URL(own).host ? { ok: false, why: 'inside' } : { ok: true, url }
}
/** For a host whose own lines reach nothing but the open internet. It follows no address it is sent on to. */
export const postBy = (way: typeof fetch): Post => async (url, headers, body) => {
  const answer = await way(url.href, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(10_000) })
  void answer.body?.cancel().catch(() => {})
  return answer.status
}

/** What came, as names for a rule's words: `{who}`, and `{customer.name}` for what lies deeper. */
export function factsIn(given: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (value: unknown, name: string, deep: number) => {
    if (value === null || value === undefined || Object.keys(out).length >= MOST_FACTS) return
    if (typeof value !== 'object') { if (name) out[fold(name)] = String(value).slice(0, 2_000); return }
    if (deep < 3 && !Array.isArray(value)) for (const [key, one] of Object.entries(value)) walk(one, name ? `${name}.${key}` : key, deep + 1)
  }
  if (typeof given === 'string') return { words: given.slice(0, 2_000) }
  walk(given, '', 0)
  if (!out.words) out.words = out.message ?? out.text ?? out.event ?? JSON.stringify(given ?? '').slice(0, 300)
  return out
}

interface Waiting { id: string; action: string; on?: Fire['on']; rule: string; url: string; body: string; tries: number; /** Not before. */ next: number; at: number; /** In-flight lease deadline; past this time a crash left `effect.state='unknown'`. */ lease?: number }
export interface HooksOptions { keep: Pick<Keep, 'secrets' | 'beside'>; box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; post: Post; /** Our own address, which no message is sent to. */ own?: string; now?: () => number
  /** Something waits to go out. */ nudge?: () => void; /** Nothing leaves while it names a file (`hold.ts`). */ holds?: Holds }

export function openHooks({ keep, box, inTurn, post, own, now = () => Date.now(), nudge = () => {}, holds }: HooksOptions) {
  const { secrets } = keep, secretKey = (rule: string) => `hooksecret/${rule}`
  const rotateSecret = async (rule: string): Promise<string> => { const next = randomBytes(32).toString('hex'); await secrets.put(secretKey(rule), next); return next }
  const secretFor = async (rule: string): Promise<string> => (await secrets.get(secretKey(rule))) ?? rotateSecret(rule)
  const waiting = async (): Promise<Waiting[]> => (await secrets.list(LINE)).map(([, text]) => JSON.parse(text) as Waiting).sort((a, z) => a.at - z.at)

  /** On the rule's own page: one line for a message, however often it was tried. */
  const noted = (rule: string, entry: HookCall, went?: 'arrived' | 'given up') => inTurn(async () => {
    const one = box.one('rule', rule); if (!one) return
    const fails = went === 'arrived' ? 0 : (one.fails ?? 0) + (went === 'given up' ? 1 : 0), stops = went === 'given up' && fails >= STOP_AFTER && one.on
    box.quietly(() => {
      box.patch('rule', rule, { calls: [entry, ...(one.calls ?? []).filter((each) => each.id !== entry.id)].slice(0, LAST_CALLS), fails: stops ? 0 : fails, ...(stops ? { on: false } : {}) })
      if (stops) box.put('notice', { id: newId(), to: one.by, by: one.by, at: now(), via: rule, words: box.one('house', 'house')?.lang === 'vi' ? `Đã dừng một tự động hoá: địa chỉ ${new URL(entry.url!).host} không nhận ${STOP_AFTER} tin liên tiếp.` : `An automation was stopped: ${new URL(entry.url!).host} did not take ${STOP_AFTER} messages in a row.` })
    })
    await box.settled()
  })

  const intent = (one: Waiting, rule: Rule) => ({
    id: LINE + one.id, actor: rule.by, expires: one.at + 24 * 60 * MINUTE,
    digest: fingerprint([one.url, one.action, one.body, rule.when, rule.then, rule.since, authority(box, rule.by), one.on && box.one(one.on.of, one.on.id)]),
  })
  const staged = new Map<string, Waiting[]>()
  function prepare(rule: Rule, act: Extract<Act, { do: 'send' }>, fire: Pick<Fire, 'id' | 'facts' | 'on'>, words: string): Waiting | undefined {
    const at = now(), id = createHash('sha256').update(`${fire.id}/${act.id}`).digest('hex').slice(0, 32), to = readTarget(act.url, own)
    if (!to.ok) return
    const body = JSON.stringify({ id, rule: rule.id, event: fire.id, at, words, facts: fire.facts, ...(fire.on ? { on: fire.on } : {}) })
    return { id, action: act.id, on: fire.on, rule: rule.id, url: to.url.href, body, tries: 0, next: at, at }
  }
  function put(run: Run, one: Waiting) {
    const rule = box.one('rule', one.rule)
    if (!rule?.on) return
    const count = [...run("SELECT count(*) AS n FROM secrets WHERE key LIKE 'hookout/%' AND json_extract(value, '$.rule')=?", rule.id)][0]
    if (Number(count?.n) >= MOST_WAITING) throw new Error('Webhook queue full')
    if (bind(run, intent(one, rule))) run('INSERT INTO secrets(key,value) VALUES(?,?)', LINE + one.id, JSON.stringify(one))
  }
  async function line(rule: Rule, act: Extract<Act, { do: 'send' }>, fire: Pick<Fire, 'id' | 'facts' | 'on'>, words: string) {
    const one = prepare(rule, act, fire, words)
    if (!one) throw new Error('Invalid webhook address')
    await keep.beside(run => put(run, one))
    nudge()
  }
  // The rule engine emits synchronously. Its run and deliveries commit together.
  const stage: Sends = (rule, act, fire, words, runId = fire.id) => {
    const one = prepare(rule, act, fire, words)
    if (!one) throw new Error('Invalid webhook address')
    staged.set(runId, [...(staged.get(runId) ?? []), one])
  }
  function collect(step: Written[]) {
    const batch = step.flatMap(change => {
      if (change.of !== 'ran') return []
      const all = staged.get(change.item) ?? []
      staged.delete(change.item)
      return all
    })
    if (batch.length) return (run: Run) => { for (const one of batch) put(run, one) }
  }
  async function sendOne(one: Waiting): Promise<boolean> {
    const rule = box.one('rule', one.rule), tries = one.tries + 1
    // Switched off or taken away: what still waited stays here.
    if (!rule?.on) {
      await keep.beside(run => {
        finish(run, LINE + one.id, 'failed')
        run('DELETE FROM secrets WHERE key=?', LINE + one.id)
      })
      return false
    }
    const raw = JSON.stringify(one), effect = intent(one, rule)
    // A crash on the last try left effect.state='unknown' past its lease: give up without exceeding MAX_TRIES.
    if (one.lease !== undefined && one.lease <= now() && one.tries >= MAX_TRIES) {
      const givenUp = await keep.beside(run => {
        const queued = [...run('SELECT value FROM secrets WHERE key=?', effect.id)][0]
        if (queued?.value !== raw) return false
        finish(run, effect.id, 'failed')
        run('DELETE FROM secrets WHERE key=?', effect.id)
        return true
      })
      if (givenUp) await noted(one.rule, { id: one.id, dir: 'out', at: now(), ok: false, why: 'network', tries: one.tries, url: one.url }, 'given up')
      return false
    }
    let status: number | undefined, why = 'network'
    const secret = await secretFor(one.rule)
    const current = () => {
      const live = box.one('rule', one.rule)
      if (!live?.on || live.by !== effect.actor || !active(box, live.by) || now() >= effect.expires) return false
      if (one.on) {
        const subject = box.one(one.on.of, one.on.id)
        if (!subject || !sees(box, live.by, one.on.of, subject)) return false
      }
      const act = allActs(live.then).find(act => act.id === one.action && act.do === 'send')
      const target = act?.do === 'send' && readTarget(act.url, own)
      return !!target && target.ok && target.url.href === one.url && effect.digest === intent(one, live).digest
    }
    const claimed = await keep.beside(run => {
      const queued = [...run('SELECT value FROM secrets WHERE key=?', effect.id)][0]
      if (queued?.value !== raw || !current()) return false
      // A prior try whose lease ran out crashed between sending and writing down the end; re-arm so it can retry with the same delivery id.
      if (one.lease !== undefined && one.lease <= now()) finish(run, effect.id, 'ready')
      if (!claim(run, holds, box, effect, now())) return false
      const lease = now() + LEASE
      run('UPDATE secrets SET value=? WHERE key=?', JSON.stringify({ ...one, tries, next: lease, lease } satisfies Waiting), effect.id)
      return true
    })
    if (!claimed) return false
    let entered = false
    try {
      status = await transport(holds, current, () => {
        entered = true
        return post(new URL(one.url), {
          'content-type': 'application/json; charset=utf-8', [SIG_HEADER]: signHook(secret, one.body, now()),
          'x-hook-event': one.rule, 'x-hook-delivery': one.id,
        }, one.body)
      })
      why = status >= 300 && status < 400 ? 'redirect' : `http_${status}`
    } catch (error) {
      if (!entered) {
        await keep.beside(run => {
          const live = box.one('rule', one.rule)
          finish(run, effect.id, !live?.on ? 'failed' : 'ready')
          if (!live?.on) run('DELETE FROM secrets WHERE key=?', effect.id)
          else run('UPDATE secrets SET value=? WHERE key=?', raw, effect.id)
        })
        if (holds?.()) throw error
        return false
      }
      if (error instanceof NotThere) why = error.why === 'inside' ? 'inside' : 'network'
    }
    const ok = status !== undefined && status >= 200 && status < 300, entry: HookCall = { id: one.id, dir: 'out', at: now(), ok, ...(status ? { status } : {}), ...(ok ? {} : { why }), tries, url: one.url }
    // Told no (inside address, redirect, or clear 4xx), it is not asked again.
    // Too busy, broken, or no answer (network failure / timeout): try again up to MAX_TRIES.
    // With no answer we do not know whether the other side took it, so every try carries the same
    // x-hook-delivery header and body id; a receiver should drop a number it has already seen.
    const stillOn = !!box.one('rule', one.rule)?.on
    const later = !ok && stillOn && why !== 'inside' && why !== 'redirect' && (status === undefined || status >= 500 || status === 408 || status === 425 || status === 429) ? WAITS[tries - 1] : undefined
    await keep.beside(run => {
      finish(run, effect.id, ok ? 'confirmed' : later !== undefined ? 'ready' : 'failed')
      if (later === undefined) run('DELETE FROM secrets WHERE key=?', effect.id)
      else {
        const { lease: _lease, ...plain } = one
        run('UPDATE secrets SET value=? WHERE key=?', JSON.stringify({ ...plain, tries, next: now() + later } satisfies Waiting), effect.id)
      }
    })
    await noted(one.rule, later === undefined ? entry : { ...entry, next: now() + later }, ok ? 'arrived' : later === undefined ? 'given up' : undefined)
    return ok
  }
  /** Sends what is due. How many arrived. */
  async function look(signal?: AbortSignal): Promise<number> {
    mustGo(holds)
    const due = (await waiting()).filter((one) => one.next <= now()); let n = 0
    for (let at = 0; at < due.length && !signal?.aborted; at += AT_ONCE) n += (await Promise.all(due.slice(at, at + AT_ONCE).map(sendOne))).filter(Boolean).length
    return n
  }

  /** Something arrives at `/in/hook/<key>`. */
  async function receive(request: Request, key: string, bodyOf: (request: Request, most: number) => Promise<Uint8Array | null>, sends?: Sends): Promise<Response> {
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
    if (request.method !== 'POST') return json({ why: 'Method not allowed' }, 405)
    const rule = key.length >= 16 ? box.all('rule').find((one) => one.on && one.when.is === 'hook' && one.when.key === key) : undefined
    if (!rule || rule.when.is !== 'hook') return json({ why: 'Not found' }, 404)
    const bytes = await bodyOf(request, BODY_LIMIT); if (!bytes) return json({ why: 'Too large' }, 413)
    const raw = new TextDecoder().decode(bytes), sig = request.headers.get(SIG_HEADER), refuse = async (why: string, status: number, says: string) => { await noted(rule.id, { id: newId(), dir: 'in', at: now(), ok: false, status, why }); return json({ why: says }, status) }
    // Whoever signs is held to it, also where the address alone would do.
    if ((!rule.when.open || sig) && !verifyHook(await secretFor(rule.id), raw, sig, now())) return refuse('signature', 401, 'Invalid signature')
    let given: unknown = {}
    if (raw.trim()) try { given = /^application\/x-www-form-urlencoded/i.test(request.headers.get('content-type') ?? '') ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw) } catch { return refuse('json', 400, 'Invalid JSON') }
    const number = sig ?? NUMBERS.map((name) => request.headers.get(name)).find(Boolean), id = number ? createHash('sha256').update(number).digest('hex').slice(0, 32) : newId(), fire = `${rule.id}.in.${id}`
    if (box.one('ran', fire)) return json({ ok: true, id, again: true })
    const facts = factsIn(given)
    await inTurn(async () => { run(box, { rule, id: fire, facts }, undefined, sends); await box.settled() })
    await noted(rule.id, { id, dir: 'in', at: now(), ok: true, status: 200, names: Object.keys(facts).filter((name) => name.length <= 40).slice(0, 14) })
    return json({ ok: true, id })
  }
  return { secretFor, rotateSecret, line, stage, collect, look, receive }
}
export type Hooks = ReturnType<typeof openHooks>
