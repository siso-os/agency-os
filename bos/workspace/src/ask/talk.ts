// origin: siso build. One conversation per person: it goes on while the page changes and when the panel is shut. Who answers, in this order: the business's own
// rows, for a question we know; its handbook, for how things are done; a model, where one is connected; and else it says that it does not know.
// Every turn ends in exactly one state, and only `done` ever stands for an answer that came through whole.
import { useSyncExternalStore } from 'react'
import type { Box } from '../base/box.ts'
import { foldVi } from '../base/fold.ts'
import { rowName } from '../base/href.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Change, type Doc, type Kind, type Person } from '../base/model.ts'
import { type Told, readableDocs, textOf, dayKey, answerTo } from './from.ts'
import type { Module } from '../modules.tsx'
import { answered } from './sign.ts'
import { alike, asksHour, otherWays, saysHour, tellingOf, tellsAt, tellsIt, wordsOnce, worthAmong } from './bears.ts'
import { namedIn, type Named } from './named.ts'
import { elsewhen, whenIn } from './when.ts'
import { isOn } from '../own/block.ts'
import { rememberMiss } from '../ways/missing.ts'
import { searchHandbook } from '../ways/passages.ts'
import { maybeVi, type Answer } from './answer.ts'
import { meansThis, type About, type Scope } from './about.ts'
import { ANSWERS } from './answers/all.ts'
import { asOwn, partOf, type Part } from './sight.ts'
import { carry, undo, type Back, type End, type Plan } from './deed.ts'
import { readTalks, writeTalks } from './keep.ts'
import { context, look, type Line } from './look.ts'

export interface Step { id: string; what: string; state: 'running' | 'done' | 'failed' }
/** A yes that was said here: what was read, what the book says came of it, and what to take back. Without an `end` it is still going. */
export interface Acted { plan: Plan; at: number; end?: End; laid?: Change[]; back?: Back | { is: 'going' } }
export interface Turn {
  id: string; asked: string; at: number
  /** `lost`: nothing here answers it. `shut`: it stands on a page that is not open to them. */
  state: 'reading' | 'saying' | 'done' | 'stopped' | 'broke' | 'lost' | 'shut'
  by?: 'rows' | 'docs' | 'model' | 'found'
  say: string; steps: Step[]; found: Line[]
  parts?: Answer['parts']; read?: Answer['read']; from?: Answer['from']; next?: string[]
  /** The guide that says how, where one is clearly meant. */
  told?: string
  /** Which page it stands on, and why it is not told: not theirs to open, out of use, or a sum of what they see only in part. */
  shut?: { place: string; why: 'role' | 'off' | 'part' }
  /** The question went to the owners. */
  passed?: boolean
  /** The one thing the page was about when it was asked, and whether it was answered for that or for the whole business. */
  about?: About; scope: Scope
  /** What was agreed to under it, by what it was asked as. */
  did?: Record<string, Acted>
  /** The lines of the handbook that answer it, by where they stand: read from the page each time, so a page that was corrected says the right thing here too. */
  quotes?: { doc: string; block: string }[]
}
export interface Around { modules: Module[]; near: Told; about?: About; /** What they said themselves; left out, the words decide. */ scope?: Scope }

const plainOf = (words: string) => foldVi(words.replace(/[?!.,;:"“”]+/g, ' ').replace(/[’`]/g, "'"))
/** Which of the two a question means. One we know is about the business unless it names the one on the page; anything else is asked while looking at it. */
export function scopeOf(words: string, about: About | undefined, lang: Parameters<typeof maybeVi>[1]): Scope {
  if (!about) return 'all'
  if (!words.trim() || meansThis(words, about)) return 'this'
  const plain = plainOf(words); return ANSWERS.some((one) => one.is(plain, maybeVi(words, lang))) ? 'all' : 'this'
}

/** What a page would wait for is waited for here, so a question asked on Home can read rows Home never loaded. */
async function ready(box: Box, kinds: readonly Kind[]): Promise<void> {
  for (let n = 0; n < 12; n += 1) { try { box.require(kinds); return } catch (wait) { if (typeof (wait as Promise<unknown>)?.then !== 'function') throw wait; await wait } }
}

/** This long after the last word it is still the same conversation. */
const SITTING = 4 * 3_600_000
/** Words that ask how something is done here, and say nothing of what. */
const MANNER = /\b(handle|handling|manage|deal with|go about|process|treat|sort out|our|policy|policies|rules?|procedure|xu ly|quy dinh|quy trinh)\b/gi
/** The same as people write them. */
const BARE = /(?<![\p{L}\p{N}])(handle|handling|manage|deal with|go about|process|treat|sort out|our|policy|policies|rules?|procedure|xử lý|quy định|quy trình|xu ly|quy dinh|quy trinh)(?![\p{L}\p{N}])/giu
/** What of an answer is open to them, in what they ask. */
const openOf = (box: Box, me: Person, { whole }: (typeof ANSWERS)[number], plain: string, of?: string): Part | undefined => (whole ? partOf(box, me, typeof whole === 'function' ? whole(plain) : whole, of) : undefined)
/** "How much did I sell?" is about one of us as well. An owner who says it means the shop. */
const I = /(?<![\p{L}\p{N}])(I|my|me|mine|tôi)(?![\p{L}\p{N}])|^toi (da |dang )?(ban|co ca)\b/iu
const timesOf = (box: Box) => ({ today: dayKey(Date.now()), now: Date.now(), nameOf: (row: string) => rowName(box, row) })
/** Three things worth asking on this page now, each from its own rows: those of this place first, and nothing that would find nothing. */
export function offersOn(box: Box, place: string, modules: Module[], about?: About): { id: string; place: string; words: string; line?: string }[] {
  const me = box.one('person', box.me), house = box.one('house', 'house'); if (!me || !house) return []
  const open = ANSWERS.filter((one) => one.offer && modules.some((each) => each.id === one.place)), rank = (one: (typeof ANSWERS)[number]) => { const n = one.at?.indexOf(place) ?? -1; return n < 0 ? 99 : n }, out: ReturnType<typeof offersOn> = []
  for (const one of [...open].sort((a, z) => rank(a) - rank(z))) {
    if (out.length === 5) break
    // A page that is still fetching its rows has no question yet, rather than a wrong one.
    try { box.require(one.kinds); const part = openOf(box, me, one, ''), said = part?.is === 'closed' ? undefined : one.offer!({ box, ...(about ? { about } : {}), words: '', plain: '', lang: house.lang, me, modules, ...timesOf(box) }); if (said) out.push({ id: one.id, place: one.place, ...said, ...(part && said.line ? { line: `${house.lang === 'vi' ? 'Của bạn' : 'Yours'}: ${said.line}` } : {}) }) } catch { /* Not here yet. */ }
  }
  return out
}

/** What the handbook says to it: a page that is this very question, else the lines that bear on it, three at the most and the best first, else the one page
 *  that is clearly about it. Its own search finds them; whether they bear on the question is asked once more, by the words that tell it apart. */
function handbook(box: Box, asked: string, plain: string): { told: string } | { quotes: { doc: string; block: string }[] } | undefined {
  const docs = readableDocs(box), plainly = plain.replace(/\s+/g, ' ').trim(), very = docs.find((one) => [one.title, ...(one.asked ?? [])].some((name) => plainOf(name).replace(/\s+/g, ' ').trim() === plainly)); if (very) return { told: very.id }
  const bare = asked.replace(BARE, ' ').replace(/\s+/g, ' ').trim(), telling = tellingOf(bare).length ? tellingOf(bare) : tellingOf(asked); if (!telling.length) return undefined
  const page = (one: Doc) => wordsOnce(one, () => `${one.title} ${(one.asked ?? []).join(' ')} ${textOf(one.body)}`), worth = worthAmong(docs.map(page)), hour = asksHour(plain)
  // Asked for an hour, only what says one is an answer. What a word is worth is still counted over every page.
  const fit = hour ? docs.filter((one) => saysHour(textOf(one.body))) : docs, told = answerTo(fit, asked)?.doc
  const named = fit.map((one) => ({ one, sure: Math.max(...[one.title, ...(one.asked ?? [])].map((name) => alike(telling, name, worth))) })).sort((a, z) => z.sure - a.sure)[0]; if (named && named.sure >= .7 && (telling.length > 1 || worth(telling[0]!) >= tellsAt(docs.length))) return { told: named.one.id }
  for (const sought of [asked, plain.replace(MANNER, ' ').replace(/\s+/g, ' ').trim(), ...otherWays(asked)]) {
    const hits = sought ? searchHandbook(box, sought).filter(({ doc, quote }) => (!hour || saysHour(quote)) && tellsIt(telling, `${doc.title} ${(doc.asked ?? []).join(' ')} ${quote}`, worth, docs.length)) : []
    if (hits.length) return { quotes: hits.map(({ doc, block }) => ({ doc: doc.id, block })) }
  }
  return told && tellsIt(telling, page(told), worth, docs.length) ? { told: told.id } : undefined
}

export class Talk {
  turns: readonly Turn[] = []
  draft = ''
  private ears = new Set<() => void>()
  private halt: AbortController | null = null
  private beat = 0
  private readonly box: Box
  /** Conversations from before, newest first. */
  private past: (readonly Turn[])[]
  /** The one of this same sitting goes on by itself; an older one is offered. */
  constructor(box: Box) { this.box = box; this.past = readTalks(box); if (Date.now() - (this.past[0]?.at(-1)?.at ?? 0) < SITTING) this.turns = this.past.shift()! }
  get before(): readonly Turn[] | undefined { return this.past[0] }
  resume() { this.stop(); const [one, ...rest] = this.past; if (!one) return; this.past = this.turns.length ? [this.turns, ...rest] : rest; this.turns = one; this.tell() }
  subscribe = (one: () => void) => { this.ears.add(one); return () => { this.ears.delete(one) } }
  now = () => this.beat
  private tell() { this.beat += 1; for (const one of this.ears) one(); if (!this.busy) writeTalks(this.box, [this.turns, ...this.past]) }
  private set(id: string, part: Partial<Turn>) { this.turns = this.turns.map((one) => (one.id === id ? { ...one, ...part } : one)); this.tell() }
  write(text: string) { this.draft = text; this.beat += 1; for (const one of this.ears) one() }
  get busy() { const last = this.turns.at(-1); return last?.state === 'reading' || last?.state === 'saying' }
  fresh() { this.stop(); if (this.turns.length) this.past = [this.turns, ...this.past].slice(0, 4); this.turns = []; this.tell() }
  private mark(id: string, need: string, part: Partial<Acted> | null) { this.turns = this.turns.map((one) => { if (one.id !== id) return one; const { [need]: had, ...rest } = one.did ?? {}; return { ...one, did: part ? { ...rest, [need]: { ...had, ...part } as Acted } : rest } }); this.tell() }
  /** Their yes. It is going until the book says what came of it. */
  async act(id: string, plan: Plan, modules: readonly Module[]): Promise<void> {
    if (this.turns.find((one) => one.id === id)?.did?.[plan.id]) return
    this.mark(id, plan.id, { plan, at: Date.now() })
    try { this.mark(id, plan.id, await carry(this.box, modules, plan)) } catch (error) { console.warn('Ask', error); this.mark(id, plan.id, { end: { is: 'stuck' }, laid: [] }) }
  }
  async unact(id: string, need: string): Promise<void> {
    const one = this.turns.find((each) => each.id === id)?.did?.[need]; if (!one?.laid?.length || one.back) return
    this.mark(id, need, { back: { is: 'going' } }); let back: Back = { is: 'moved' }
    try { back = await undo(this.box, one.laid) } catch (error) { console.warn('Ask', error) }
    this.mark(id, need, { back })
  }
  /** Read once more, after it could not go as it was. */
  forget(id: string, need: string) { this.mark(id, need, null) }
  /** What has come stands, and is marked as cut short. */
  stop() { const last = this.turns.at(-1); this.halt?.abort(); this.halt = null; if (last && this.busy) this.set(last.id, { state: 'stopped', steps: last.steps.filter((one) => one.state === 'done') }) }
  again(turn: Turn, around: Around) { this.stop(); this.turns = this.turns.filter((one) => one.id !== turn.id); return this.ask(turn.asked, around) }
  /** The same question for the other one of the two: it stays where it stands, and only its answer is made again. */
  widen(turn: Turn, scope: Scope, around: Around) { return this.again(turn, { ...around, ...(turn.about ? { about: turn.about } : {}), scope }) }
  /** To those who own the place, and only when somebody presses it. */
  pass(turn: Turn) { rememberMiss(this.box, turn.asked); this.set(turn.id, { passed: true }) }

  async ask(words: string, { modules, near, about: page, scope: chosen }: Around): Promise<void> {
    const asked = words.trim().replace(/\s+/g, ' ').slice(0, 2_000); if (!asked) return
    this.stop()
    const box = this.box, id = newId(), me = box.one('person', box.me)!, lang = box.one('house', 'house')!.lang, halt = this.halt = new AbortController(), over = () => halt.signal.aborted, has = (place: string) => modules.some((one) => one.id === place), plain = plainOf(asked)
    let about = page, scope: Scope = page ? chosen ?? scopeOf(asked, page, lang) : 'all'
    this.turns = [...this.turns, { id, asked, at: Date.now(), state: 'reading', say: '', steps: [], found: [], scope, ...(about ? { about } : {}) }]; this.tell()
    const end = (part: Partial<Turn>) => { if (!over()) { this.halt = null; this.set(id, part); if (part.state === 'done') answered(box, id) } }
    try {
      const knows = ANSWERS.find((one) => one.is(plain, maybeVi(asked, lang)))
      // Whom they name comes before where they are: "What does Dune Rooms owe us?" is about Dune Rooms on every page.
      await ready(box, ['person', 'role', 'table', 'row', 'order']); if (over()) return
      const names = namedIn(box, asked), only = names.length === 1 ? names[0]!.about : undefined
      if (only && only.id !== page?.customer?.key) { about = only; scope = 'this'; this.set(id, { about, scope }) } else if (only) { scope = 'this'; this.set(id, { scope }) }
      // The first kind it can be narrowed to, and one of them. Whoever is named and cannot be answered for alone gets no answer about everybody.
      const some = knows?.who?.map((is) => names.filter((one) => one.is === is)).find((one) => one.length) ?? [], fits = !names.length || some.length === 1 || (some.length > 1 && !!knows?.many)
      if (knows && !has(knows.place)) return end({ state: 'shut', shut: { place: knows.place, why: isOn(box.one('house', 'house')!, knows.place) ? 'role' : 'off' } })
      if (knows && fits && !(knows.only === 'now' && elsewhen(whenIn(plain, dayKey(Date.now())), dayKey(Date.now())) && !/\b(since|still|yet|tu|van)\b/.test(plain))) {
        await Promise.all([ready(box, knows.kinds), knows.ready?.()]); if (over()) return
        const one: Named | undefined = some.length === 1 ? some[0]! : !names.length && knows.who?.includes('person') && !isOwner(me) && I.test(asked) ? { is: 'person', id: me.id, name: me.name } : undefined, part = openOf(box, me, knows, plain, one?.is === 'person' ? one.id : undefined)
        if (part?.is === 'closed') return end({ state: 'shut', shut: { place: knows.place, why: 'part' } })
        const narrow = knows.who?.includes('customer') && (one ? one.about : scope === 'this' ? about : undefined), answer = knows.answer({ box, ...(part ? { part } : {}), ...(narrow ? { about: narrow.id === page?.customer?.key ? page : narrow } : {}), ...(one && !one.about ? { named: one } : {}), words: asked, plain, lang, me, modules, ...timesOf(box) })
        // It says so when it could only be told of everybody.
        if (scope === 'this' && !narrow) this.set(id, { scope: 'all' })
        const { itself: _itself, ...said } = part ? asOwn(answer, part, lang) : answer; return end({ state: 'done', by: 'rows', ...said })
      }
      const docs = has('docs')
      if (docs) {
        const said = handbook(box, asked, plain); if (said) return end({ state: 'done', by: 'docs', ...said, ...('told' in said ? { from: [{ id: 'docs', title: modules.find((one) => one.id === 'docs')?.label ?? '', href: `#/docs/${said.told}` }].filter((one) => one.title) } : {}) })
      }
      // Asked for the whole business, the page behind it is told to nobody.
      // Without a line it answers from what is here.
      await Promise.race([box.bringTexts?.(), new Promise((done) => setTimeout(done, 5_000))]); if (over()) return
      const seen: Told = (scope === 'this' && about === page) || !about ? near : { found: [], rows: new Set() }, found = look(box, modules, asked, seen), source = box.source
      if (source.askRecords || source.ask) {
        const along = context(box, seen, found)
        if (source.askRecords) {
          const steps = new Map<string, Step>(), before = this.turns.filter((one) => one.id !== id && one.say && one.state === 'done').slice(-4).map((one) => ({ asked: one.asked, said: one.say }))
          const { answer, sources } = await source.askRecords(asked, along, { before, signal: halt.signal, say: (say) => { if (!over()) this.set(id, { say, state: 'saying', by: 'model' }) }, step: (one) => { if (over()) return; steps.set(one.id, one); this.set(id, { steps: [...steps.values()] }) } }); if (over()) return
          if (!answer.trim()) return end({ state: 'broke', by: 'model' })
          return end({ state: 'done', by: 'model', say: answer, from: sources.map((one) => ({ id: `${one.of}/${one.id}`, title: one.title, href: one.href })) })
        }
        let say = ''
        for await (const part of source.ask!(asked, along)) { if (over()) return; say += part; this.set(id, { say, state: 'saying', by: 'model' }) }
        return end(say.trim() ? { state: 'done' } : { state: 'broke' })
      }
      if (found.length) return end({ state: 'done', by: 'found', found })
      // Those who own the place see it among the questions nobody could answer. Anybody else is asked before it goes anywhere.
      if (isOwner(me)) rememberMiss(box, asked)
      end({ state: 'lost' })
    } catch (error) { console.warn('Ask', error); end({ state: 'broke' }) }
  }
}

const talks = new WeakMap<Box, Talk>()
export function talkOf(box: Box): Talk { let one = talks.get(box); if (!one) talks.set(box, one = new Talk(box)); return one }
export function useTalk(box: Box): Talk { const one = talkOf(box); useSyncExternalStore(one.subscribe, one.now); return one }
