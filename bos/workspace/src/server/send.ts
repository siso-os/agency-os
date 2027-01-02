// origin: partner. One way out for every message to somebody outside. A message is written down first and claimed under a lease; whether it may
// go (its switch, their no, the night, how many went today, whether anybody still needs it) is asked when it is claimed and once more right
// before it leaves. Nothing holds the store while a service is asked. One that may have gone is looked for there, never sent again blind.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { DAY, dayAfter, dayIn, fromWall, HOUR, MINUTE, wall, wallOf, zoneOf } from '../base/clock.ts'
import { samePhone } from '../base/phones.ts'
import { newKey } from '../doors/keys.ts'
import { careOn, lastLook } from '../care/last.ts'
import { rulesOf, SEND_WAYS, type Sending, type SendRow, type SendRules, type SendWay, type SendWhy } from '../send/names.ts'
import { active, authority, bind, claim as claimEffect, fingerprint, finish, mailRevision, transport } from './effect.ts'
import { createHash } from 'node:crypto'
import { mustGo, type Holds } from './hold.ts'
import { afterSendIn, beforeSendIn, grantSendConsentIn, hasSendWall, observed, Refused, retryAt, revokeSendConsentIn, spread, type SendAsk, type SendResult } from './foundation.ts'
import { CARRY, type Parcel, type Went } from './carry.ts'
import { validZone } from './phone.ts'
import type { Keep, Run } from './sql.ts'
import type { Vault } from './vault.ts'

type Own = SendWay
export interface UserSendQuiet { from: string; until: string; zone?: string; digest?: boolean }
export interface Post { /** Said twice, it is one message. */ once: string; way: Own; to: string; head?: string; words: string; /** The same laid out, for a mail program that draws. */ html?: string; link?: Parcel['link']; buttons?: Parcel['buttons']; headers?: Record<string, string>; files?: Parcel['files']; kind: string; /** What it is about, by its id. */ about?: string; by: string
  /** It goes by itself: the night and the most for one address count. */ alone: boolean; /** After that nobody needs it. A day, where nothing is said. */ until?: number
  /** Explicit urgent override: bypasses quiet hours even when `alone` is true. */ urgent?: boolean
  /** Optional recipient person id, timezone, or quiet window overriding house defaults. */ person?: string; zone?: string; quiet?: { from: string; until: string } }
export interface Leaving { kind: string; about: string; once: string; way?: SendWay; /** What the service calls it. */ ref?: string; dest?: string; body?: string }
export interface Outlet { /** Nothing leaves while it names a file (`hold.ts`). */ holds?: Holds; keep: Pick<Keep, 'beside' | 'big' | 'writersOpen'>; box: Box; vault: Pick<Vault, 'get' | 'list'>; address?: string; fetch?: typeof fetch
  /** Does anybody still need it? */ wanted?: (one: Leaving) => boolean
  /** What is put together only when it leaves, so that a letter to thousands stands here once: its words, how it is laid out, and where they leave. Nothing where it stands here whole. */ made?: (one: Leaving) => Promise<Pick<Parcel, 'words' | 'html' | 'stop'> | undefined>
  /** It has gone. */ went?: (one: Leaving) => Promise<void> | void
  /** So many more wait for a person. */ needs?: (many: number) => Promise<void> | void
  /** Fired whenever the outbound queue or rules change (used to push reactive SSE updates). */ changed?: (reason: string) => void }
interface Row { id: string; once: string; way: Own; dest: string; kind: string; about: string; body: string; by: string; alone: number; at: number; until: number; state: SendRow['state']; next: number | null; holder: string | null; called: number | null; /** Since when it may be there already. */ doubt: number | null; tries: number; ended: number | null; why: SendWhy | null }
type Say = { go: true } | { drop: SendWhy } | { wait: SendWhy; next: number }

const LEASE = 5 * MINUTE, AGAIN = [MINUTE, 5 * MINUTE, 15 * MINUTE, HOUR], TRIES = 5, /** With no way out it is asked again this soon, for as long as the message is of use. */ BACK = 2 * MINUTE, AT_ONCE = 50, KEPT = 60 * DAY, /** So long a service may take to know what it has. */ SETTLES = 3 * MINUTE
/** A question to one of our own people, in a chat of theirs: it is no message to a customer. */
export const CARD = 'card'
const MAIL = /^[^\s@<>",;:]+@[^\s@<>",;:]+\.[^\s@<>",;:]+$/, PHONE = /^\+[1-9]\d{7,14}$/, HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const minutes = (hour: string) => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3))
/** When the night is over, or 0 when it is none. */
export function nightEnds(now: number, { from, until }: SendRules['quiet'], zone: string): number {
  const shown = wall(now, zone), at = Math.floor((shown % DAY) / MINUTE), a = minutes(from), z = minutes(until), day = dayIn(now, zone)
  if (a === z || !(a < z ? at >= a && at < z : at >= a || at < z)) return 0
  const endDay = a < z ? day : (at < z ? day : dayAfter(day))
  return fromWall(wallOf(endDay) + z * MINUTE, zone)
}

export async function openSend({ keep, box, vault, address, fetch: way = fetch, wanted = () => true, made, went, needs, holds, changed }: Outlet) {
  const me = newId(), base = address?.replace(/\/$/, ''), rows = (all: Iterable<Record<string, unknown>>) => [...all] as unknown as Row[]
  const readRules = (run: Run): SendRules => { for (const { value } of run("SELECT value FROM out_rules WHERE key = 'rules'")) { try { return rulesOf(JSON.parse(String(value))) } catch { return rulesOf({}) } } return rulesOf(undefined) }
  const readUserQuiet = (run: Run, personId: string): UserSendQuiet | null => {
    for (const { value } of run('SELECT value FROM out_rules WHERE key = ?', `quiet/${personId}`)) {
      try {
        const parsed = JSON.parse(String(value)) as Partial<UserSendQuiet>
        if (typeof parsed.from === 'string' && HHMM.test(parsed.from) && typeof parsed.until === 'string' && HHMM.test(parsed.until)) {
          const z = validZone(parsed.zone)
          return { from: parsed.from, until: parsed.until, ...(z ? { zone: z } : {}), ...(parsed.digest ? { digest: true } : {}) }
        }
      } catch { /* ignore corrupt entry */ }
    }
    return null
  }
  const recipientFor = (one: Pick<Row, 'way' | 'dest'>, meta?: { person?: string }) => {
    if (meta?.person) return box.one('person', meta.person)
    return box.all('person').find((p) => !p.left && ((one.way === 'email' && p.email && p.email.trim().toLowerCase() === one.dest) || (one.way !== 'email' && p.phone && samePhone(p.phone, one.dest))))
  }
  const quietFor = (run: Run, one: Row, rules: SendRules, meta: { urgent?: boolean; person?: string; zone?: string; quiet?: { from: string; until: string } }) => {
    const person = recipientFor(one, meta)
    const userPref = person ? readUserQuiet(run, person.id) : null
    const zone = validZone(userPref?.zone) ?? validZone(meta.zone) ?? validZone(person?.zone) ?? zoneOf(box)
    const window = userPref ? { from: userPref.from, until: userPref.until } : (meta.quiet && HHMM.test(meta.quiet.from) && HHMM.test(meta.quiet.until) ? meta.quiet : rules.quiet)
    return { zone, window, digest: Boolean(userPref?.digest), personId: person?.id }
  }
  let liveRules: SendRules = rulesOf(undefined)
  const liveStops = new Set<string>()
  const syncStop = (by: SendWay, dest: string, on: boolean) => { const key = `${by}:${dest}`; if (on) liveStops.add(key); else liveStops.delete(key) }
  type WallChannel = SendAsk['channel']
  const wallChannel = (way: SendWay): WallChannel | null => (way === 'email' || way === 'whatsapp' || way === 'zalo' || way === 'sms' ? way : null)
  const NON_HUMAN_APPROVER = /^(?:bot|agent|auto|system|cron|llm|ai|worker|daemon|scheduler)(?:[-_.\s].*)?$/i
  const wallApprover = () => {
    const owner = box.all('person').find((p) => !p.left && !p.agent && p.access === 'owner')
    const name = owner?.name?.trim() || owner?.id?.trim() || 'owner'
    return NON_HUMAN_APPROVER.test(name) ? 'owner' : name
  }
  const wallTenant = () => {
    const h = box.one('house', 'house')
    return { id: h?.id || 'house', brand: h?.name?.trim() || 'House', otherBrands: [] as readonly string[] }
  }
  const activeWallConsents = (run: Run, tenant: string, ch: WallChannel): string[] => {
    if (!hasSendWall()) return []
    return [...run(
      "SELECT id FROM foundation_send_consent WHERE tenant = ? AND channel = ? AND audience = 'client' AND recipient IS NULL AND revoked_at IS NULL",
      tenant, ch,
    )].map((row) => String(row.id)).filter(Boolean)
  }
  let consentsDirty = false
  const syncWallConsents = (run: Run, rules: SendRules, now: number) => {
    if (!hasSendWall()) { consentsDirty = false; return }
    const tenant = wallTenant().id
    if (keep.writersOpen?.() === false) {
      consentsDirty = SEND_WAYS.some((way) => {
        const ch = wallChannel(way)
        if (!ch) return false
        const existing = activeWallConsents(run, tenant, ch)
        return rules.on[way] === true ? existing.length === 0 : existing.length > 0
      })
      return
    }
    consentsDirty = false
    const approver = wallApprover()
    for (const way of SEND_WAYS) {
      const ch = wallChannel(way)
      if (!ch) continue
      const existing = activeWallConsents(run, tenant, ch)
      if (rules.on[way] === true) {
        if (!existing.length) {
          grantSendConsentIn(run, { approver, tenant, channel: ch, audience: 'client', firstContact: true, emergency: true }, now)
        }
      } else {
        for (const id of existing) revokeSendConsentIn(run, id, now)
      }
    }
  }
  const ensureWallConsentsSynced = (run: Run, now: number) => {
    if (consentsDirty && keep.writersOpen?.() !== false) syncWallConsents(run, readRules(run), now)
  }
  const recordWallReceipt = (run: Run, one: Row, status: SendResult, providerId: string | undefined, now: number) => {
    const ch = wallChannel(one.way)
    const theirs = one.way !== 'telegram' && one.kind !== 'try' && one.kind !== CARD
    if (!ch || !theirs) return
    try {
      afterSendIn(keep, run, one.id, status, providerId, now)
    } catch (error) {
      if (error instanceof Refused && error.reasons.includes('receipt/never-allowed')) return
      throw error
    }
  }
  await keep.beside((run) => {
    liveRules = readRules(run)
    syncWallConsents(run, liveRules, Date.now())
    for (const one of run('SELECT way, dest FROM out_to WHERE stop IS NOT NULL')) liveStops.add(`${String(one.way)}:${String(one.dest)}`)
  })
  const house = () => box.one('house', 'house')!, begins = (now: number) => fromWall(wallOf(dayIn(now, zoneOf(box))), zoneOf(box))
  function intent(one: Row) {
    const { id, once, way, dest, kind, about, body, by, until } = one
    const turn = kind === 'inbox' && box.one('turn', about)
    const subject = turn ? mailRevision(box, turn)?.digest
      : kind === 'chase' || kind === 'repeat' ? box.one('bill', about)
      : kind === 'order' ? box.one('order', about)
      : ['held', 'late', 'remind'].includes(kind) ? box.one('visit', about) : undefined
    return { id: 'send/' + id, actor: by, expires: until, digest: fingerprint([once, way, dest, kind, about, body, subject, authority(box, by)]) }
  }
  const held = (by: string) => { const one = box.one('person', by); return !!one?.agent && (!!house().still || !!one.off) }
  /** They said so on the page every mail leads to, to the service, or in a talk with us. */
  const stopped = (run: Run, by: SendWay, dest: string) => [...run('SELECT 1 FROM out_to WHERE way = ? AND dest = ? AND stop IS NOT NULL', by, dest)].length > 0
    || box.all('thread').some(({ stop, who }) => stop && ((who.phone && by !== 'email' && samePhone(who.phone, dest)) || (by === 'email' && who.handle?.toLowerCase() === dest)))
  const count = (run: Run, sql: string, ...given: (string | number)[]) => Number([...run(`SELECT COUNT(*) AS n FROM out WHERE ${sql}`, ...given)][0]?.n ?? 0)
  const WENT = "called >= ? AND state IN ('going', 'sent', 'unsure') AND id <> ?"
  function may(run: Run, one: Row, now: number): Say {
    const rules = readRules(run), houseZone = zoneOf(box), theirs = one.way !== 'telegram' && one.kind !== 'try' && one.kind !== CARD
    const meta = JSON.parse(one.body) as Partial<Parcel> & { urgent?: boolean; person?: string; zone?: string; quiet?: { from: string; until: string } }
    const { zone, window } = quietFor(run, one, rules, meta)
    const morning = () => { const next = fromWall(wallOf(dayAfter(dayIn(now, zone))), zone); return one.alone && !meta.urgent ? nightEnds(next, window, zone) || next : next }
    if (one.until <= now) return { drop: 'late' }
    if (stopped(run, one.way, one.dest)) return { drop: 'stopped' }
    if (!wanted(one)) return { drop: 'done' }
    // What goes to somebody outside is looked at like an answer in a talk (`care/last.ts`).
    if (theirs && careOn(house())) { const { words = '', head = '' } = meta; if (lastLook(`${head}\n${words}`, { guards: box.all('guard') }).verdict === 'stop') return { drop: 'private' } }
    if (rules.on[one.way] !== true) return { wait: 'off', next: now + HOUR }
    if (held(one.by)) return { wait: 'still', next: now + 5 * MINUTE }
    const night = theirs && one.alone && !meta.urgent ? nightEnds(now, window, zone) : 0
    if (night) return { wait: 'quiet', next: night }
    if (count(run, `way = ? AND ${WENT}`, one.way, begins(now), one.id) >= rules.day[one.way]) return { wait: 'day', next: morning() }
    if (theirs && one.alone && count(run, `way = ? AND dest = ? AND ${WENT}`, one.way, one.dest, begins(now), one.id) >= rules.each) return { wait: 'each', next: morning() }
    void houseZone
    return { go: true }
  }
  const settle = (run: Run, one: Row, said: Exclude<Say, { go: true }>, now: number) => ('drop' in said
    ? run("UPDATE out SET state = 'dropped', why = ?, ended = ?, next = NULL, lease = 0 WHERE id = ?", said.drop, now, one.id)
    : run("UPDATE out SET state = 'waits', why = ?, next = ?, lease = 0 WHERE id = ?", said.wait, said.next, one.id))
  /** The next one that may go, and nobody else has it from here on. After a long break an order and a code somebody waits for go before all else. */
  const claim = (now: number) => keep.beside((run): Row | null => {
    for (const one of rows(run("SELECT * FROM out WHERE state = 'waits' AND next <= ? ORDER BY CASE WHEN kind IN ('code', 'order', 'join') THEN 0 ELSE 1 END, next, at, id LIMIT 200", now))) {
      const said = may(run, one, now)
      if (!('go' in said)) { settle(run, one, said, now); continue }
      run("UPDATE out SET state = 'going', lease = ?, holder = ?, called = NULL WHERE id = ?", now + LEASE, me, one.id)
      return one
    }
    return null
  })
  /** Asked again as the last thing before it leaves; from here on it may have gone. */
  const leaves = (one: Row, now: number, ready: Parcel) => keep.beside((run) => {
    const row = rows(run("SELECT * FROM out WHERE id = ? AND state = 'going' AND holder = ?", one.id, me))[0]
    if (!row) return false
    if (holds?.()) { settle(run, one, { wait: 'still', next: now }, now); return false }
    const said = may(run, one, now)
    if (!('go' in said)) { settle(run, one, said, now); return false }
    // It waited so long that the service has forgotten the name it may have had it under.
    if (one.doubt && CARRY[one.way].once && now - one.doubt > CARRY[one.way].once!) { run("UPDATE out SET state = 'unsure', why = 'unsure', next = NULL, lease = 0 WHERE id = ?", one.id); return null }
    const effect = intent(one)
    if (effect.digest !== intent(row).digest || !claimEffect(run, holds, box, effect, now)) {
      settle(run, one, { drop: 'done' }, now)
      return false
    }
    const ch = wallChannel(one.way), theirs = one.way !== 'telegram' && one.kind !== 'try' && one.kind !== CARD
    if (ch && theirs) {
      ensureWallConsentsSynced(run, now)
      const rules = readRules(run)
      const meta = JSON.parse(one.body) as Partial<Parcel> & { urgent?: boolean; person?: string; zone?: string; quiet?: { from: string; until: string } }
      const { zone } = quietFor(run, one, rules, meta)
      const actor = box.one('person', one.by)
      try {
        beforeSendIn(keep, run, {
          id: one.id,
          channel: ch,
          audience: 'client',
          criticality: one.kind === 'code' || one.kind === 'order' || one.kind === 'join' ? 'critical' : one.alone ? 'bulk' : 'transactional',
          recipient: one.dest,
          timeZone: zone,
          ...(ready.head ? { subject: ready.head } : {}),
          body: ready.words,
          ...(actor?.agent ? { sender: one.by } : {}),
          firstContact: true,
          emergency: true,
          tenant: wallTenant(),
        }, now)
      } catch (error) {
        if (error instanceof Refused) {
          finish(run, effect.id, 'failed')
          if (error.reasons.includes('send/already-sent')) settle(run, one, { drop: 'done' }, now)
          else if (error.reasons.some((r) => r === 'send/no-consent' || r === 'send/no-consent-first-contact')) settle(run, one, { wait: 'off', next: now + HOUR }, now)
          else settle(run, one, { drop: 'private' }, now)
          return false
        }
        throw error
      }
    }
    run('UPDATE out SET called = ?, tries = tries + 1 WHERE id = ?', now, one.id)
    return effect
  })
  const close = (one: Row, said: Went, now: number) => keep.beside((run): 'sent' | 'needs' | '' => {
    const mine = "WHERE id = ? AND holder = ? AND state IN ('going', 'unsure')", there = rows(run(`SELECT * FROM out ${mine}`, one.id, me))[0]
    if (!there) return ''
    if (!('unsure' in said)) finish(run, 'send/' + one.id, 'ref' in said ? 'confirmed' : 'later' in said ? 'ready' : 'failed')
    if ('ref' in said) { recordWallReceipt(run, one, 'sent', said.ref || one.id, now); run(`UPDATE out SET state = 'sent', ended = ?, ref = ?, why = NULL, next = NULL, lease = 0 ${mine}`, now, said.ref, one.id, me); return 'sent' }
    if ('unsure' in said) { const look = !!CARRY[one.way].has || !!CARRY[one.way].once; run(`UPDATE out SET state = 'unsure', why = 'unsure', doubt = COALESCE(doubt, called), next = ?, lease = 0 ${mine}`, look ? now + SETTLES : null, one.id, me); return look ? '' : 'needs' }
    recordWallReceipt(run, one, 'failed', undefined, now)
    // It never left, so it was no try, however often.
    if ('later' in said && said.later === 'away') { run(`UPDATE out SET state = 'waits', called = NULL, tries = MAX(0, tries - 1), why = 'away', next = ?, lease = 0 ${mine}`, now + spread(BACK), one.id, me); return '' }
    if ('later' in said && there.tries < TRIES) { run(`UPDATE out SET state = 'waits', called = NULL, why = ?, next = ?, lease = 0 ${mine}`, said.later, now + spread(AGAIN[Math.min(there.tries, AGAIN.length) - 1]!), one.id, me); return '' }
    if ('no' in said && said.stops) { run('UPDATE out_to SET stop = ? WHERE way = ? AND dest = ?', now, one.way, one.dest); syncStop(one.way, one.dest, true) }
    run(`UPDATE out SET state = ?, why = ?, ended = ?, next = NULL, lease = 0 ${mine}`, 'no' in said && said.stops ? 'dropped' : 'failed', 'later' in said ? said.later : said.stops ? 'stopped' : 'refused', now, one.id, me)
    return 'no' in said && said.stops ? '' : 'needs'
  })
  async function parcel(one: Row): Promise<Parcel> {
    const key = await keep.beside((run) => String([...run('SELECT key FROM out_to WHERE way = ? AND dest = ?', one.way, one.dest)][0]?.key ?? '')), stop = base && key && one.way === 'email' && one.kind !== 'try' && one.kind !== 'inbox' && one.kind !== 'join' ? `${base}/o/no/${key}` : undefined, vi = house().lang === 'vi'
    const own = await made?.(one), { words, html, head, link, buttons, headers, files } = { ...(JSON.parse(one.body) as Pick<Parcel, 'words' | 'html' | 'head' | 'link' | 'buttons' | 'headers' | 'files'>), ...own }
    return { id: one.id, to: one.dest, words: stop && !own ? `${words}\n\n--\n${vi ? 'Không muốn nhận những thư này nữa' : 'No more of these'}: ${stop}` : words, house: house().name, ...(head ? { head } : {}), ...(link ? { link } : {}), ...(buttons ? { buttons } : {}), ...(headers ? { headers } : {}), ...(files?.length ? { files } : {}), ...(html ? { html } : {}), ...(own?.stop ?? stop ? { stop: own?.stop ?? stop! } : {}) }
  }
  /** One that may have gone: asked about where that can be done, and a person's to decide where not. */
  async function lookFor(one: Row, now: number): Promise<'sent' | 'needs' | ''> {
    const carry = CARRY[one.way], values = await vault.get(one.way), since = one.doubt ?? one.called ?? one.at
    const rests = (next: number | null) => keep.beside((run) => { run("UPDATE out SET next = ? WHERE id = ? AND state = 'unsure'", next, one.id) }), back = () => keep.beside((run) => { finish(run, 'send/' + one.id, 'ready'); recordWallReceipt(run, one, 'failed', undefined, now); run("UPDATE out SET state = 'waits', called = NULL, next = ? WHERE id = ? AND state = 'unsure'", now, one.id) })
    if (now - since > (carry.once ?? DAY) || one.tries >= TRIES * 2 || (!carry.once && !carry.has)) { await rests(null); return 'needs' }
    if (!values) { await rests(now + HOUR); return '' }
    if (carry.once) { await back(); return '' }
    const found = await carry.has!(await parcel(one), values, since, (url, init) => transport(holds, () => active(box, one.by), () => way(url, init)))
    if (found === 'unsure') { await rests(now + 15 * MINUTE); return '' }
    if (found === 'no') { await back(); return '' }
    await keep.beside((run) => { finish(run, 'send/' + one.id, 'confirmed'); recordWallReceipt(run, one, 'sent', found.ref || one.id, now); run("UPDATE out SET state = 'sent', ended = ?, ref = ?, why = NULL, next = NULL WHERE id = ? AND state = 'unsure'", now, found.ref, one.id) })
    return 'sent'
  }

  async function add({ once, way: by, to, head, words, html, link, buttons, headers, files, kind, about = '', by: who, alone, until, urgent, person, zone, quiet }: Post, now = Date.now()): Promise<{ id: string } | { not: 'twice' | 'address' | 'stopped' }> {
    const dest = by === 'email' ? to.trim().toLowerCase() : to.trim()
    if (by === 'email' ? dest.length > 254 || !MAIL.test(dest) : by === 'sms' ? !PHONE.test(dest) : false) return { not: 'address' }
    const result = await keep.beside((run): { id: string } | { not: 'twice' | 'stopped' } => {
      ensureWallConsentsSynced(run, now)
      if (stopped(run, by, dest)) return { not: 'stopped' }
      if ([...run('SELECT 1 FROM out WHERE once = ?', once)].length) return { not: 'twice' }
      const turn = kind === 'inbox' ? box.one('turn', about) : undefined
      const staged = turn && mailRevision(box, turn)
      if (kind === 'inbox' && (!staged || staged.actor !== who || staged.once !== once || staged.dest !== dest
        || turn?.words !== words || by !== 'email' || staged.expires <= now)) return { not: 'stopped' }
      const id = newId(), last = Number([...run("SELECT MAX(at) AS last FROM out WHERE state = 'waits'")][0]?.last ?? 0)
      // Of two put in line in one moment the second counts as a thousandth later, so they go in the order they came.
      run('INSERT INTO out (id, once, way, dest, kind, about, body, by, alone, at, until, state, next) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, once, by, dest, kind, about, JSON.stringify({ words, ...(html ? { html } : {}), ...(head ? { head } : {}), ...(link ? { link } : {}), ...(buttons ? { buttons } : {}), ...(headers ? { headers } : {}), ...(files?.length ? { files } : {}), ...(urgent ? { urgent: true } : {}), ...(person ? { person } : {}), ...(zone ? { zone } : {}), ...(quiet ? { quiet } : {}) }), who, alone ? 1 : 0, Math.max(now, last + 1), staged?.expires ?? until ?? now + DAY, 'waits', now)
      const effect = intent(rows(run('SELECT * FROM out WHERE id = ?', id))[0]!)
      if (staged) {
        const bound = [...run("UPDATE effect SET id=?,digest=?,state='ready' WHERE id=? AND digest=? AND actor=? AND expires=? AND state='staged' RETURNING id",
          effect.id, effect.digest, staged.id, staged.digest, who, staged.expires)]
        if (!bound.length) {
          run('DELETE FROM out WHERE id=?', id)
          return { not: 'stopped' }
        }
      } else if (!bind(run, effect)) throw new Error('Duplicate message intent')
      run('INSERT INTO out_to (way, dest, key, at) VALUES (?, ?, ?, ?) ON CONFLICT (way, dest) DO UPDATE SET at = excluded.at', by, dest, newKey(), now)
      return { id }
    })
    if ('id' in result) changed?.('add')
    return result
  }
  /** What is due goes, one after the other. Gives how many went. */
  async function look(clock: () => number = Date.now, signal?: AbortSignal): Promise<number> {
    mustGo(holds)
    let sent = 0, need = 0
    const note = async (one: Row & { ref?: string }, how: 'sent' | 'needs' | '') => { if (how === 'sent') { sent += 1; await went?.(one) } else if (how === 'needs') need += 1 }
    // Whoever had these is gone. One that had not been handed over is simply due; of the others nobody knows.
    await keep.beside((run) => { const now = clock(); ensureWallConsentsSynced(run, now); run("UPDATE out SET state = CASE WHEN called IS NULL THEN 'waits' ELSE 'unsure' END, why = CASE WHEN called IS NULL THEN why ELSE 'unsure' END, doubt = COALESCE(doubt, called), next = ?, lease = 0 WHERE state = 'going' AND lease < ?", now, now); run('DELETE FROM out WHERE ended < ?', now - KEPT); run('DELETE FROM out_to WHERE stop IS NULL AND at < ?', now - 400 * DAY) })
    for (const one of await keep.beside((run) => rows(run("SELECT * FROM out WHERE state = 'unsure' AND next <= ? ORDER BY next LIMIT ?", clock(), AT_ONCE)))) { if (signal?.aborted) break; await note(one, await lookFor(one, clock())) }
    // It waited for the internet until it was of no use any more: a person hears of that one.
    need += await keep.beside((run) => { const now = clock(); return [...run("UPDATE out SET state = CASE WHEN doubt IS NULL THEN 'failed' ELSE 'unsure' END, why = CASE WHEN doubt IS NULL THEN 'late' ELSE 'unsure' END, ended = CASE WHEN doubt IS NULL THEN ? END, next = NULL, lease = 0 WHERE state = 'waits' AND why = 'away' AND until <= ? RETURNING id", now, now)].length })
    const shut = new Set<Own>()
    for (let n = 0; n < AT_ONCE && !signal?.aborted && !holds?.(); n += 1) {
      const one = await claim(clock())
      if (!one) break
      // One of them found no way out, so the others of that way do not all ask again.
      if (shut.has(one.way)) { await keep.beside((run) => settle(run, one, { wait: 'away', next: clock() + spread(BACK) }, clock())); continue }
      const values = await vault.get(one.way), ready = values && await parcel(one)
      if (!ready) { await keep.beside((run) => { settle(run, one, { wait: 'keys', next: clock() + HOUR }, clock()) }); continue }
      const service = one.way === 'email' || one.way === 'whatsapp' ? one.way : undefined
      const wait = service && await retryAt(keep, service, one.tries > 0, clock())
      if (wait) {
        await keep.beside(run => settle(run, one, { wait: one.why === 'away' ? 'away' : 'busy', next: wait + spread(1000) }, clock()))
        continue
      }
      const off = await leaves(one, clock(), ready)
      if (!off) { if (off === null) need += 1; continue }
      let said: Went
      try { said = await CARRY[one.way].send(ready, values, (url, init) => transport(holds,
        () => clock() < off.expires && active(box, off.actor) && intent(one).digest === off.digest && wanted(one), () => service ? observed(keep, service, () => way(url, init), clock) : way(url, init))) } catch { said = { unsure: true } }
      if ('later' in said && said.later === 'away') shut.add(one.way)
      const how = await close(one, said, clock())
      await note('ref' in said ? { ...one, ref: said.ref } : one, how)
    }
    if (need) await needs?.(need)
    if (sent || need) changed?.('look')
    return sent
  }

  const shown = ({ id, way: by, kind, dest, state, at, ended, next, why, tries }: Row): SendRow => ({ id, way: by, kind, to: by === 'telegram' || kind === CARD ? '' : dest, state, at: Number(at), tries: Number(tries), ...(ended ? { went: Number(ended) } : {}), ...(next && state === 'waits' ? { next: Number(next) } : {}), ...(why ? { why } : {}) })
  // Bind consent to this restore and to the complete queue the owner reviewed.
  function recovery(run: Run): Sending['recovery'] {
    const id = holds?.review?.()
    if (!id) return undefined
    const pending = rows(run("SELECT * FROM out WHERE state IN ('waits','going') OR (state='unsure' AND next IS NOT NULL) ORDER BY id"))
    const work = [...run("SELECT key,value FROM secrets WHERE key LIKE 'hookout/%' ORDER BY key")]
    const hooks = work.map(row => {
      const { url, at } = JSON.parse(String(row.value))
      return { host: new URL(url).host, at: Number(at) }
    })
    const cards = (keep.big
      ? keep.big.queryWhere('payment', "json_extract(value, '$.dir') = 'back' AND json_extract(value, '$.way') = 'card' AND COALESCE(json_extract(value, '$.at'), 0) > ?", Date.now() - 7 * DAY)
      : box.all('payment')
    ).filter(one => one.dir === 'back' && one.way === 'card' && !one.turns && !one.key?.startsWith('stripe-') && Date.now() - one.at < 7 * DAY)
    const refunds = cards.map(one => ({ order: one.order ?? one.id, at: one.at }))
    const token = createHash('sha256').update(JSON.stringify([id, pending, work, cards])).digest('base64url')
    return { token, messages: pending.map(shown), hooks, refunds }
  }
  const NEEDS = "(state = 'failed' OR (state = 'unsure' AND next IS NULL))"
  const talks = (now: number) => { const from = begins(now); return box.all('turn').filter((one) => one.way === 'out' && one.at >= from && one.state !== 'failed' && box.one('thread', one.thread)?.wire === 'whatsapp').length }
  return {
    add, look,
    resume: async (token: string) => {
      const ok = await keep.beside(run => {
        const id = holds?.review?.()
        return !!id && recovery(run)?.token === token && !!holds?.release?.(id)
      })
      if (ok) changed?.('resume')
      return ok
    },
    rules: () => keep.beside(readRules),
    /** Read per-user quiet-hours override (if configured). */
    getUserQuiet: (person: string) => keep.beside((run) => readUserQuiet(run, person)),
    /** Set or clear a per-user quiet-hours window & timezone override (re-schedules waiting quiet messages). */
    async setUserQuiet(person: string, next: UserSendQuiet | null, now = Date.now()) {
      await keep.beside((run) => {
        if (!next) run('DELETE FROM out_rules WHERE key = ?', `quiet/${person}`)
        else {
          const z = validZone(next.zone)
          const clean: UserSendQuiet = { from: HHMM.test(next.from) ? next.from : '22:00', until: HHMM.test(next.until) ? next.until : '07:00', ...(z ? { zone: z } : {}), ...(next.digest ? { digest: true } : {}) }
          run('INSERT INTO out_rules (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `quiet/${person}`, JSON.stringify(clean))
        }
        run("UPDATE out SET next = ? WHERE state = 'waits' AND why = 'quiet'", now)
      })
      changed?.('quiet')
    },
    /** Return messages currently held in quiet hours (optionally filtered to a recipient email/phone). */
    queuedQuiet: (dest?: string) => keep.beside((run) => {
      const list = dest ? rows(run("SELECT * FROM out WHERE state = 'waits' AND why = 'quiet' AND dest = ? ORDER BY at", dest.trim().toLowerCase())) : rows(run("SELECT * FROM out WHERE state = 'waits' AND why = 'quiet' ORDER BY at"))
      return list.map(shown)
    }),
    /** They came back by themselves, so their no of before is over. */
    welcome: async (by: SendWay, dest: string) => { await keep.beside((run) => { run('UPDATE out_to SET stop = NULL WHERE way = ? AND dest = ?', by, dest); syncStop(by, dest, false) }); changed?.('welcome') },
    /** When it was last switched on. */
    /** How many may go by this way in a day, and how many more today after all that went or wait. */
    room: (by: SendWay, now = Date.now()) => keep.beside((run) => { const day = readRules(run).day[by]; return { day, left: Math.max(0, day - count(run, "way = ? AND (state = 'waits' OR (called >= ? AND state IN ('going', 'sent', 'unsure')))", by, begins(now))) } }),
    /** Of all that are about one thing: how many went, and how many still wait. */
    tally: (kind: string, about: string) => keep.beside((run) => ({ gone: count(run, "kind = ? AND substr(about, 1, ?) = ? AND state IN ('sent', 'unsure')", kind, about.length, about), waits: count(run, "kind = ? AND substr(about, 1, ?) = ? AND state IN ('waits', 'going')", kind, about.length, about) })),
    since: (by: SendWay) => keep.beside((run) => Number([...run('SELECT value FROM out_rules WHERE key = ?', `since/${by}`)][0]?.value ?? 0)),
    async setRules(next: SendRules, now = Date.now()) { await keep.beside((run) => { const { on } = readRules(run); for (const by of SEND_WAYS) if (next.on[by] === true && on[by] !== true) run('INSERT INTO out_rules (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `since/${by}`, String(now)); run("INSERT INTO out_rules (key, value) VALUES ('rules', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(next)); syncWallConsents(run, next, now); run("UPDATE out SET next = ? WHERE state = 'waits' AND why IN ('off', 'quiet', 'day', 'each')", now); liveRules = next }); changed?.('rules') },
    /** Whether this way is open, for a page that cannot wait to ask. */
    leaves: (by: SendWay) => liveRules.on[by] === true,
    /** Synchronous quiet-hours check for automations resuming after a wait. */
    quietEnd: (now = Date.now(), zone?: string, window?: SendRules['quiet']) => nightEnds(now, window ?? liveRules.quiet, validZone(zone) ?? zoneOf(box)),
    /** Synchronous stop-list check against both `out_to` and threads in the box. */
    isStopped: ({ thread, phone, email, row }: { thread?: string; phone?: string; email?: string; row?: string }) => {
      if (thread && box.one('thread', thread)?.stop) return true
      const mail = email?.trim().toLowerCase()
      if (mail && liveStops.has(`email:${mail}`)) return true
      if (phone) for (const key of liveStops) { const colon = key.indexOf(':'), way = key.slice(0, colon), dest = key.slice(colon + 1); if (way !== 'email' && samePhone(dest, phone)) return true }
      return box.all('thread').some((one) => one.stop && ((row && one.row === row) || (phone && one.who.phone && samePhone(one.who.phone, phone)) || (mail && one.who.handle?.toLowerCase() === mail)))
    },
    /** For the talks on WhatsApp, which have a line of their own: asked right before one leaves. `alone`: nobody pressed for it. */
    talk: ({ by, alone, answers }: { by: string; alone: boolean; /** They wrote to us just now. */ answers: boolean }, now = Date.now()) => keep.beside((run): 'go' | 'off' | 'still' | 'later' => {
      if (holds?.()) return 'later'
      const rules = readRules(run)
      return rules.on.whatsapp !== true ? 'off' : held(by) ? 'still' : alone && !answers && (nightEnds(now, rules.quiet, zoneOf(box)) || talks(now) > rules.day.whatsapp) ? 'later' : 'go'
    }),
    night: async (now = Date.now()) => !!nightEnds(now, (await keep.beside(readRules)).quiet, zoneOf(box)),
    /** A person decides. Sending again is a yes to it coming twice, so it gets a new name there. */
    decide: async (id: string, does: 'again' | 'drop', now = Date.now()) => {
      const next = await keep.beside((run): SendRow | null => {
        const one = rows(run(`SELECT * FROM out WHERE id = ? AND (${NEEDS} OR state = 'waits')`, id))[0]
        if (!one || (does === 'again' && one.state === 'waits')) return null
        if (does === 'drop') run("UPDATE out SET state = 'dropped', why = 'hand', ended = ?, next = NULL WHERE id = ?", now, id)
        else run("UPDATE out SET id = ?, state = 'waits', called = NULL, doubt = NULL, tries = 0, alone = 0, why = NULL, ended = NULL, next = ?, until = ? WHERE id = ?", newId(), now, Math.max(Number(one.until), now + HOUR), id)
        const updated = rows(run('SELECT * FROM out WHERE once = ?', one.once))[0]!
        if (does === 'again') bind(run, intent(updated))
        return shown(updated)
      })
      if (next) changed?.(does)
      return next
    },
    async list(whatsapp: boolean, now = Date.now()): Promise<Sending> {
      const joined = await vault.list(), field = (id: string) => joined.find((one) => one.id === id)?.fields.find((each) => each.id === 'from')?.says
      return keep.beside((run) => ({
        recovery: recovery(run), rules: readRules(run),
        ways: SEND_WAYS.map((id) => { const from = field(id); return { id, joined: id === 'whatsapp' ? whatsapp : !!joined.find((one) => one.id === id)?.on, ...(from ? { from } : {}), today: id === 'whatsapp' ? talks(now) : count(run, `way = ? AND ${WENT}`, id, begins(now), '') } }),
        waits: count(run, "state IN ('waits', 'going') OR (state = 'unsure' AND next IS NOT NULL)"),
        needs: rows(run(`SELECT * FROM out WHERE ${NEEDS} ORDER BY at DESC LIMIT 50`)).map(shown),
        last: rows(run(`SELECT * FROM out WHERE NOT ${NEEDS} ORDER BY COALESCE(ended, at) DESC LIMIT 30`)).map(shown),
        stopped: Number([...run('SELECT COUNT(*) AS n FROM out_to WHERE stop IS NOT NULL')][0]?.n ?? 0),
      }))
    },
    /** The page every mail leads to. Null: there is no such page. */
    asked: (key: string) => keep.beside((run) => { const one = [...run('SELECT stop FROM out_to WHERE key = ?', key)][0]; return one ? { stopped: one.stop !== null } : null }),
    stop: async (key: string, on: boolean, now = Date.now()) => {
      await keep.beside((run) => {
        run('UPDATE out_to SET stop = ? WHERE key = ?', on ? now : null, key)
        for (const row of run('SELECT way, dest FROM out_to WHERE key = ?', key)) syncStop(String(row.way) as SendWay, String(row.dest), on)
      })
      changed?.('stop')
    },
  }
}
export type Send = Awaited<ReturnType<typeof openSend>>
