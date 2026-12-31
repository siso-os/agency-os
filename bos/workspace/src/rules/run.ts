// origin: siso build. What follows from an edit, and from the clock. No page in here: the browser runs it where an edit is made
// (watch.ts), a server can run the same file over the same edits. What a run makes is called after what set it off, so two pages that
// both run it make one thing, and a rule never answers to what itself has made.
import { nextRepeats } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import type { Act, Bill, Change, Did, Doing, Lang, Leave, Message, Order, Person, Ran, Row, Rule, Table, Thread, Took, Trip, Turn } from '../base/model.ts'
import { draftNote, rulePlan, type CompiledResult, type CompiledRule, type OnFail, type RunFrame, type RunWait } from './kinds.ts'
import { sha256 } from '../print/letters.ts'
import { canonical } from '../print/sheet.ts'
import { DOES, whySaid } from './why.ts'
import { fold } from '../base/words.ts'
import { line, titleOf } from '../agents/jobs.ts'
import { beginFor } from '../checks/rounds.ts'
import { TEMPLATES } from '../docs/templates.ts'
import { makeDoc, under } from '../docs/pages.ts'
import { write } from '../docs/door.ts'
import { billSum, inDays, minor, open as unpaid } from '../money/sums.ts'
import { answer, calledBy, give, isOpen, nextFor } from '../inbox/threads.ts'
import { awayNow, isOwner } from '../base/line.ts'
import { sumOf } from '../order-rules/order.ts'
import { dateOf } from '../remind/left.ts'
import { blanksOut, factsFor, mayStill, pathFor, reachOf, sendWord, standOf as remindStandOf, wants, waysTo, wordsOn, type Reach } from '../remind/remind.ts'
import { standOf as stockStandOf, stockOf } from '../stock/stock.ts'
import { dayAt, dayKey, dayWords, empty, fits, isDone, list, read, say, timeIn } from '../fields/values.ts'
import { allActs, busyJob, cancelReason, cloneActs, defaultGate, evalChecks, eventMet, FACT_SAME, hasFlow, itemStands, lastHeard, MAX_CHAIN, MAX_EACH, MAX_IF_DEPTH, MORNING, morningOf, previewSteps, resolveEach, targetStopped, unitMs, type PreviewNode, type SendGate } from './flow.ts'

export { MAX_EACH, MAX_IF_DEPTH, allActs, defaultGate, hasFlow, maxIfDepth, type PreviewNode, type SendGate } from './flow.ts'

const DAY = 86_400_000
/** A new row is left alone until nobody has touched it for this long: by then it has a name, and somebody on it. */
export const SETTLE = 15_000
/** What the clock missed while no page was open is caught up with for this long, then let go. */
const LATEST = 3
/** Nobody is told of a date in the middle of the night, and no customer in the evening. */
const EVENING = 20
/** More than this within ten minutes is a rule gone wrong, or a sheet brought in: it is switched off and its maker told. */
export const MOST = 200
/** A rule writes to the same customer once in this long, however many lines they send. */
const AGAIN = 3_600_000
/** Default delay between retries when `onFail.wait` is omitted. */
const RETRY_WAIT = 60_000
/** An agent that has not answered by then is not waited for any longer. */
const JOB_WAIT = 7 * DAY
type Seq = Extract<RunFrame, { kind: 'seq' }>
/** A step inside a list, as its place is written: `0[12].1`. */
const LISTED = /\[\d+\]/
const placeOf = (path: string) => path.replace(/\[\d+\]/g, '[]')

export interface Fire {
  rule: Rule; id: string; on?: Ran['on']; row?: Row
  /** What {words} stand for besides the row's own fields. */
  facts: Record<string, string>
  /** Whom it is about. */
  who?: string
  /** True when the triggering data came from outside (form, customer thread, webhook, review). */
  outside?: boolean
  /** Ancestor rule chain that triggered this run, kept across waits and lists. */
  chain?: string[]
}

const tableOf = (box: Box, rule: Rule) => ('table' in rule.when ? box.one('table', rule.when.table) : undefined)
const timesFor = (box: Box, ruleId: string, on: NonNullable<Ran['on']>) => box.all('ran').filter((one) => one.rule === ruleId && one.on?.of === on.of && one.on?.id === on.id).length + 1
/** {Times}: how often it ran for the same thing. Counted when it runs or is looked at, not for everything that might run. */
const withTimes = (box: Box, fire: Fire): Fire => (fire.on ? { ...fire, facts: { times: String(timesFor(box, fire.rule.id, fire.on)), ...fire.facts } } : fire)
const ofRow = (box: Box, rule: Rule, row: Row, more: string): Fire => ({ rule, id: `${rule.id}.${row.id}${more}`, on: { of: 'row', id: row.id }, row, facts: {}, ...(row.outside ? { outside: true } : {}) })
const suits = (box: Box, rule: Rule, table: Table, row: Row) => !row.bin && fits(box, table, row, rule.tests, rule.any)
/** A leave, an invoice, a person, words, quote, feedback: what they are called in a rule's words. */
const fromLeave = (box: Box, rule: Rule, one: Leave): Fire => ({ rule, id: `${rule.id}.${one.id}`, on: { of: 'person', id: one.who }, who: one.who, facts: { who: nameOf(box)('person', one.who), from: dayWords(one.from), until: dayWords(one.until), note: one.note ?? '' } })
const fromBill = (box: Box, rule: Rule, one: Bill): Fire => ({ rule, id: `${rule.id}.${one.id}`, on: { of: 'bill', id: one.id }, facts: { who: one.who, number: one.number, amount: minor(billSum(one).all, one.currency), due: dayWords(one.due), bill_id: one.id } })
const fromPerson = (box: Box, rule: Rule, one: Person): Fire => ({ rule, id: `${rule.id}.${one.id}`, on: { of: 'person', id: one.id }, who: one.id, facts: { who: one.name, role: one.role } })
const fromWords = (box: Box, rule: Rule, one: Message): Fire => ({ rule, id: `${rule.id}.${one.id}`, on: { of: 'room', id: one.room }, who: one.by, facts: { who: nameOf(box)('person', one.by), words: one.words.replace(/@\[\w+:[^\]]+\]\s?/g, '') } })
const fromTurn = (box: Box, rule: Rule, one: Turn, name = box.one('thread', one.thread)?.who.name ?? ''): Fire => ({ rule, id: `${rule.id}.${one.id}`, on: { of: 'thread', id: one.thread }, facts: { who: calledBy(name), words: one.words }, outside: true })
const fromQuote = (box: Box, rule: Rule, one: Order, more = ''): Fire => ({ rule, id: `${rule.id}.${one.id}${more}`, on: { of: 'order', id: one.id }, ...(one.row ? { row: box.one('row', one.row) } : {}), facts: { who: calledBy(one.who), number: one.number, amount: minor(sumOf(one).all, one.currency), title: one.quote?.title ?? '' } })
const fromAskedOrder = (box: Box, rule: Rule, one: Order): Fire => ({ rule, id: `${rule.id}.${one.id}.asked`, on: { of: 'order', id: one.id }, ...(one.row ? { row: box.one('row', one.row) } : {}), facts: { who: calledBy(one.who), number: one.number, score: String(one.asked?.score ?? ''), words: one.asked?.words ?? '' }, outside: true })
const fromAskedThread = (box: Box, rule: Rule, one: Thread): Fire => ({ rule, id: `${rule.id}.${one.id}.asked`, on: { of: 'thread', id: one.id }, ...(one.row ? { row: box.one('row', one.row) } : {}), facts: { who: calledBy(one.who.name), number: '', score: String(one.asked?.score ?? ''), words: one.asked?.words ?? '' }, outside: true })
const holds = (words: string, among: string) => { const said = ` ${fold(words).replace(/[^\p{L}\p{N}]+/gu, ' ')} `; return among.split(',').some((word) => fold(word).trim() && said.includes(` ${fold(word).trim()} `)) }

/** Rules that answer to an edit. `chain` are the rules it came from. */
export function after(box: Box, change: Change, chain: string[] = []): Fire[] {
  const { of, now, was } = change
  if (!now || chain.length >= MAX_CHAIN) return []
  return box.all('rule').filter((rule) => rule.on && !chain.includes(rule.id)).flatMap((rule): Fire[] => {
    const { when } = rule
    if (when.is === 'becomes' && of === 'row') {
      const row = now as Row, table = tableOf(box, rule)
      if (!table || row.table !== table.id || !suits(box, rule, table, row)) return []
      const next = list(row.values[when.field]), had = list((was as Row | null)?.values[when.field]), wanted = list(when.value)
      const became = wanted.length ? wanted.some((one) => next.includes(one) && !had.includes(one)) : !!was && next.join('\n') !== had.join('\n')
      return became ? [{ ...ofRow(box, rule, row, `.${change.id}`), chain }] : []
    }
    if (when.is === 'low') {
      const table = tableOf(box, rule)
      if (!table || !stockOf(table)) return []
      if (of === 'row') {
        const row = now as Row, prev = was as Row | null
        if (row.table !== table.id || !suits(box, rule, table, row)) return []
        const isLow = stockStandOf(box, table, row).order, wasLow = prev ? stockStandOf(box, table, prev).order : false
        return isLow && !wasLow ? [{ ...ofRow(box, rule, row, `.${change.id}`), chain }] : []
      }
      if (of === 'trip' && !was) {
        const trip = now as Trip
        if (trip.do !== 'out') return []
        const row = box.one('row', trip.row)
        if (!row || row.table !== table.id || !suits(box, rule, table, row)) return []
        const stand = stockStandOf(box, table, row)
        if (!stand.order || stand.level === undefined) return []
        const before = stand.level + trip.n - stand.held + stand.coming
        const wasLow = stand.low === undefined ? before <= 0 : before <= stand.low
        return !wasLow ? [{ ...ofRow(box, rule, row, `.${change.id}`), chain }] : []
      }
      return []
    }
    if (when.is === 'quote' && of === 'order') {
      const order = now as Order, prev = was as Order | null
      return order.quote?.step === 'sent' && prev?.quote?.step !== 'sent' ? [{ ...fromQuote(box, rule, order, `.${change.id}`), chain }] : []
    }
    if (when.is === 'asked' && of === 'order') {
      const order = now as Order, prev = was as Order | null
      return order.asked?.score !== undefined && prev?.asked?.score === undefined ? [{ ...fromAskedOrder(box, rule, order), chain }] : []
    }
    if (when.is === 'asked' && of === 'thread') {
      const thread = now as Thread, prev = was as Thread | null
      return thread.asked?.score !== undefined && prev?.asked?.score === undefined ? [{ ...fromAskedThread(box, rule, thread), chain }] : []
    }
    if (when.is === 'said' && of === 'message' && !was) { const one = now as Message; return !one.via && (!when.room || when.room === one.room) && holds(one.words, when.words) ? [{ ...fromWords(box, rule, one), chain }] : [] }
    if (when.is === 'writes' && of === 'turn' && !was) { const one = now as Turn; return one.way === 'in' && !box.one('thread', one.thread)?.unwanted && one.at >= rule.since - AGAIN && (!when.words.trim() || holds(one.words, when.words)) && (when.only !== 'first' || !box.all('turn').some((other) => other.thread === one.thread && other.way === 'in' && other.id !== one.id)) && (when.only !== 'closed' || !isOpen(box.one('house', 'house'), one.at)) ? [{ ...fromTurn(box, rule, one), chain }] : [] }
    if (when.is === 'off' && of === 'leave' && !was) return [{ ...fromLeave(box, rule, now as Leave), chain }]
    if (when.is === 'joins' && of === 'person' && !was) return (now as Person).agent ? [] : [{ ...fromPerson(box, rule, now as Person), chain }]
    return []
  })
}
/** Rules that answer to the clock, or to how things stand. Asked again it says the same, until the run is written down. */
export function due(box: Box, now = Date.now()): Fire[] {
  const today = dayKey(now), hour = new Date(now).getHours()
  return box.all('rule').filter((rule) => rule.on).flatMap((rule): Fire[] => {
    const { when } = rule, table = tableOf(box, rule), rows = table && (when.is === 'added' || when.is === 'day') ? box.all('row').filter((row) => row.table === table.id) : []
    if (when.is === 'added') return rows.filter((row) => row.made >= rule.since && row.made > now - 7 * DAY && row.at <= now - SETTLE && !row.id.split('.').includes(rule.id) && rowName(box, row.id).trim() && suits(box, rule, table!, row)).map((row) => ofRow(box, rule, row, ''))
    if (when.is === 'day') {
      const field = table?.fields.find((one) => one.id === when.field)
      const writes = allActs(rule.then).some((act) => act.do === 'write'), ways = writes ? waysTo(box, table!) : []
      return hour < MORNING || (writes && hour >= EVENING) || !field ? [] : rows.flatMap((row) => { const value = read(box, table!, row, field); if (empty(value) || isDone(table!, row)) return []; const at = new Date(dayAt(value)); at.setDate(at.getDate() + when.days); const day = dayKey(at.getTime()); return day <= today && day >= dayKey(Math.max(rule.since, now - LATEST * DAY)) && suits(box, rule, table!, row) && (!writes || mayStill(box, table!, field, row, when.days, ways, now)) ? [ofRow(box, rule, row, `.${day}${writes ? timeIn(value).replace(':', '') : ''}`)] : [] })
    }
    if (when.is === 'late') return box.all('bill').filter((one) => one.way === 'in' && one.state === 'sent' && unpaid(one) && one.due < inDays(0) && one.due >= dayKey(rule.since)).map((one) => fromBill(box, rule, one))
    if (when.is === 'round') {
      const [h = 9, m = 0] = when.time.split(':').map(Number), from = dayKey(Math.max(rule.since, now - LATEST * DAY)), days = nextRepeats(when.repeat, when.start, from < when.start ? when.start : from, LATEST + 1).filter((day) => { const at = new Date(dayAt(day)); at.setHours(h, m); return at.getTime() <= now && at.getTime() >= rule.since })
      return days.slice(-1).map((day) => ({ rule, id: `${rule.id}.${day}`, facts: {} }))
    }
    return []
  }).filter((fire) => !box.one('ran', fire.id))
}

/** {Name}, {Due}, {Today}: said as the row says them. */
export function fill(box: Box, words: string, fire: Pick<Fire, 'row' | 'facts'>, took?: (value: string) => void): string {
  const table = fire.row && box.one('table', fire.row.table)
  return words.replace(/\{([^{}]+)\}/g, (_, said: string) => { const value = valueFor(said); took?.(value); return value }).replace(/[ \t]{2,}/g, ' ').trim()
  function valueFor(said: string) { const key = fold(said.trim()), field = table?.fields.find((one) => fold(one.name) === key), known = fire.facts[key] ?? fire.facts[FACT_SAME[key] ?? key], fact = fire.row && known; return fact !== undefined ? fact : field ? say(box, table!, fire.row!, field) : fire.row && (key === 'name' || key === 'ten') ? rowName(box, fire.row.id) : known ?? ((FACT_SAME[key] ?? key) === 'today' ? dayWords(dayKey(Date.now())) : '') }
}
/** Where the words of an act come from, so that they stay hidden where that is, also when the rule is changed or gone. */
function tookFrom(box: Box, fire: Pick<Fire, 'row' | 'facts' | 'on'>, said: string[], words: string, more: string[] = []): Took {
  const { row, on } = fire, table = row && box.one('table', row.table), from = new Set(more)
  for (const [, name] of said.join(' ').matchAll(/\{([^{}]+)\}/g)) {
    const key = fold(name!.trim()), field = table?.fields.find((one) => fold(one.name) === key) ?? (key === 'name' || key === 'ten' ? table?.fields[0] : undefined)
    if (field) from.add(`${table!.id}/${row!.id}/${field.id}`)
    else if (!row && (FACT_SAME[key] ?? key) !== 'today' && (on?.of === 'bill' || on?.of === 'room' || on?.of === 'thread' || on?.of === 'order')) from.add(`${on.of}/${on.id}`)
  }
  return { from: [...from], words }
}
/** Whether a fire carries untrusted text from somebody outside. */
export const isOutsideFire = (fire: Pick<Fire, 'row' | 'on' | 'rule' | 'outside'>): boolean => Boolean(fire.outside || fire.row?.outside || fire.on?.of === 'thread' || fire.rule.when.is === 'hook' || fire.rule.when.is === 'asked')
/** The words a rule took from somebody outside (a form they filled in, what they wrote us): an agent must see them as theirs. */
function takenFrom(box: Box, words: string, fire: Fire): { outside?: string[] } {
  if (!isOutsideFire(fire)) return {}
  const taken: string[] = []
  fill(box, words, fire, (value) => { if (value) taken.push(value) })
  return taken.length ? { outside: taken } : {}
}
export const peopleOf = (box: Box, who: string[], fire: Pick<Fire, 'row' | 'who'>): string[] => [...new Set(who.flatMap((one) => (one === '*owners' ? box.all('person').filter((person) => isOwner(person)).map((person) => person.id) : one === '*about' ? [fire.who ?? ''] : one.startsWith('@') ? list(fire.row?.values[one.slice(1)]) : [one])))].filter((id) => { const person = box.one('person', id); return person && !person.agent && !person.left })

/** Resolve a customer target for `write` when triggered on an order. */
function orderWriteTarget(box: Box, on: Ran['on'] | undefined): { thread?: Thread; row?: Row } {
  if (on?.of !== 'order') return {}
  const order = box.one('order', on.id)
  if (!order) return {}
  const threadId = order.thread ?? order.placed?.thread
  const thread = threadId ? box.one('thread', threadId) : undefined
  const row = order.row ? box.one('row', order.row) : undefined
  return { ...(thread ? { thread } : {}), ...(row ? { row } : {}) }
}

/** What it would do, without doing it: the words as they will stand, and to whom. */
export function would(box: Box, act: Act, fire: Fire): Did {
  const did = { id: act.id, do: act.do }, words = 'words' in act ? fill(box, act.words, fire) : undefined, table = fire.row && box.one('table', fire.row.table)
  switch (act.do) {
    case 'tell': { const who = peopleOf(box, act.who, fire); return { ...did, words, who, ...(who.length ? {} : { wrong: true, why: 'nobody' }) } }
    case 'say': return { ...did, words, ...(box.one('room', act.room) ? { made: { of: 'room', id: act.room } } : { wrong: true, why: 'room_gone' }) }
    case 'set': { const field = table?.fields.find((one) => one.id === act.field); return field ? { ...did, words: `${field.name}: ${say(box, table!, { ...fire.row!, values: { ...fire.row!.values, [field.id]: meant(act.value) } }, field)}` } : { ...did, wrong: true, why: 'field_gone' } }
    case 'add': return { ...did, words, ...(box.one('table', act.table) ? {} : { wrong: true, why: 'table_gone' }) }
    case 'job': return { ...did, words, who: [act.agent], ...(box.one('person', act.agent) ? {} : { wrong: true, why: 'agent_gone' }) }
    case 'list': { const one = box.one('list', act.list); return { ...did, words: one?.name, ...(one && !one.bin ? {} : { wrong: true, why: 'list_gone' }) } }
    case 'page': return { ...did, words }
    case 'write': {
      if (fire.on?.of === 'order') {
        const target = orderWriteTarget(box, fire.on)
        if (target.thread) return { ...did, words, who: [target.thread.who.name], ...(target.thread.stop ? { wrong: true, why: 'stopped' } : {}) }
        if (target.row) {
          const { all, values } = whom(box, { ...fire, row: target.row }), who = all[0]
          return { ...did, words: fill(box, act.words, { row: target.row, facts: { ...fire.facts, ...factsFor(box, box.one('house', 'house')?.lang ?? 'en', who, values) } }), who: all.map((one) => one.name), ...(all.some((one) => pathFor(box, one, act.ready?.id) !== 'none') ? {} : { wrong: true, why: 'no_contact' }) }
        }
        return { ...did, words, ...(fire.facts.who ? { who: [fire.facts.who] } : { wrong: true, why: 'no_contact' }) }
      }
      if (!fire.row) return { ...did, words }
      const { all, values } = whom(box, fire), who = all[0]
      return { ...did, words: fill(box, act.words, { row: fire.row, facts: { ...fire.facts, ...factsFor(box, box.one('house', 'house')?.lang ?? 'en', who, values) } }), who: all.map((one) => one.name), ...(all.some((one) => pathFor(box, one, act.ready?.id) !== 'none') ? {} : { wrong: true, why: 'no_contact' }) }
    }
    // Whoever has them already keeps them, while they are here.
    case 'give': { const had = box.one('person', fire.on?.of === 'thread' ? box.one('thread', fire.on.id)?.whose : undefined), next = had && !had.left && !awayNow(box, had) ? had.id : nextFor(box, act.who); return { ...did, ...(next ? { who: [next] } : { wrong: true, why: 'nobody' }) } }
    case 'send': return { ...did, words, ...(isWebAddress(act.url) ? {} : { wrong: true, why: 'address' }) }
    case 'wait': {
      if (act.for.is === 'day') { const field = table?.fields.find((one) => one.id === (act.for as { field: string }).field); return field ? did : { ...did, wrong: true, why: 'field_gone' } }
      return act.for.count > 0 ? did : { ...did, wrong: true, why: 'wait_zero' }
    }
    case 'if': return { ...did, outcome: evalChecks(box, act.checks, act.any, { row: fire.row, facts: fire.facts, did: [] }) ? 'yes' : 'no' }
    case 'each': {
      const got = resolveEach(box, act.over, fire.on)
      return { ...did, count: got.items.length, total: got.total, capped: got.total > MAX_EACH, ...(got.wrong ? { wrong: true, why: got.wrong } : {}) }
    }
  }
}

/** Preview a whole rule (including both roads of every `if` and `wait until`) without running or sending anything. */
export function previewRule(box: Box, rule: Rule, fire: Fire, now = Date.now()): PreviewNode[] {
  return previewSteps(box, rule.then, fire, (act, current) => would(box, act, current), now)
}

/** Whom a row's rule writes to, and which dates it speaks of. */
function whom(box: Box, { rule, row }: Pick<Fire, 'rule' | 'row'>): { all: Reach[]; values: string[] } {
  const table = box.one('table', row!.table), field = table && (dateOf(table, rule) ?? dateOf(table)), value = field && row!.values[field.id]
  return { all: table ? reachOf(box, row!, waysTo(box, table)) : [], values: value ? [String(value)] : [] }
}
/** One word to each customer of a row. Before a day it holds everything they come for that day; what may not go out by itself is left to somebody. */
function writeTo(box: Box, act: Extract<Act, { do: 'write' }>, fire: Fire, id: string, by: string, lang: Lang, gate?: SendGate): Pick<Did, 'made' | 'deliveries' | 'hand' | 'words' | 'wrong' | 'why'> {
  const deliveries: NonNullable<Did['deliveries']> = []
  const { rule } = fire, { all, values } = whom(box, fire), table = box.one('table', fire.row!.table)!, days = rule.when.is === 'day' ? rule.when.days : 0, field = dateOf(table, rule), hand: string[] = []; let made: Did['made'], words = '', stoppedAny = false
  const said = (who: Reach, on: string[], text: string, tongue = lang, dated = false) => fill(box, text, { row: fire.row!, facts: { ...fire.facts, ...factsFor(box, tongue, who, on, Date.now(), dated) } }), saying = act.ready && box.one('saying', act.ready.id)
  const together = field ? wordsOn(box, table, field, String(values[0]).slice(0, 10), days) : []
  for (const who of all) {
    if (gate?.isStopped({ thread: who.thread?.id, phone: who.number ?? who.phone, email: who.email, row: who.id }) || who.thread?.stop) { stoppedAny = true; continue }
    // They were told of all of it a moment ago, with the first row of that day.
    const row = box.one('row', fire.row!.id)!; if (days < 0 ? !wants(remindStandOf(box, row, who.id, values[0] ?? '', days)) : field && (row.told?.[who.id]?.at ?? 0) > Date.now() - AGAIN && row.told![who.id]!.turn !== `${id}.${who.id}`) continue
    const word = together.find((one) => one.who?.id === who.id) ?? { who, rows: [fire.row!], values: values.length ? values : [''] }
    const text = said(who, word.values.filter(Boolean), act.words), path = sendWord(box, word, { words: text, id, via: rule.id, took: tookFrom(box, fire, [act.words, ...(act.ready?.blanks ?? [])], text, field ? word.rows.map((one) => `${table.id}/${one.id}/${field.id}`) : []), ...(act.ready && saying ? { ready: { id: saying.id, blanks: blanksOut(saying, act.ready.blanks, (blank, tongue, dated) => said(who, word.values.filter(Boolean), blank, tongue, dated)) } } : {}) }, by)
    words ||= text
    if (path === 'hand') hand.push(who.id); else if (path === 'stop') stoppedAny = true; else if (path !== 'none') {
      const turn = box.one('turn', `${id}.${who.id}`)
      if (turn) {
        deliveries.push({ thread: turn.thread, turn: turn.id })
        made ??= { of: 'thread', id: turn.thread }
      }
    }
  }
  return { ...(words ? { words } : {}), ...(made ? { made, deliveries } : {}), ...(hand.length ? { hand } : {}), ...(!made && !hand.length && stoppedAny ? { wrong: true, why: 'stopped' } : {}) }
}
/** "@today" in a date is the day it runs. */
const meant = (value: unknown) => (value === '@today' ? dayKey(Date.now()) : value)
/** Another program is told, by whoever keeps the line to it (`server/hooks.ts`). */
export type Sends = (rule: Rule, act: Extract<Act, { do: 'send' }>, fire: Fire, words: string, runId?: string) => void
export const isWebAddress = (url: string) => /^https:\/\/[^\s/?#]+\.[^\s]+$/i.test(url.trim())

/** Execute one leaf act idempotently using deterministic IDs. */
function execLeaf(box: Box, act: Act, fire: Fire, workflow: { run: string; step: string }, by: string, now: number, lang: Lang, sends?: Sends, gate?: SendGate): Did {
  const id = `${workflow.run}.${workflow.step}`, one = would(box, act, fire)
  const on = fire.on?.of === 'row' || fire.on?.of === 'bill' || fire.on?.of === 'room' || fire.on?.of === 'thread' || fire.on?.of === 'order' ? { of: fire.on.of, id: fire.on.id } as const : undefined
  const words = one.words ?? '', took = 'words' in act ? { took: tookFrom(box, fire, [act.words], words) } : {}
  if (one.wrong) return one
  const outside = isOutsideFire(fire)
  switch (act.do) {
    case 'tell': {
      for (const to of one.who!) { const nid = `${id}.${to}`; if (!box.one('notice', nid)) box.put('notice', { id: nid, to, by, at: now, words, via: fire.rule.id, ...took, ...(on ? { on } : {}) }) }
      return one
    }
    case 'say': {
      if (!box.one('message', id)) box.put('message', { id, room: act.room, by, at: now, words, marks: {}, via: fire.rule.id, ...took, ...(fire.row ? { carries: { of: 'row', id: fire.row.id } } : {}) })
      return one
    }
    case 'set': {
      const row = fire.row && box.one('row', fire.row.id)
      if (!row) return { ...one, wrong: true, why: 'row_gone' }
      box.patch('row', row.id, { values: { ...row.values, [act.field]: meant(act.value) }, at: now, by })
      return one
    }
    case 'add': {
      if (!box.one('row', id)) {
        const table = box.one('table', act.table)!, first = table.fields[0]!, state = table.fields.find((field) => field.type === 'choice'), back = fire.row && table.fields.find((field) => field.type === 'link' && field.to === fire.row!.table)
        box.put('row', { id, table: table.id, order: Math.max(0, ...box.all('row').filter((row) => row.table === table.id).map((row) => row.order)) + 1, values: { ...(state?.options?.[0] ? { [state.id]: state.options[0].id } : {}), ...(back ? { [back.id]: [fire.row!.id] } : {}), [first.id]: words }, by, at: now, made: now, ...took, ...(outside ? { outside: true } : {}) })
      }
      return { ...one, made: { of: 'row', id } }
    }
    case 'job': {
      if (!box.one('job', id)) box.put('job', { id, workflow, agent: act.agent, title: titleOf(words), by, at: now, state: 'waiting', steps: [], lines: [line(by, words)], cost: 0, ...took, ...takenFrom(box, act.words, fire), ...(fire.on?.of === 'row' || fire.on?.of === 'room' || fire.on?.of === 'thread' ? { on: { of: fire.on.of, id: fire.on.id } } : {}) })
      return { ...one, made: { of: 'job', id } }
    }
    case 'list': {
      const of = box.one('list', act.list)!, roundId = `${of.id}.${id}`
      const existing = box.one('round', roundId)
      const round = existing ?? beginFor(box, of, fire.on?.of === 'row' || fire.on?.of === 'person' ? { of: fire.on.of, id: fire.on.id } : undefined, roundId)
      return { ...one, made: { of: 'round', id: round.id } }
    }
    case 'write': {
      if (fire.on?.of === 'order') {
        const target = orderWriteTarget(box, fire.on)
        if (target.thread) {
          if (target.thread.stop || gate?.isStopped({ thread: target.thread.id, phone: target.thread.who.phone, email: target.thread.who.handle, row: target.thread.row })) return { ...one, wrong: true, why: 'stopped' }
          if (!box.one('turn', id)) answer(box, target.thread, { id, words, via: fire.rule.id, ...took }, by)
          return { ...one, made: { of: 'thread', id: target.thread.id }, deliveries: [{ thread: target.thread.id, turn: id }] }
        }
        if (target.row) return { ...one, ...writeTo(box, act, { ...fire, row: target.row }, id, by, lang, gate) }
        return { ...one, wrong: true, why: 'no_contact' }
      }
      if (fire.row) return { ...one, ...writeTo(box, act, fire, id, by, lang, gate) }
      const thread = box.one('thread', fire.on?.id)
      if (!thread) return { ...one, wrong: true, why: 'thread_gone' }
      if (thread.stop || gate?.isStopped({ thread: thread.id, phone: thread.who.phone, email: thread.who.handle, row: thread.row })) return { ...one, wrong: true, why: 'stopped' }
      if (box.all('turn').some((turn) => turn.thread === thread.id && turn.via === fire.rule.id && turn.at > now - AGAIN && turn.id !== id)) return one
      if (!box.one('turn', id)) answer(box, thread, { id, words, via: fire.rule.id, ...took }, by)
      return { ...one, made: { of: 'thread', id: thread.id }, deliveries: [{ thread: thread.id, turn: id }] }
    }
    case 'give': { const thread = box.one('thread', fire.on?.id); if (thread) give(box, thread, one.who![0], by, thread.who.name); return one }
    case 'page': {
      if (!box.one('doc', id)) {
        const from = TEMPLATES.find((other) => other.id === act.template), said = from?.[lang]
        makeDoc(box, { id, title: words || said?.[0] || '', by, ...took, order: Math.max(0, ...under(box.all('doc'), null).map((other) => other.order)) + 1, ...(from ? { icon: from.icon, cover: from.cover, body: write(said![2]) } : {}) })
      }
      return { ...one, made: { of: 'doc', id } }
    }
    case 'send': sends?.(fire.rule, act, fire, words, workflow.run); return one
    default: return one
  }
}

/** Somebody is told when a step fails. In a list they are told once: each time one more fails, that same word says how many. */
function tellFailure(box: Box, ran: Ran, rule: Rule | undefined, act: Act, path: string, why: string, who: string[] | undefined, lang: Lang, now: number, on: Ran['on'], skipped: boolean) {
  const by = ran.fire?.by ?? rule?.by ?? box.me, vi = lang === 'vi', about = on ?? ran.on
  const row = about?.of === 'row' ? box.one('row', about.id) : undefined
  const asked = peopleOf(box, who?.length ? who : [by], { row, who: ran.fire?.who }), to = asked.length ? asked : peopleOf(box, ['*owners'], { row, who: ran.fire?.who })
  const inList = LISTED.test(path), one = inList ? placeOf(path) : path
  const failed = inList ? ran.did.filter((did) => did.path && did.state === 'skipped' && placeOf(did.path) === one) : [], items = [...new Set(failed.map((did) => did.item).filter(Boolean))]
  const step = (vi ? DOES[act.do][1] : DOES[act.do][0]), reason = whySaid(why, lang), name = rule?.name || (vi ? 'Một tự động hoá' : 'An automation')
  const words = !skipped
    ? vi ? `${name} đã dừng ở bước “${step}”: ${reason}` : `${name} stopped at “${step}”: ${reason}`
    : items.length > 1
      ? vi ? `${name}: bước “${step}” không được cho ${items.length} mục (${items.slice(0, 3).join(', ')}${items.length > 3 ? '…' : ''}). Phần còn lại vẫn chạy.` : `${name}: “${step}” did not work for ${items.length} (${items.slice(0, 3).join(', ')}${items.length > 3 ? '…' : ''}). The others went on.`
      : vi ? `${name}: bước “${step}” không được${items[0] ? ` cho ${items[0]}` : ''}: ${reason}. Phần còn lại vẫn chạy.` : `${name}: “${step}” did not work${items[0] ? ` for ${items[0]}` : ''}: ${reason}. The rest went on.`
  for (const id of to) box.put('notice', { id: `${ran.id}.fail.${one}.${id}`, to: id, by, at: now, words, via: ran.rule, ...(about && about.of !== 'person' ? { on: { of: about.of, id: about.id } } : {}) })
}

/** Upsert a `Did` entry by `path` so retries update the same road entry instead of duplicating it. */
function putDid(dids: readonly Did[], entry: Did): Did[] {
  const at = entry.path ? dids.findIndex((one) => one.path === entry.path) : -1
  return at >= 0 ? dids.map((one, idx) => (idx === at ? entry : one)) : [...dids, entry]
}

/** What a step is about: the row of the list it stands in, or whatever set the rule off. */
function fireFromRan(box: Box, ran: Ran, rule: Rule, frame: Seq, path: string): Fire {
  const on = frame.on ?? ran.on, row = frame.row ? box.one('row', frame.row) : on?.of === 'row' ? box.one('row', on.id) : undefined
  return {
    rule, id: `${ran.id}.${path}`, on, row, who: ran.fire?.who,
    facts: { ...(ran.fire?.facts ?? {}), ...(frame.facts ?? {}) },
    outside: Boolean(ran.fire?.outside || row?.outside),
    chain: ran.fire?.chain ?? [ran.rule],
  }
}
/** What a branch goes on with from where it stands. */
const within = (top: Seq) => ({ ...(top.on ? { on: top.on } : {}), ...(top.row ? { row: top.row } : {}), ...(top.label ? { label: top.label } : {}), ...(top.facts ? { facts: top.facts } : {}) })
/** Out of the item it is at, to the next one of the list. False: it is in no list whose items are somebody of their own. */
function nextItem(cursor: RunFrame[], top: Seq): boolean {
  if (!top.on) return false
  while (cursor.length && cursor.at(-1)!.kind !== 'each') cursor.pop()
  return cursor.length > 0
}

/** Goes on with a run until it is over, waits, or has done `maxSteps`. What the steps make and where the run stands are written down as
 *  one edit: a server that stops in between has either all of it or none, so nothing is done twice and nothing is left out. */
export function stepRun(box: Box, ranId: string, lang: Lang = box.one('house', 'house')?.lang ?? 'en', sends?: Sends, gate: SendGate = defaultGate(box), now = Date.now(), maxSteps = 2000): Ran | undefined {
  const begun = box.one('ran', ranId)
  if (!begun || begun.state !== 'running') return begun
  box.quietly(() => {
    const at = { ran: begun }
    try { walk(box, at, lang, sends, gate, now, maxSteps) } catch (error) {
      console.error(error)
      at.ran = { ...at.ran, state: 'failed', why: 'error', failedAt: undefined, wait: undefined }
    }
    box.put('ran', { ...at.ran, updated: now })
  })
  return box.one('ran', ranId)
}

function walk(box: Box, at: { ran: Ran }, lang: Lang, sends: Sends | undefined, gate: SendGate, now: number, maxSteps: number) {
  const set = (part: Partial<Ran>) => { at.ran = { ...at.ran, ...part } }
  const note = (did: Did, part: Partial<Ran> = {}) => set({ did: putDid(at.ran.did, did), ...part })
  for (let steps = 0; steps < maxSteps;) {
    const { ran } = at, rule = box.one('rule', ran.rule)
    if (!rule || !rule.on) return set({ state: 'stopped', why: 'rule_off', wait: undefined })
    const cursor = [...(ran.cursor ?? [])], top = cursor.at(-1)
    if (!top) return set({ state: 'done', cursor: [], wait: undefined })
    if (top.kind === 'each') {
      const item = top.items[top.at]
      if (!item) { cursor.pop(); set({ cursor }); continue }
      cursor[cursor.length - 1] = { ...top, at: top.at + 1 }
      cursor.push({
        kind: 'seq', path: `${top.path}[${top.at}]`, acts: top.then, at: 0, ...(item.row ? { row: item.row } : {}), ...(item.label ? { label: item.label } : {}),
        // A row of a list is whom its steps are about; a line of an order still belongs to whoever ordered.
        ...(item.kind === 'row' && item.row ? { on: { of: 'row' as const, id: item.row } } : top.on ? { on: top.on } : {}),
        facts: { index: String(top.at + 1), of: String(top.items.length), ...(item.facts ?? {}) },
      })
      set({ cursor }); continue
    }
    const act = top.acts[top.at]
    if (!act) { cursor.pop(); set({ cursor }); continue }
    const path = top.path ? `${top.path}.${top.at}` : String(top.at), had = ran.did.find((one) => one.path === path)
    const onward = () => { cursor[cursor.length - 1] = { ...top, at: top.at + 1 } }
    if (had && (had.state === 'done' || had.state === 'skipped')) { onward(); set({ cursor }); continue }
    steps += 1

    const fire = fireFromRan(box, ran, rule, top, path), base = { id: act.id, do: act.do, path, at: now, ...(top.label ? { item: top.label } : {}) } as Did
    const fails = (why: string, partial: Did = base, tries = 1) => stepFailed(box, at, rule, act, top, cursor, { ...partial, ...base, tries, wrong: true, why }, lang, now)
    const pause = (wait: Omit<RunWait, 'step' | 'since'>, did: Partial<Did> = {}) => note({ ...base, state: 'waiting', until: wait.until, ...did }, { state: 'waiting', generation: (ran.generation ?? 0) + 1, wait: { step: path, since: now, ...wait }, fire: { ...(ran.fire ?? { facts: {} }), ...(act.do === 'wait' ? { waited: true } : {}) } })

    if (act.do === 'wait') {
      const { for: how } = act
      if (how.is === 'until') return pause({ is: 'event', event: how.event, until: now + unitMs(how.count, how.unit) }, { why: how.event.is })
      if (how.is === 'for') return pause({ is: 'time', until: now + unitMs(how.count, how.unit) })
      const table = fire.row && box.one('table', fire.row.table), field = table?.fields.find((one) => one.id === how.field), until = morningOf(fire.row && field ? read(box, table!, fire.row, field) : undefined, how.days)
      if (until === undefined) { if (fails('missing_date')) return; continue }
      if (until > now) return pause({ is: 'time', until })
      onward(); note({ ...base, state: 'done', until }, { cursor, fire: { ...(ran.fire ?? { facts: {} }), waited: true } }); continue
    }
    if (act.do === 'if') {
      // An agent it asks about may still be at work: what it answers decides the road, so the run waits for it.
      const busy = had?.state === 'waiting' && (had.until ?? 0) <= now ? undefined : busyJob(box, act.checks, ran.did)
      if (busy) return pause({ is: 'event', event: { is: 'job', id: busy.id }, until: now + JOB_WAIT }, { why: 'job' })
      const yes = evalChecks(box, act.checks, act.any, { row: fire.row, facts: fire.facts, did: ran.did }), road = yes ? act.yes : act.no ?? []
      onward()
      if (road.length) cursor.push({ kind: 'seq', path: `${path}.${yes ? 'yes' : 'no'}`, acts: road, at: 0, ...within(top) })
      note({ ...base, state: 'done', outcome: yes ? 'yes' : 'no' }, { cursor, wait: undefined }); continue
    }
    if (act.do === 'each') {
      const { items, total, wrong } = resolveEach(box, act.over, fire.on)
      if (wrong) { if (fails(wrong)) return; continue }
      const capped = total > MAX_EACH
      onward()
      if (items.length && act.then.length) cursor.push({ kind: 'each', path, over: act.over, then: act.then, items, at: 0, total, ...(top.on ? { on: top.on } : {}) })
      note({ ...base, state: 'done', count: items.length, total, ...(capped ? { capped, words: lang === 'vi' ? `${MAX_EACH} mục đầu trong ${total}` : `The first ${MAX_EACH} of ${total}` } : {}) }, { cursor }); continue
    }
    // Whoever said stop is not written to. In a list that is one of many: the others still are.
    const stopped = () => {
      if (!nextItem(cursor, top)) { note({ ...base, state: 'stopped', why: 'stopped' }, { state: 'stopped', why: 'stopped', wait: undefined }); return true }
      note({ ...base, state: 'stopped', why: 'stopped' }, { cursor, wait: undefined }); return false
    }
    // Quiet hours and the stop list hold after a wait too.
    if (act.do === 'write' && ran.fire?.waited) {
      if (targetStopped(box, fire.on, gate)) { if (stopped()) return; continue }
      const quiet = gate.quietEnd(now)
      if (quiet > 0) return pause({ is: 'quiet', until: quiet }, { why: 'quiet' })
    }
    const tries = (had?.tries ?? 0) + 1
    let did: Did
    try { did = execLeaf(box, act, fire, { run: ran.id, step: path }, ran.fire?.by ?? rule.by, now, lang, sends, gate) } catch (error) { console.error(error); did = { id: act.id, do: act.do, wrong: true, why: 'error' } }
    if (did.wrong && did.why === 'stopped') { if (stopped()) return; continue }
    if (did.wrong) { if (fails(did.why ?? 'missing', did, tries)) return; continue }
    onward(); note({ ...did, ...base, tries, state: 'done' }, { cursor, wait: undefined })
  }
}

/** Try again, go on without it, or stop: as the step says, and never in silence. True when the run stops or waits here.
 *  Where nobody chose, a list goes on with its other items, and anything else stops. */
function stepFailed(box: Box, at: { ran: Ran }, rule: Rule, act: Act, top: Seq, cursor: RunFrame[], did: Did, lang: Lang, now: number): boolean {
  const { ran } = at, how: OnFail = act.onFail ?? (LISTED.test(did.path!) ? { is: 'skip' } : { is: 'stop' }), why = did.why!, tries = did.tries ?? 1
  if (how.is === 'retry' && tries <= how.times) {
    const until = now + (how.wait ?? RETRY_WAIT)
    at.ran = { ...ran, state: 'waiting', generation: (ran.generation ?? 0) + 1, wait: { step: did.path!, is: 'retry', until, since: now, tries, why }, did: putDid(ran.did, { ...did, state: 'waiting', until }) }
    return true
  }
  const skip = how.is === 'skip' || (how.is === 'retry' && how.then === 'skip')
  if (skip) cursor[cursor.length - 1] = { ...top, at: top.at + 1 }
  at.ran = { ...ran, wait: undefined, did: putDid(ran.did, { ...did, state: skip ? 'skipped' : 'failed' }), ...(skip ? { cursor } : { state: 'failed' as const, why, failedAt: did.path }) }
  tellFailure(box, at.ran, rule, act, did.path!, why, how.who, lang, now, top.on, skip)
  return !skip
}

/** Whether an edit can matter to a run that waits. Everything else in the house goes by without a look at each of them. */
function touches(ran: Ran, { of, item, now, was }: Change): boolean {
  const { on, wait } = ran, frame = ran.cursor?.at(-1), own = frame?.kind === 'seq' ? frame.on : undefined, is = (kind: 'row' | 'order' | 'bill') => (on?.of === kind && on.id === item) || (own?.of === kind && own.id === item)
  switch (of) {
    case 'rule': return item === ran.rule
    case 'row': return is('row')
    case 'order': return is('order')
    case 'bill': return is('bill') || ran.fire?.facts.bill_id === item || (on?.of === 'order' && (now as Bill | null)?.order === on.id)
    case 'turn': return !was && (now as Turn | null)?.way === 'in' && wait?.event?.is === 'answer'
    case 'thread': return !!(now as Thread | null)?.stop && !(was as Thread | null)?.stop
    case 'job': return wait?.event?.is === 'job' && wait.event.id === item
    default: return false
  }
}

/** Goes on with every run whose time has come or whose event has happened, and ends those that have nothing left to wait for. */
export interface Wake { runId: string; generation: number; stepPath: string; jobId: string; answered: boolean }
export function wakeWaiting(box: Box, change?: Change, now = Date.now(), sends?: Sends, gate: SendGate = defaultGate(box), onResume: (chain: string[], runIt: () => void) => void = (_, runIt) => runIt(), indexed?: Wake[]): number {
  const lang = box.one('house', 'house')?.lang ?? 'en', heard = lastHeard(box)
  let count = 0
  const targets = indexed ? new Map(indexed.map(one => [one.runId, one])) : undefined
  const ids = targets?.keys() ?? box.all('ran').filter(one => (one.state === 'waiting' || one.state === 'running') && (!change || touches(one, change))).map(one => one.id)
  for (const id of ids) {
    // What one run does can wake another, so each is read again when its turn comes.
    const ran = box.one('ran', id)
    if (!ran || (ran.state !== 'waiting' && ran.state !== 'running')) continue
    const target = targets?.get(id)
    if (target && (target.generation !== (ran.generation ?? 0) || target.stepPath !== (ran.wait?.step ?? '')
      || target.jobId !== (ran.wait?.event?.is === 'job' ? ran.wait.event.id : ''))) continue
    const why = cancelReason(box, ran, gate)
    if (why) { box.quietly(() => box.patch('ran', id, { state: 'stopped', why, wait: undefined, updated: now })); count += 1; continue }
    const goOn = (part: Partial<Ran> = {}) => {
      box.quietly(() => box.patch('ran', id, { ...part, state: 'running', wait: undefined, updated: now }))
      onResume(ran.fire?.chain ?? [ran.rule], () => { stepRun(box, id, lang, sends, gate, now) }); count += 1
    }
    // The server stopped in the middle, or this run had many steps: on from where it stands.
    if (ran.state === 'running') { if (!change) goOn(); continue }
    const { wait } = ran, cursor = [...(ran.cursor ?? [])], top = cursor.at(-1)
    if (!wait || top?.kind !== 'seq') continue
    const act = top.acts[top.at], on = top.on ?? ran.on, late = !change && now >= wait.until
    if (!act) continue
    if (top.on && !itemStands(box, top.on, ran, gate)) { nextItem(cursor, top); goOn({ cursor, did: putDid(ran.did, { id: act.id, do: act.do, path: wait.step, at: now, state: 'stopped', why: 'stopped', ...(top.label ? { item: top.label } : {}) }) }); continue }
    if (wait.is === 'event') {
      const met = target?.answered || eventMet(box, on, wait.event!, wait.since, target ? () => 0 : heard, change)
      if (!met && !late) continue
      if (act.do !== 'wait' || act.for.is !== 'until') { goOn(); continue }
      const road = met ? act.for.met : act.for.else
      cursor[cursor.length - 1] = { ...top, at: top.at + 1 }
      if (road?.length) cursor.push({ kind: 'seq', path: `${wait.step}.${met ? 'met' : 'else'}`, acts: road, at: 0, ...within(top) })
      goOn({ cursor, did: putDid(ran.did, { id: act.id, do: 'wait', path: wait.step, at: now, state: 'done', outcome: met ? 'met' : 'timeout', until: wait.until, ...(top.label ? { item: top.label } : {}) }) })
    } else if (!late) continue
    else if (wait.is === 'quiet' && gate.quietEnd(now) > 0) box.quietly(() => box.patch('ran', id, { wait: { ...wait, until: gate.quietEnd(now) }, updated: now }))
    else if (wait.is === 'time') {
      cursor[cursor.length - 1] = { ...top, at: top.at + 1 }
      goOn({ cursor, did: putDid(ran.did, { id: act.id, do: 'wait', path: wait.step, at: now, state: 'done', until: wait.until, ...(top.label ? { item: top.label } : {}) }) })
    } else goOn()
  }
  return count
}

/** Manually stop a waiting or running automation run ("stop this one"). */
export function stopRun(box: Box, ranId: string, now = Date.now()): Ran | undefined {
  const ran = box.one('ran', ranId)
  if (!ran || ran.state === 'done' || ran.state === 'stopped') return ran
  box.quietly(() => box.patch('ran', ranId, { state: 'stopped', why: 'manual', wait: undefined, updated: now }))
  return box.one('ran', ranId)
}

/** Retry a failed automation run starting at the exact step that failed ("try again from here"). */
export function retryRun(
  box: Box,
  ranId: string,
  lang: Lang = box.one('house', 'house')?.lang ?? 'en',
  sends?: Sends,
  gate: SendGate = defaultGate(box),
  now = Date.now(),
): Ran | undefined {
  const ran = box.one('ran', ranId)
  if (!ran || ran.state !== 'failed') return ran
  const failedAt = ran.failedAt
  const resetDid = ran.did.map((one) => (failedAt && one.path === failedAt ? { ...one, tries: 0, wrong: undefined, why: undefined, state: 'waiting' as const } : one))
  box.quietly(() => box.patch('ran', ranId, { state: 'running', why: undefined, failedAt: undefined, wait: undefined, did: resetDid, updated: now }))
  return stepRun(box, ranId, lang, sends, gate, now)
}

function atLimit(box: Box, rule: Rule, now: number) {
  const limit = rule.when.is === 'day' ? 10 * MOST : MOST
  return box.all('ran').filter(one => one.rule === rule.id && one.at > now - 600_000).length >= limit
}

/** A hash alone cannot authorize a new operation. Compare the entire program to the local, versioned vocabulary. */
function admitted(rule: Rule, table?: Table): CompiledRule | undefined {
  const plan = rulePlan(rule.compiled?.ruleId)
  if (!plan || !table || rule.then.length || !table.fields.some(f => f.id === plan.ops[1].field && (f.type === 'text' || f.type === 'long'))) return
  const { when } = rule
  if (when.is === 'low' && !stockOf(table)) return
  if ('field' in when && !table.fields.some(f => f.id === when.field)) return
  if (!Object.entries(plan.inputSchema).every(([id, type]) => table.fields.some(f => f.id === id && f.type === type))) return
  const expected = { ...plan, sealSha256: sha256(canonical(plan)) }
  if (canonical(rule.compiled) === canonical(expected)) return expected
}

/** Policy 1 permits one local note under the active owner. No sends, jobs, recorded author credentials or fallback actions. */
function runCompiled(box: Box, fire: Fire, lang: Lang, now: number): CompiledResult {
  const { rule, on, id } = fire, table = tableOf(box, rule), plan = admitted(rule, table)
  if (!table || !plan) return { status: 'rejected' }
  const principal = box.me
  const allowed = () => {
    const live = box.one('rule', rule.id)
    return !box.still && !box.app && box.me === principal && isOwner(box.one('person', principal))
      && live?.on && live === rule && live.compiled?.sealSha256 === plan.sealSha256
  }
  if (!allowed()) return { status: 'denied' }
  if (box.one('ran', id)) return { status: 'already_ran' }
  const row = on?.of === 'row' && box.one('row', on.id)
  if (!row || row.table !== table.id || !suits(box, rule, table, row)) return { status: 'needs_decision' }
  const draft = draftNote(plan, row.values)
  if (!draft || !plan.branches.some(branch => branch === draft.branch)) return { status: 'needs_decision' }
  if (atLimit(box, rule, now)) return { status: 'denied' }
  const act: Act = { ...plan.ops[1], id: 'note', value: draft.note }
  let done = false
  box.quietly(() => {
    if (!allowed()) return
    const did = execLeaf(box, act, { ...fire, row }, { run: id, step: act.id }, principal, now, lang)
    if (!allowed()) return
    box.put('ran', { id, rule: rule.id, at: now, on, did: [did] })
    done = true
  })
  return done ? { status: 'done', branch: draft.branch } : { status: 'denied' }
}

/** Does it, once, as one thing that undo leaves alone. A rule that waits, branches or goes through a list is written down first and walked step by step. */
export function run(box: Box, given: Fire, lang: Lang = box.one('house', 'house')?.lang ?? 'en', sends?: Sends, gate: SendGate = defaultGate(box), maxSteps?: number) {
  const { rule } = given, now = Date.now()
  if ('compiled' in rule) return runCompiled(box, given, lang, now)
  if (box.one('ran', given.id)) return
  if (atLimit(box, rule, now)) {
    box.quietly(() => { box.patch('rule', rule.id, { on: false }); box.put('notice', { id: `${rule.id}.stopped.${dayKey(now)}`, to: rule.by, by: rule.by, at: now, via: rule.id, words: lang === 'vi' ? `Đã dừng một tự động hoá: nó chạy ${MOST} lần trong mười phút` : `An automation was stopped: it ran ${MOST} times in ten minutes` }) })
    return
  }
  const fire = withTimes(box, given)
  if (hasFlow(rule.then)) {
    const steps = cloneActs(rule.then)
    const chain = [...new Set([...(fire.chain ?? []), rule.id])]
    const outside = isOutsideFire(fire)
    // Write the run down BEFORE running step 0 so a stopped server picks up here and keeps frozen steps
    box.quietly(() => {
      box.put('ran', {
        id: fire.id,
        rule: rule.id,
        at: now,
        updated: now,
        ...(fire.on ? { on: fire.on } : {}),
        did: [],
        state: 'running',
        steps,
        fire: { ...(fire.who ? { who: fire.who } : {}), facts: { ...fire.facts }, ...(outside ? { outside: true } : {}), chain, by: rule.by },
        cursor: [{ kind: 'seq', path: '', acts: steps, at: 0 }],
      })
    })
    stepRun(box, fire.id, lang, sends, gate, now, maxSteps)
    return
  }
  box.quietly(() => {
    const did = rule.then.map((act): Did => execLeaf(box, act, fire, { run: fire.id, step: act.id }, rule.by, now, lang, sends, gate))
    box.put('ran', { id: fire.id, rule: rule.id, at: now, ...(fire.on ? { on: fire.on } : {}), did })
  })
}

/** A run to look at before it is switched on: on a row picked, or on the newest one it would suit. */
export function example(box: Box, rule: Rule, picked?: string): Fire | null { const fire = lookAt(box, rule, picked); return fire && withTimes(box, fire) }
function lookAt(box: Box, rule: Rule, picked?: string): Fire | null {
  const { when } = rule, table = tableOf(box, rule)
  if (table) {
    const rows = box.all('row').filter((row) => row.table === table.id && !row.bin).sort((a, z) => z.made - a.made || z.at - a.at)
    const row = rows.find((one) => one.id === picked) ?? rows.find((one) => suits(box, rule, table, one)) ?? rows[0]
    return row ? ofRow(box, rule, row, '.look') : null
  }
  const person = box.all('person').find((one) => !one.agent && one.id !== box.me) ?? box.one('person', box.me)
  const currency = box.one('house', 'house')?.currency ?? 'USD'
  if (when.is === 'off') { const one = box.all('leave').at(-1); return one ? fromLeave(box, rule, one) : person ? fromLeave(box, rule, { id: 'look', who: person.id, from: inDays(7), until: inDays(11), kind: 'holiday', state: 'asked', at: 0 }) : null }
  if (when.is === 'late') { const bills = box.all('bill').filter((one) => one.way === 'in'), one = bills.find((bill) => bill.state === 'sent' && bill.due < inDays(0)) ?? bills[0]; return one ? fromBill(box, rule, one) : null }
  if (when.is === 'joins') return person ? fromPerson(box, rule, person) : null
  if (when.is === 'writes') { const all = box.all('turn').filter((one) => one.way === 'in' && one.words).sort((a, z) => z.at - a.at), one = all.find((turn) => !when.words.trim() || holds(turn.words, when.words)) ?? all[0]; return one ? fromTurn(box, rule, one) : null }
  if (when.is === 'said') { const room = box.all('room').find((one) => one.id === when.room) ?? box.all('room')[0]; return room && person ? fromWords(box, rule, { id: 'look', room: room.id, by: person.id, at: 0, words: when.words.split(',')[0]!.trim(), marks: {} }) : null }
  if (when.is === 'quote') {
    const orders = box.all('order').filter((one) => one.quote).sort((a, z) => z.at - a.at)
    const one = orders.find((order) => order.id === picked) ?? orders.find((order) => order.quote?.step === 'sent') ?? orders[0]
    if (one) return fromQuote(box, rule, one, '.look')
    return ({ rule, id: 'look', facts: { who: person?.name ?? 'Customer', number: 'Q1001', amount: minor(120_000, currency), title: 'Quote' } })
  }
  if (when.is === 'asked') {
    const orders = box.all('order').filter((one) => one.asked?.score !== undefined).sort((a, z) => z.at - a.at)
    const one = orders.find((order) => order.id === picked) ?? orders.find((order) => (order.asked?.score ?? 5) <= 2) ?? orders[0]
    if (one) return fromAskedOrder(box, rule, one)
    const thread = box.all('thread').find((each) => each.asked?.score !== undefined)
    if (thread) return fromAskedThread(box, rule, thread)
    return ({ rule, id: 'look', facts: { who: person?.name ?? 'Customer', number: 'O1001', score: '2', words: 'Delivery arrived late.' }, outside: true })
  }
  if (when.is === 'hook') {
    // What another program will say is not known here: each name stands for itself.
    const asked = allActs(rule.then).flatMap((act) => ('words' in act ? [...act.words.matchAll(/\{([^{}]+)\}/g)].map(([, name]) => name!.trim()) : []))
    return { rule, id: 'look', facts: Object.fromEntries(asked.map((name) => [fold(name), `[${name}]`])), outside: true }
  }
  return { rule, id: 'look', facts: {} }
}
const FACTS: Record<string, [string[], string[]]> = {
  off: [['Who', 'From', 'Until', 'Note'], ['Ai', 'Từ', 'Đến', 'Ghi chú']],
  late: [['Who', 'Number', 'Amount', 'Due'], ['Ai', 'Số', 'Số tiền', 'Hạn']],
  joins: [['Who', 'Role'], ['Ai', 'Vai trò']],
  said: [['Who', 'Words'], ['Ai', 'Lời']],
  round: [['Today'], ['Hôm nay']],
  writes: [['Who', 'Words'], ['Ai', 'Lời']],
  hook: [['Words'], ['Lời']],
  quote: [['Who', 'Number', 'Amount', 'Title'], ['Ai', 'Số', 'Số tiền', 'Tiêu đề']],
  asked: [['Who', 'Number', 'Score', 'Words'], ['Ai', 'Số', 'Điểm', 'Lời']],
}
/** The names that may stand in braces. A program's own are known once it has sent something. */
export const factsOf = (box: Box, rule: Rule, lang: Lang): string[] => {
  const table = tableOf(box, rule), came = rule.when.is === 'hook' ? rule.calls?.find((one) => one.names?.length)?.names : undefined
  if (came) return [...came]
  if (table) return [...table.fields.filter((one) => !['picture', 'file'].includes(one.type)).map((one) => one.name), lang === 'vi' ? 'Số lần' : 'Times']
  return FACTS[rule.when.is]?.[lang === 'vi' ? 1 : 0] ?? []
}
export const DOINGS: Doing[] = ['tell', 'say', 'set', 'add', 'job', 'list', 'page', 'write', 'give', 'send', 'wait', 'if', 'each']
/** Changing a row needs a row, and writing to a customer one who wrote, or a row/order that is for somebody. */
export const canDo = (rule: Pick<Rule, 'when'>, act: Doing, depth = 0, hasRow = 'table' in rule.when) => {
  if (act === 'if' && depth >= MAX_IF_DEPTH) return false
  if (act === 'set') return hasRow
  if (act === 'give') return rule.when.is === 'writes'
  if (act === 'write') return rule.when.is === 'writes' || rule.when.is === 'quote' || rule.when.is === 'asked' || hasRow
  return true
}

/** Validate a list of acts recursively (including depth <= 3 for `if`, wait targets, and `each` targets). */
function actsWhole(box: Box, rule: Rule, acts: readonly Act[], depth: number, tableId?: string): boolean {
  if (!acts.length) return false
  const table = tableId ? box.one('table', tableId) : undefined
  return acts.every((act) => {
    if (act.do === 'wait') {
      if (act.for.is === 'day') return !!table?.fields.some((one) => one.id === (act.for as { field: string }).field && one.type === 'date')
      if (act.for.count <= 0) return false
      if (act.for.is === 'until') {
        const metOk = !act.for.met?.length || actsWhole(box, rule, act.for.met, depth, tableId)
        const elseOk = !act.for.else?.length || actsWhole(box, rule, act.for.else, depth, tableId)
        return metOk && elseOk
      }
      return true
    }
    if (act.do === 'if') {
      if (depth + 1 > MAX_IF_DEPTH || !act.checks.length) return false
      const yesOk = actsWhole(box, rule, act.yes, depth + 1, tableId)
      const noOk = !act.no?.length || actsWhole(box, rule, act.no, depth + 1, tableId)
      return yesOk && noOk
    }
    if (act.do === 'each') {
      if (act.over.is === 'rows' && !box.one('table', act.over.table)) return false
      return actsWhole(box, rule, act.then, depth, act.over.is === 'rows' ? act.over.table : tableId)
    }
    return ('words' in act ? !!act.words.trim() || (act.do === 'page' && !!act.template) : true)
      && (act.do !== 'tell' || act.who.length > 0)
      && (act.do !== 'send' || isWebAddress(act.url))
      && !((act.do === 'say' && !box.one('room', act.room)) || (act.do === 'add' && !box.one('table', act.table)) || (act.do === 'job' && !box.one('person', act.agent)) || (act.do === 'list' && !box.one('list', act.list)) || (act.do === 'set' && !act.field))
  })
}

/** Everything that stands between a rule and running: said beside the switch. */
export const isWhole = (box: Box, rule: Rule) =>
  'compiled' in rule ? !!admitted(rule, tableOf(box, rule)) : rule.then.length > 0
  && (!('table' in rule.when) || !!tableOf(box, rule))
  && (rule.when.is !== 'low' || !!stockOf(tableOf(box, rule)))
  && (!('field' in rule.when) || !!tableOf(box, rule)?.fields.some((one) => one.id === (rule.when as { field: string }).field))
  && (rule.when.is !== 'said' || !!rule.when.words.trim())
  && (rule.when.is !== 'hook' || !!rule.when.key.trim())
  && actsWhole(box, rule, rule.then, 0, 'table' in rule.when ? rule.when.table : undefined)
