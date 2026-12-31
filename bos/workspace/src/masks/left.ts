// origin: siso build. Who was here a moment ago. An answer is written first and its names are hidden afterwards, and in between somebody can be removed or
// renamed: then nobody knows them any more, and they still stand in what was written. So whatever a record said before it was changed is kept for a
// while, and hidden with the rest. The same for what is told of an earlier day. It only ever hides more.
import type { Box } from '../base/box.ts'
import type { Kind, Kinds, Row, Table } from '../base/model.ts'
import { fieldsOf } from './accounts.ts'
import { none, rowsOf, type Known, type Reads, type TablesRead } from './book.ts'
import { accountsOf, sharedBy } from './kept.ts'

export interface Were { known: Known; accounts: string[] }
/** `unsure`: it is not known what stood there, so nothing that was written then may be told. */
export interface Left { known: Known[]; accounts: string[]; unsure: boolean }

/** What a record said of anybody. What excuses a word (a barcode, what is sold) is left out: that nobody is let through by. */
export function saidBy(of: Kind, one: Kinds[Kind], box: Reads): Were {
  const table = of === 'row' ? box.one('table', (one as Row).table) : undefined
  const { names, places, phones, numbers } = of === 'row' ? rowsOf([one as Row], box) : sharedBy(of, one), { said, runs } = accountsOf(of, one, Object.assign(new Map(), { accounts: fieldsOf(table ? [table] : []) }) as TablesRead)
  return { known: { ...none(), names, places, phones, numbers }, accounts: [...said, ...runs] }
}
const says = ({ known, accounts }: Were) => known.names.length + known.places.length + known.phones.size + known.numbers.size + accounts.length > 0
/** One of many, so a text is held against one of them. */
export function together(all: Iterable<Were>): Were {
  const names = new Map<string, Known['names'][number]>(), places = new Set<string>(), known = none(), accounts = new Set<string>()
  for (const one of all) {
    for (const each of one.known.names) names.set(`${each.person ? 1 : each.cell ? 2 : 0}${each.name}`, each)
    for (const each of one.known.places) places.add(each)
    for (const each of one.known.phones) known.phones.add(each)
    for (const each of one.known.numbers) known.numbers.add(each)
    for (const each of one.accounts) accounts.add(each)
  }
  return { known: { ...known, names: [...names.values()], places: [...places] }, accounts: [...accounts] }
}
/** Whether rows of a table said something of somebody before that they do not say in the new way of reading them. */
export function readsLess(was: Table, now: Table | null | undefined): boolean {
  if (was.sell) return false
  if (!now || now.sell || was.fields[0]?.id !== now.fields[0]?.id) return true
  const is = new Map(now.fields.map((one) => [one.id, one]))
  return was.fields.some((one) => { const next = is.get(one.id); return !next || next.type !== one.type || next.name !== one.name })
}

/** How far back an answer may have looked: a copy of somebody's own hears of a change a moment after it. */
const BACK = 60_000, KEPT = 900_000, MOST = 20_000, /** An answer that was never told is not waited for any longer. */ LONGEST = 600_000
export function leftOf(box: Pick<Box, 'all' | 'one' | 'leaving'>, now: () => number = Date.now, /** What it said is no longer so, and the record stays or goes. */ changed?: (of: Kind, id: string, was: Kinds[Kind], now: Kinds[Kind] | null) => void) {
  let all: { at: number; were: Were | undefined }[] = [], cut = -Infinity
  // What an erased record said. It is held here and nowhere else, and only while an answer that began before may still say it: a minute, for a copy
  // of somebody's own hears of it a moment later, and then until the last answer is told that was under way.
  let erased: { at: number; were: Were }[] = [], erasing = false, forgotten = -Infinity, waits: ReturnType<typeof setTimeout> | undefined
  const running = new Set<{ begun: number }>()
  const forget = () => {
    const at = now(); for (const one of running) if (one.begun < at - LONGEST) running.delete(one)
    const stay = erased.filter((one) => one.at + BACK > at || [...running].some(({ begun }) => begun <= one.at + BACK))
    // Whoever still comes with an answer from then is told to read it again.
    for (const one of erased) if (!stay.includes(one)) forgotten = Math.max(forgotten, one.at)
    erased = stay; clearTimeout(waits); if (erased.length) { waits = setTimeout(forget, BACK / 4); (waits as { unref?: () => void }).unref?.() }
  }
  const put = (were: Were | undefined) => {
    const at = now(); if (were && !says(were)) return
    all.push({ at, were })
    if (all.length > MOST) { cut = all[MOST / 2]!.at; all = all.slice(MOST / 2 + 1) }
    if (all[0]!.at < at - KEPT * 2) { cut = Math.max(cut, at - KEPT); all = all.filter((one) => one.at >= at - KEPT) }
  }
  box.leaving((of, was, next) => {
    // Whoever erases says what it was (`erase`). Else nobody knows it.
    if (!was) { if (!erasing) put(undefined); return }
    changed?.(of, (was as { id: string }).id, was, next)
    if (of === 'table') {
      if (!readsLess(was as Table, next as Table | null)) return
      // As its rows were read until now. Where that is too much to go through at once, it is not known.
      const table = was as Table, rows = box.all('row'), old: Reads = { all: box.all, one: ((kind: Kind, id: string) => (kind === 'table' && id === table.id ? table : box.one(kind, id))) as Reads['one'] }
      put(rows.length > 5_000 ? undefined : together(rows.flatMap((one) => (one.table === table.id ? [saidBy('row', one, old)] : []))))
      return
    }
    put(saidBy(of, was, box))
  })
  return {
    /** Records are erased by `does`, and they said this. */
    erase<T>(were: Were, does: () => T): T {
      if (says(were)) { erased.push({ at: now(), were }); forget() }
      const before = erasing; erasing = true
      try { return does() } finally { erasing = before }
    },
    /** An answer is under way, until what it gives is called. */
    begin(begun: number): () => void { const one = { begun }; running.add(one); return () => { if (running.delete(one) && erased.length) forget() } },
    get held() { return erased.length },
    /** To be asked when a call begins, and then when its answer is told. */
    since(begun: number): Left {
      const from = begun - BACK, some: { were: Were | undefined }[] = [...all.filter((one) => one.at >= from), ...erased.filter((one) => one.at >= from)], were = some.flatMap((one) => (one.were ? [one.were] : []))
      const one = were.length ? together(were) : undefined
      return { known: one ? [one.known] : [], accounts: one?.accounts ?? [], unsure: cut >= from || forgotten >= from || some.length > were.length }
    },
  }
}

/** Whoever stands in an answer about an earlier day, beside those who are known now. */
const told = new WeakMap<object, Were>()
export const tells = <T extends object>(answer: T, were: Were | undefined): T => { if (were && says(were)) told.set(answer, were); return answer }
export const toldIn = (answer: object): Were | undefined => told.get(answer)
/** All that a small business said on that day. A large one is told of it by whoever worked it out (`server/past.ts`). */
export function saidThen(then: Box): Were { return toldIn(then) ?? together(function* () { for (const kind of ['row', 'person', 'thread', 'order', 'bill', 'visit', 'claim', 'errand', 'buyer', 'account', 'entry', 'payee', 'statement', 'buy'] as const) for (const one of then.all(kind)) yield saidBy(kind, one, then) }()) }
