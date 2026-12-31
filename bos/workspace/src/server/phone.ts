// origin: workspace. A few words to somebody's phone when something waits for them there and they are not looking. What waits is what
// Home shows (`asks.ts`), so a yes on the lock screen does what the button does. Whoever has it open before them is not told twice.
import { asksOf, countFor } from '../asks.ts'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { hrefOf, nameOf } from '../base/links.ts'
import type { Change, Message, Notice, Phone, PhoneWants } from '../base/model.ts'
import { to } from '../base/words.ts'
import { DAY, MINUTE, dayAfter, dayIn, fromWall, wall, wallOf } from '../calendar/times.ts'
import { wholeOf } from '../chat/told.ts'
import type { Ask } from '../modules.tsx'
import { namesOut } from '../talk/draft.ts'
import { isQuiet } from '../talk/rooms.ts'
import type { Keep } from './sql.ts'
import { makeKeys, readLine, send, type Keys, type Line } from './push.ts'

/** What a phone is sent (`worker.ts` shows it). `yes` and `no` are what stands on its two buttons. */
export interface Told { id: string; /** Of all that its yes is said to, as it stood when this was sent: a press on anything else does nothing. */ mark?: string; title: string; body?: string; href: string; tag?: string; yes?: string; no?: string; /** Pressed anywhere, it is a yes too: it was seen. */ taps?: true; /** The figure on the icon. */ many: number; icon?: string; badge?: string; silent?: boolean; at: number; /** What it says when it is answered, and when that did not go through. */ says: { done: string; not: string } }
/** Per-user quiet hours window and digest delivery preference. */
export interface UserQuiet {
  /** Start of quiet hours in 24h HH:MM (e.g. "22:00"). Equal to `until` disables quiet hours. */
  from: string
  /** End of quiet hours in 24h HH:MM (e.g. "07:00"). */
  until: string
  /** Optional IANA timezone overriding both `person.zone` and `house.zone`. */
  zone?: string
  /** Hold non-urgent alerts during quiet hours and deliver them together as a digest when quiet hours end. */
  digest?: boolean
}
/** A non-urgent alert held during quiet hours for digest delivery. */
export interface DigestItem { id: string; title: string; body?: string; href: string; tag?: string; at: number; deliverAt: number }
/** Evaluated quiet-hours state for a specific user and instant. */
export interface QuietDecision {
  quiet: boolean
  zone: string
  window: { from: string; until: string }
  endsAt: number
  action: 'deliver' | 'silent' | 'digest'
}
interface Kept { id: string; person: string; line: Line; where: string; at: number; /** Signed out there, and it hears nothing more. */ session?: string; wants: PhoneWants }

const WANTS: PhoneWants = { asks: true, words: true, night: true }
const DEFAULT_QUIET_WINDOW = { from: '22:00', until: '07:00' }
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const zoneCache = new Map<string, boolean>()

/** Return `zone` if it is a valid IANA timezone identifier, otherwise `undefined`. */
export function validZone(zone: unknown): string | undefined {
  if (typeof zone !== 'string') return undefined
  const trimmed = zone.trim()
  if (!trimmed) return undefined
  const cached = zoneCache.get(trimmed)
  if (cached !== undefined) return cached ? trimmed : undefined
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed })
    if (zoneCache.size >= 128) zoneCache.clear()
    zoneCache.set(trimmed, true)
    return trimmed
  } catch {
    if (zoneCache.size >= 128) zoneCache.clear()
    zoneCache.set(trimmed, false)
    return undefined
  }
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))

/** Evaluate quiet hours in the user's effective timezone (user quiet zone -> person.zone -> house.zone). */
export function evaluateQuietHours(now: number, opts: {
  userQuiet?: Partial<UserQuiet>
  personZone?: string
  houseZone?: string
  houseQuiet?: { from: string; until: string }
  urgent?: boolean
  override?: boolean
}): QuietDecision {
  const zone = validZone(opts.userQuiet?.zone) ?? validZone(opts.personZone) ?? validZone(opts.houseZone) ?? 'UTC'
  const from = typeof opts.userQuiet?.from === 'string' && HHMM.test(opts.userQuiet.from) ? opts.userQuiet.from : (typeof opts.houseQuiet?.from === 'string' && HHMM.test(opts.houseQuiet.from) ? opts.houseQuiet.from : DEFAULT_QUIET_WINDOW.from)
  const until = typeof opts.userQuiet?.until === 'string' && HHMM.test(opts.userQuiet.until) ? opts.userQuiet.until : (typeof opts.houseQuiet?.until === 'string' && HHMM.test(opts.houseQuiet.until) ? opts.houseQuiet.until : DEFAULT_QUIET_WINDOW.until)
  const a = toMinutes(from), z = toMinutes(until)
  let quiet = false, endsAt = 0
  if (a !== z) {
    const shown = wall(now, zone), at = Math.floor((shown % DAY) / MINUTE)
    quiet = a < z ? (at >= a && at < z) : (at >= a || at < z)
    if (quiet) {
      const day = dayIn(now, zone)
      const endDay = a < z ? day : (at < z ? day : dayAfter(day))
      endsAt = fromWall(wallOf(endDay) + z * MINUTE, zone)
    }
  }
  const action: QuietDecision['action'] = !quiet || opts.urgent || opts.override ? 'deliver' : opts.userQuiet?.digest ? 'digest' : 'silent'
  return { quiet, zone, window: { from, until }, endsAt, action }
}

/** So long is waited: somebody who is looking says so in that time, and what comes together goes out together. */
const SOON = 1_500, LOOK = 60_000, MOST = 3, MOST_PHONES = 12, MOST_DIGEST = 50, /** What an alarm is called on a phone: what is pressed there is seen, not answered. */ ALARM = 'alarm '
/** Whoever runs the phones did not take it: an alarm is handed over again after so long, twice. */
const AGAIN = [30_000, 120_000]
const plain = (words: string) => words.replace(/[*_~`#>]+/g, '').replace(/\s+/g, ' ').trim()
const markOf = async (me: Box, one: Ask) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(wholeOf(me, one) ?? `${one.title}\n${one.line ?? ''}`)))))
const cut = (words: string, most: number) => (words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words)

export interface Phones {
  /** Whether anybody has one, for whoever would have work with it. */
  heard(changes: readonly Pick<Change, 'of' | 'was' | 'now'>[]): void
  /** Looked at now and then, for what begins to wait by the clock alone, and to flush finished quiet-hours digests. */
  look(): void
  key(): Promise<string>
  list(person: string, line?: string): Promise<Phone[]>
  join(person: string, given: unknown, where: string, session?: string): Promise<Phone | null>
  want(person: string, id: string, wants: Partial<PhoneWants>): Promise<Phone | null>
  leave(person: string, id: string): Promise<void>
  /** Read this person's effective quiet-hours settings. */
  quiet(person: string): Promise<UserQuiet>
  /** Update this person's quiet-hours window, timezone override, and digest mode. */
  setQuiet(person: string, next: Partial<UserQuiet>): Promise<UserQuiet>
  /** List non-urgent notifications currently queued in this person's quiet-hours digest. */
  digest(person: string): Promise<DigestItem[]>
  /** Deliver queued digests whose quiet window has ended (or immediately when `force` is true). */
  flushDigests(now?: number, onlyPerson?: string, force?: boolean): Promise<number>
  /** One that says it works, to all of a person's phones. */
  try(person: string): Promise<number>
  /** What was pressed on the lock screen. Null when it waits for them no longer. */
  answer(person: string, id: string, yes: boolean, mark?: string): Promise<{ title: string; many: number } | null>
  /** Somebody signed out or left. */
  gone(what: { person?: string; session?: string }): Promise<void>
  stop(): void
}

export function openPhones({ allows, keep, box, seat, inFront, from, seen: hasSeen, post = send, again = AGAIN, fetch: way }: {
  allows?(person: string, session?: string): boolean
  keep: Keep; box: Box
  /** The workspace as this person sees it, kept up to date. */
  seat: (person: string) => Promise<Box>
  /** Has it open and is looking. */
  inFront: (person: string) => boolean
  /** Whose words these are, for the phone's maker: our address. */
  from: string
  /** What is wrong was seen by this one: from then on it is quiet for everybody (watch.ts). */
  seen?: (person: string, ids: string[]) => Promise<void>
  /** The server's one way out (`egress.ts`). Under ZERO_EGRESS=1 it refuses, so no phone is told, and none is forgotten for it. */
  fetch?: typeof fetch
  /** For a test. */
  post?: typeof send; again?: number[]
}): Phones {
  const { secrets } = keep, lang = () => box.one('house', 'house')!.lang, say = (en: string, vi: string) => (lang() === 'vi' ? vi : en)
  let phones: Kept[] | undefined, reading: Promise<Kept[]> | undefined, keys: Promise<Keys> | undefined, timer: ReturnType<typeof setTimeout> | undefined, looked = 0, over = false
  let quietMap: Map<string, UserQuiet> | undefined, readingQuiet: Promise<Map<string, UserQuiet>> | undefined
  let digestMap: Map<string, DigestItem[]> | undefined, readingDigest: Promise<Map<string, DigestItem[]>> | undefined
  /** What each person was seen to have waiting, so only what is new is told. */
  const seen = new Map<string, Set<string>>(), rings = new Set<ReturnType<typeof setTimeout>>(), news: { notices: Notice[]; messages: Message[] } = { notices: [], messages: [] }
  const all = () => (phones ? Promise.resolve(phones) : (reading ??= secrets.list('phone/').then((found) => (phones = found.map(([, text]) => JSON.parse(text) as Kept)))))
  const allQuiet = () => (quietMap ? Promise.resolve(quietMap) : (readingQuiet ??= secrets.list('phone-quiet/').then((found) => (quietMap = new Map(found.map(([k, text]) => [k.slice('phone-quiet/'.length), JSON.parse(text) as UserQuiet]))))))
  const allDigests = () => (digestMap ? Promise.resolve(digestMap) : (readingDigest ??= secrets.list('phone-digest/').then((found) => (digestMap = new Map(found.map(([k, text]) => [k.slice('phone-digest/'.length), JSON.parse(text) as DigestItem[]]))))))
  const pair = () => (keys ??= secrets.get('phone-keys').then(async (text) => { if (text) return JSON.parse(text) as Keys; const made = await makeKeys(); await secrets.put('phone-keys', JSON.stringify(made)); return made }).catch((error) => { keys = undefined; throw error }))
  const keepOne = async (one: Kept) => { phones = [...(await all()).filter((each) => each.id !== one.id), one]; await secrets.put(`phone/${one.id}`, JSON.stringify(one)) }
  const drop = async (one: Kept) => { phones = (await all()).filter((each) => each.id !== one.id); await secrets.take(`phone/${one.id}`) }
  const shown = ({ id, where, at, wants, line }: Kept, here?: string): Phone => ({ id, where, at, wants, ...(here && line.endpoint === here ? { here: true } : {}) })
  const mine = async (person: string, id: string) => (await all()).find((one) => one.id === id && one.person === person)

  const queueDigest = async (personId: string, what: Omit<Told, 'badge' | 'says'>, deliverAt: number) => {
    const map = await allDigests()
    const current = map.get(personId) ?? []
    const itemId = what.id || what.tag || `${what.title}:${what.at}`
    const next: DigestItem = { id: itemId, title: what.title, ...(what.body ? { body: what.body } : {}), href: what.href, ...(what.tag ? { tag: what.tag } : {}), at: what.at, deliverAt }
    const merged = [...current.filter((item) => item.id !== itemId), next].slice(-MOST_DIGEST)
    map.set(personId, merged)
    await secrets.put(`phone-digest/${personId}`, JSON.stringify(merged))
  }

  /** To every phone of theirs that wants it. One they `asked` for makes its sound by night too. */
  async function out(to: readonly Kept[], what: Omit<Told, 'badge' | 'says'>, asked?: true, /** Those it did not get to, that still have us. */ missed?: Kept[]) {
    const house = box.one('house', 'house'), stamp = house?.icon, now = Date.now()
    const told: Told = { ...what, icon: what.icon ?? (stamp ? `/app/icon/192.png?v=${stamp}` : undefined), badge: stamp ? `/app/icon/badge.png?v=${stamp}` : undefined, says: { done: say('Answered', 'Đã trả lời'), not: say('That did not go through. Press to open it.', 'Chưa gửi được. Bấm để mở.') } }
    const own = await pair(), quiets = await allQuiet(), digestedPeople = new Set<string>()
    return (await Promise.all(to.map(async (one) => {
      if (allows?.(one.person, one.session) === false) return false
      const person = box.one('person', one.person)
      const decision = evaluateQuietHours(now, { userQuiet: quiets.get(one.person), personZone: person?.zone, houseZone: house?.zone, urgent: Boolean(asked), override: !one.wants.night })
      if (decision.action === 'digest') {
        if (!digestedPeople.has(one.person)) {
          digestedPeople.add(one.person)
          await queueDigest(one.person, what, decision.endsAt)
        }
        return false
      }
      const silent = decision.action === 'silent'
      const came = await post(one.line, JSON.stringify({ ...told, ...(silent ? { silent } : {}) }), own, { from, soon: !silent, fetch: way })
      if (came === 'gone') await drop(one)
      if (came === 'not') missed?.push(one)
      return came === 'sent'
    }))).filter(Boolean).length
  }

  async function flushDigests(now = Date.now(), onlyPerson?: string, force = false): Promise<number> {
    const map = await allDigests(), quiets = await allQuiet(), has = await all(), house = box.one('house', 'house')
    let delivered = 0
    for (const [personId, items] of [...map.entries()]) {
      if (onlyPerson && personId !== onlyPerson) continue
      if (!items.length) { map.delete(personId); await secrets.take(`phone-digest/${personId}`); continue }
      const person = box.one('person', personId)
      if (!person || person.left) { map.delete(personId); await secrets.take(`phone-digest/${personId}`); continue }
      const decision = evaluateQuietHours(now, { userQuiet: quiets.get(personId), personZone: person.zone, houseZone: house?.zone })
      const earliestDue = Math.min(...items.map((item) => item.deliverAt))
      if (!force && decision.quiet && now < earliestDue) continue
      const theirs = has.filter((one) => one.person === personId)
      if (!theirs.length) { map.delete(personId); await secrets.take(`phone-digest/${personId}`); continue }
      const me = await seat(personId), many = waiting(me)
      const title = items.length === 1 ? items[0]!.title : say(`${items.length} quiet-hours notifications`, `${items.length} thông báo trong giờ yên tĩnh`)
      const body = items.length === 1 ? items[0]!.body : cut(items.slice(0, 5).map((item) => item.title).join(', ') + (items.length > 5 ? ` (+${items.length - 5})` : ''), 200)
      const href = items.length === 1 ? items[0]!.href : to('home')
      const sentCount = await out(theirs, { id: '', title, ...(body ? { body } : {}), href, tag: 'digest', many, at: now }, true)
      if (sentCount > 0) {
        delivered += sentCount
        map.delete(personId)
        await secrets.take(`phone-digest/${personId}`)
      }
    }
    return delivered
  }

  /** What the server says is wrong: a press says that it was seen. */
  const marks = (one: Notice): Pick<Told, 'id' | 'taps' | 'yes'> => (one.alarm && one.wrong?.length && hasSeen ? { id: `${ALARM}${one.id}`, taps: true, yes: say('I have seen it', 'Tôi đã xem') } : { id: one.alarm ? `${ALARM}${one.id}` : '' })
  /** It stands in the bell and nobody has looked at it. One that was taken away is not news any more. */
  const unread = (id: string) => { const one = box.one('notice', id); return !!one && !one.read }
  /** What did not get there does not count as told: it goes again to those it missed, for as long as it still says something true. */
  async function tell(to: readonly Kept[], what: Omit<Told, 'badge' | 'says'>, still: (one: Kept) => boolean | Promise<boolean>, urgent?: true, waits = again) {
    const missed: Kept[] = [], [next, ...rest] = waits; await out(to, what, urgent, missed)
    if (!missed.length || next === undefined || over) return
    const timer = setTimeout(() => { rings.delete(timer); void (async () => {
      // As each phone is kept now: somebody may have left, or switched this off on it meanwhile.
      const on: Kept[] = []; for (const { id } of missed) { const one = phones?.find((each) => each.id === id); if (one && !box.one('person', one.person)?.left && await still(one)) on.push(one) }
      if (on.length) await tell(on, what, still, urgent, rest)
    })().catch((error) => console.error(error)) }, next); rings.add(timer)
  }
  const ring = (to: readonly Kept[], what: Omit<Told, 'badge' | 'says'>) => tell(to, what, () => unread(what.id.slice(ALARM.length)), true)
  /** The figure on the icon: what needs them, as their bell and their first page count it. */
  const waiting = (me: Box) => countFor(me, lang())
  const face = (me: Box, id: string | undefined) => { const photo = me.one('person', id)?.photo; return photo && /^(https:|\/)/.test(photo) ? photo : undefined }

  async function flush() {
    const { notices, messages } = { notices: news.notices.splice(0), messages: news.messages.splice(0) }, has = await all()
    for (const id of new Set(has.map((one) => one.person))) {
      const person = box.one('person', id)
      if (!person || person.left) { await gone({ person: id }); continue }
      const me = await seat(id), waits = asksOf(me, lang()), key = (one: { id: string; at: number }) => `${one.id} ${one.at}`, had = seen.get(id)
      seen.set(id, new Set(waits.map(key)))
      // Whoever says they are busy, or done for the day, is left alone, and finds it all on Home.
      // Only what may wake an owner goes through to somebody who said so, and somebody who calls for help.
      const rings = notices.filter((one) => one.alarm === 'now' && one.to === id && (one.by === id || (one.on?.of === 'incident' && !!box.one('incident', one.on.id)?.called.includes(id))))
      if (inFront(id)) continue
      for (const one of rings) await ring(has.filter((each) => each.person === id), { ...marks(one), title: box.one('house', 'house')?.name ?? '', body: cut(plain(one.words), 200), href: hrefOf(me, one.on) || to('settings', 'runs'), tag: `${ALARM}${one.wrong?.join(' ') ?? one.id}`.slice(0, 200), many: waiting(me), at: one.at })
      if (person.presence === 'busy' || person.presence === 'off') continue
      const now = Date.now(), many = waiting(me), call = nameOf(me), theirs = has.filter((one) => one.person === id), forAsks = theirs.filter((one) => one.wants.asks), forWords = theirs.filter((one) => one.wants.words)
      // They have answered it meanwhile, or sit in front of it: then a phone has nothing to add.
      const free = () => { const presence = box.one('person', id)?.presence; return !inFront(id) && presence !== 'busy' && presence !== 'off' }
      const waitsStill = (some: readonly { id: string; at: number }[]) => async (one: Kept) => { if (!one.wants.asks || !free()) return false; const now = new Set(asksOf(await seat(id), lang()).map(key)); return some.every((one) => now.has(key(one))) }
      const fresh = had ? waits.filter((one) => !had.has(key(one)) && (one.by !== id || !!one.app)) : []
      if (forAsks.length && fresh.length > MOST) await tell(forAsks, { id: '', title: say(`${fresh.length} things wait for you`, `${fresh.length} việc đang chờ bạn`), body: cut(fresh.map((one) => one.title).join(', '), 160), href: to('home'), tag: 'waits', many, at: now }, waitsStill(fresh))
      else if (forAsks.length) for (const one of fresh) {
        const by = called(me.one('person', one.by)), open = one.yes && !one.yes.opens
        await tell(forAsks, { id: one.id, ...(open ? { mark: await markOf(me, one) } : {}), title: cut(by ? `${by}: ${one.title}` : one.title, 120), body: one.line && cut(plain(one.line), 200), href: one.href, tag: one.id, ...(open ? { yes: one.yes!.label, ...(one.no ? { no: one.no.label } : {}) } : {}), many, icon: face(me, one.by), at: now }, waitsStill([one]))
      }
      if (!forWords.length) continue
      // The phone can deliver a retry or a quiet-hours digest after the reader’s project access has changed.
      const words = (text: string, message?: Message) => {
        if (message?.projectWeek || (message?.under && /^>/m.test(text) && box.one('message', message.under)?.projectWeek)) return say('This week’s projects, for the team', 'Dự án tuần này, dành cho nhóm')
        return cut(plain(namesOut(text, call).words), 200)
      }
      // What stands there with a yes and a no already is not said again as news.
      for (const { id: name } of notices) { const one = me.one('notice', name); if (one && one.to === id && !rings.some((each) => each.id === one.id) && (one.by !== id || one.on?.of === 'paper' || one.alarm) && !fresh.some((ask) => ask.id === one.on?.id || ask.href === hrefOf(me, one.on))) await tell(forWords, { ...marks(one), title: (one.on?.of === 'paper' || one.alarm ? me.one('house', 'house')?.name : me.one('person', one.by)?.name) ?? '', body: words(one.words, one.on?.of === 'room' ? box.one('message', one.on.at) : undefined), href: hrefOf(me, one.on), tag: one.on?.id ?? one.id, many, icon: one.on?.of === 'paper' ? undefined : face(me, one.by), at: one.at }, (phone) => phone.wants.words && free() && unread(name)) }
      const rooms = new Map<string, Message[]>()
      for (const { id: name } of messages) { const one = me.one('message', name), room = me.one('room', one?.room); if (one && room?.kind === 'direct' && room.people.includes(id) && one.by !== id && !isQuiet(room, id) && !notices.some((each) => each.to === id && each.on?.at === one.id)) rooms.set(room.id, [...(rooms.get(room.id) ?? []), one]) }
      for (const [room, said] of rooms) { const last = said.at(-1)!; await tell(forWords, { id: '', title: me.one('person', last.by)?.name ?? '', body: said.map((one) => words(one.words, one) || say('Sent a file', 'Đã gửi một tệp')).join('\n'), href: to('talk', room), tag: room, many, icon: face(me, last.by), at: last.at }, (phone) => { const now = box.one('room', room); return phone.wants.words && free() && !!now?.people.includes(id) && !isQuiet(now, id) && !!box.one('message', last.id) }) }
    }
  }
  const soon = (ms: number) => { if (!over) timer ??= setTimeout(() => { timer = undefined; void flush().catch((error) => console.error(error)) }, ms) }
  const gone: Phones['gone'] = async ({ person, session }) => {
    for (const one of await all()) if ((person && one.person === person) || (session && one.session === session)) await drop(one)
    if (person) {
      const q = await allQuiet(); if (q.delete(person)) await secrets.take(`phone-quiet/${person}`)
      const d = await allDigests(); if (d.delete(person)) await secrets.take(`phone-digest/${person}`)
    }
  }
  // What waited before the server began is known already.
  void all().then((has) => { if (has.length) soon(0) }).catch((error) => console.error(error))

  return {
    heard(changes) {
      if (!phones?.length) return
      for (const { of, was, now } of changes) if (!was && now) { if (of === 'notice') news.notices.push(now as Notice); else if (of === 'message' && !(now as Message).talked) news.messages.push(now as Message) }
      soon(SOON)
    },
    look() {
      if (phones?.length && Date.now() - looked > LOOK) {
        looked = Date.now()
        soon(0)
        void flushDigests().catch((error) => console.error(error))
      }
    },
    key: async () => (await pair()).pub,
    list: async (person, line) => (await all()).filter((one) => one.person === person).sort((a, z) => z.at - a.at).map((one) => shown(one, line)),
    async join(person, given, where, session) {
      const line = readLine(given)
      if (!line) return null
      const old = (await all()).find((one) => one.line.endpoint === line.endpoint), own = old?.person === person ? old : undefined
      // A phone that changes hands goes to whoever signed in on it last.
      if (old && !own) await drop(old)
      const one: Kept = { id: own?.id ?? crypto.randomUUID(), person, line, where, at: own?.at ?? Date.now(), wants: own?.wants ?? WANTS, ...(session ? { session } : {}) }
      const more = (await all()).filter((each) => each.person === person && each.id !== one.id).sort((a, z) => z.at - a.at).slice(MOST_PHONES - 1)
      for (const each of more) await drop(each)
      await keepOne(one)
      if (!seen.has(person)) seen.set(person, new Set(asksOf(await seat(person), lang()).map((each) => `${each.id} ${each.at}`)))
      return shown(one, line.endpoint)
    },
    async want(person, id, wants) { const one = await mine(person, id); if (!one) return null; await keepOne({ ...one, wants: { ...one.wants, ...wants } }); return shown((await mine(person, id))!) },
    async leave(person, id) { const one = await mine(person, id); if (one) await drop(one) },
    async quiet(person) {
      const saved = (await allQuiet()).get(person), p = box.one('person', person), house = box.one('house', 'house')
      const zone = validZone(saved?.zone) ?? validZone(p?.zone) ?? validZone(house?.zone) ?? 'UTC'
      return { from: saved?.from ?? DEFAULT_QUIET_WINDOW.from, until: saved?.until ?? DEFAULT_QUIET_WINDOW.until, zone, ...(saved?.digest ? { digest: true } : {}) }
    },
    async setQuiet(person, next) {
      const map = await allQuiet(), had = map.get(person)
      const from = typeof next.from === 'string' && HHMM.test(next.from) ? next.from : (had?.from ?? DEFAULT_QUIET_WINDOW.from)
      const until = typeof next.until === 'string' && HHMM.test(next.until) ? next.until : (had?.until ?? DEFAULT_QUIET_WINDOW.until)
      const zone = next.zone === '' ? undefined : (validZone(next.zone) ?? had?.zone)
      const digest = typeof next.digest === 'boolean' ? next.digest : had?.digest
      const saved: UserQuiet = { from, until, ...(zone ? { zone } : {}), ...(digest ? { digest: true } : {}) }
      map.set(person, saved)
      await secrets.put(`phone-quiet/${person}`, JSON.stringify(saved))
      return this.quiet(person)
    },
    async digest(person) { return [...((await allDigests()).get(person) ?? [])] },
    flushDigests,
    async try(person) {
      const has = (await all()).filter((one) => one.person === person)
      return out(has, { id: 'try', title: say('This is how it looks', 'Thông báo sẽ như thế này'), body: say('You can answer from here, without opening anything.', 'Bạn có thể trả lời ngay tại đây, không cần mở ra.'), href: to('settings', 'phone'), tag: 'try', yes: say('Yes', 'Đồng ý'), no: say('No', 'Không'), many: 0, at: Date.now() }, true)
    },
    async answer(person, id, yes, mark) {
      if (id === 'try') return { title: say('It works', 'Đã hoạt động'), many: 0 }
      if (id.startsWith(ALARM)) {
        const one = box.one('notice', id.slice(ALARM.length))
        if (!one?.wrong || one.to !== person || !hasSeen || box.one('person', person)?.access !== 'owner') return null
        await hasSeen(person, one.wrong); return { title: say('Seen. It is quiet for everybody now.', 'Đã xem. Không ai bị báo lại nữa.'), many: waiting(await seat(person)) }
      }
      const me = await seat(person), one = asksOf(me, lang()).find((each) => each.id === id), said = yes ? one?.yes : one?.no
      if (!one || !said || said.opens || mark !== await markOf(me, one)) return null
      await said.run(); const state = await me.settled()
      if (state.state === 'refused') return null
      return { title: `${said.label}: ${one.title}`, many: waiting(me) }
    },
    gone,
    stop() { over = true; clearTimeout(timer); for (const one of rings) clearTimeout(one) },
  }
}
