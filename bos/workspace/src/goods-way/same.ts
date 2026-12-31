// origin: a partner's rules, taken over and set on our own box. One product that was written down twice becomes one. Its stock goes over as a pair of moves, batch
// by batch at its own cost (`goOver`), its codes and pictures come along, and whatever is still a draft names the one that stays. What was sent, sold or bought
// keeps what it said then. The other lies in the bin and knows where it went, so its address leads on, and until something new happens to the one that stays
// both can be two again. No page in here.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Order, Pair, Row, Table } from '../base/model.ts'
import { comeApart, goOver, joinedAs, keepFor, keptFor, release } from '../stock/goods.ts'
import { isCount, levelOf, lotsOf, standOf, stockOf, tripsOf } from '../stock/stock.ts'
import { round3 } from '../stock/lots.ts'
import { sayOf, standsAt } from '../supply/pairs.ts'
import { blocking, owner, type Obstacle } from './join-guard.ts'
import { empty } from '../fields/values.ts'

/** Two different lists, one is gone, some are on their way to another shop, an order says which pieces it gets, sold before it came, only one of them has a number on each piece, or
 *  an order on another table waits for it. */
export type Stop = Obstacle | 'owner' | 'table' | 'gone' | 'way' | 'pieces' | 'owed' | 'numbers' | 'held'
type Look = Pick<Box, 'one' | 'all'>
const SPLIT = /[,;\s]+/
const drafts = (box: Look, id: string): Order[] => { const billed = new Set(box.all('bill').flatMap((one) => one.order ?? [])); return box.all('order').filter((one) => one.state === 'draft' && !billed.has(one.id) && one.lines.some((line) => line.stock === id)) }
/** The orders some of it is kept for, and how many. */
function keptBy(box: Box, row: Row): { order: string; n: number }[] { return [...new Set(tripsOf(box, row).flatMap((one) => (one.do === 'keep' && one.order ? [one.order] : [])))].flatMap((order) => { const n = keptFor(box, row.id, order); return n > 0 ? [{ order, n }] : [] }) }

export interface Over { /** So many lie there. */ n: number; /** Papers that are still drafts. */ papers: number; kept: number; codes: string[]; pictures: number; fields: string[] }
/** What the one that stays takes from the other: a field it says nothing in, a code it does not have, a picture it does not show. How many there are is no field: it goes over as a move. */
export function fillsOf(table: Table, keep: Row, gone: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {}, { sell, stock } = table, own = stock ? Object.values(stock).filter((one): one is string => typeof one === 'string') : []
  for (const field of table.fields) {
    const has = keep.values[field.id], other = gone.values[field.id]; if (field.id === stock?.field || empty(other)) continue
    if (field.id === sell?.code) { const had = String(has ?? '').split(SPLIT).filter(Boolean), more = String(other).split(SPLIT).filter((one) => one && !had.some((each) => fold(each) === fold(one))); if (more.length) out[field.id] = [...had, ...more].join(', '); continue }
    if (field.id === sell?.picture) { const had = [has ?? []].flat() as string[], more = ([other].flat() as string[]).filter((one) => !had.includes(one)); if (more.length) out[field.id] = had.length + more.length > 1 ? [...had, ...more] : more[0]; continue }
    // What it differs in belongs to a family: one that has none is not put in a colour by halves.
    if (has === undefined || has === null || has === '' || (Array.isArray(has) && !has.length)) { if (field.id === own.find((one) => one === stock?.cost) || !own.includes(field.id) || field.type !== 'number') out[field.id] = other }
  }
  return out
}
export function overOf(box: Box, table: Table, keep: Row, gone: Row): Over {
  const fills = fillsOf(table, keep, gone), { sell } = table, said = (row: Row) => String(row.values[sell?.code ?? ''] ?? '').split(SPLIT).filter(Boolean), had = said(keep), shots = (row: Row) => [row.values[sell?.picture ?? ''] ?? []].flat().length
  const buys = box.all('buy').filter((one) => one.state === 'draft' && one.lines.some((line) => line.stock === gone.id)).length, slips = box.all('slip').filter((one) => one.state === 'draft' && one.lines.some((line) => line.row === gone.id)).length
  return { n: Math.max(0, levelOf(box, table, gone) ?? 0), papers: drafts(box, gone.id).length + buys + slips, kept: keptBy(box, gone).length, codes: sell?.code && sell.code in fills ? said(gone).filter((one) => !had.some((each) => fold(each) === fold(one))) : [], pictures: sell?.picture && sell.picture in fills ? [fills[sell.picture]].flat().length - shots(keep) : 0, fields: table.fields.filter((one) => one.id in fills && one.id !== sell?.code && one.id !== sell?.picture).map((one) => one.name) }
}
export function mayJoin(box: Box, table: Table | undefined, keep: Row | undefined, gone: Row | undefined): Stop | undefined {
  if (!owner(box.one('person',box.me))) return 'owner'
  if (!keep || !gone || !table || keep.bin || gone.bin || keep.id === gone.id) return 'gone'
  if (keep.table !== gone.table || table.id !== keep.table) return 'table'
  const block=blocking(box,keep,gone)[0]
  if(block)return block.why
  if (box.all('slip').some((one) => one.state === 'sent' && one.lines.some((line) => line.row === gone.id))) return 'way'
  if (box.all('order').some((one) => one.state !== 'over' && one.state !== 'cancelled' && one.lines.some((line) => line.stock === gone.id && line.pieces?.length))) return 'pieces'
  if (!stockOf(table)) return undefined
  // All of it is asked here, before anything is written: half of it done would be worse than none.
  if ((levelOf(box, table, gone) ?? 0) < 0 || lotsOf(box, table, gone)?.short) return 'owed'
  if (!gone.lots && round3(standOf(box, table, gone).held - keptBy(box, gone).reduce((n, one) => n + one.n, 0)) > 0) return 'held'
  if (levelOf(box, table, gone) && !!keep.lots?.pieces !== !!gone.lots?.pieces) return 'numbers'
  return undefined
}

const swap = <T extends object>(lines: T[], key: keyof T, from: string, to: string) => lines.map((one) => (one[key] === from ? { ...one, [key]: to } : one))
export interface Words { /** "Is now {name}", on the one that goes. */ out: string; /** "Was {name}", on the one that stays. */ into: string }
/** Two become one, in one step. Refused, nothing of it is done. */
export function putTogether(box: Box, keepId: string, goneId: string, words: Words): Stop | undefined {
  const keep = box.one('row', keepId), gone = box.one('row', goneId), table = keep && box.one('table', keep.table), stop = mayJoin(box, table, keep, gone); if (stop) return stop
  const kept = keptBy(box, gone!), by = box.me, moved: string[] = [], fills = fillsOf(table!, keep!, gone!), key = joinedAs(goneId, keepId)
  box.together(() => {
    for (const { order } of kept) release(box, goneId, order)
    goOver(box, goneId, keepId, key, words)
    for (const { order, n } of kept) { keepFor(box, keepId, n, order, { any: true }); moved.push(`keep/${n}/${order}`) }
    for (const one of drafts(box, goneId)) { moved.push(...one.lines.flatMap((line) => (line.stock === goneId ? [`order/${line.id}/${one.id}`] : []))); box.patch('order', one.id, { lines: swap(one.lines, 'stock', goneId, keepId) }) }
    for (const one of box.all('buy')) if (one.state === 'draft' && one.lines.some((line) => line.stock === goneId)) { moved.push(...one.lines.flatMap((line) => (line.stock === goneId ? [`buy/${line.id}/${one.id}`] : []))); box.patch('buy', one.id, { lines: swap(one.lines, 'stock', goneId, keepId) }) }
    for (const one of box.all('slip')) if (one.state === 'draft' && one.lines.some((line) => line.row === goneId)) { moved.push(...one.lines.flatMap((line, n) => (line.row === goneId ? [`slip/${n}/${one.id}`] : []))); box.patch('slip', one.id, { lines: swap(one.lines, 'row', goneId, keepId) }) }
    for (const one of box.all('pair')) { const { held } = standsAt(one); if (held?.row !== goneId) continue; moved.push(`pair/${held.how}/${one.id}`); sayPair(box, one, goneId, keepId, held.how) }
    for (const one of box.all('row')) if (one.goes?.includes(goneId)) { moved.push(`goes/0/${one.id}`); box.patch('row', one.id, { goes: [...new Set(one.goes.map((id) => (id === goneId ? keepId : id)))].filter((id) => id !== one.id), at: Date.now(), by }) }
    for (const one of box.all('file')) if (one.shows?.includes(goneId)) { moved.push(`file/${one.shows.includes(keepId) ? 'both' : 'only'}/${one.id}`); box.patch('file', one.id, { shows: [...new Set(one.shows.map((id) => (id === goneId ? keepId : id)))] }) }
    for (const one of box.all('rival')) if (one.row === goneId) { moved.push(`rival/0/${one.id}`); box.patch('rival', one.id, { row: keepId }) }
    const now = box.one('row', keepId)!, coming = gone!.coming, more = { ...(Object.keys(fills).length ? { values: { ...now.values, ...fills } } : {}), ...(coming ? { coming: { ...coming, n: coming.n + (now.coming?.n ?? 0) } } : {}) }
    if (coming) moved.push(`coming/${coming.n}/`)
    if (Object.keys(more).length) box.patch('row', keepId, { ...more, by, at: Date.now() })
    const at = Math.max(Date.now(), ...[keepId, goneId].flatMap((id) => { const row = box.one('row', id)!; return [...tripsOf(box, row).map((one) => one.at), ...(row.slips ?? []).map((one) => one.at)] }))
    box.patch('row', goneId, { bin: at, by, at, coming: undefined, joined: { to: keepId, by, at, moved, ...(Object.keys(fills).length ? { gave: Object.fromEntries(Object.entries(fills).map(([id, value]) => [id, { was: keep!.values[id] ?? null, now: value }])) } : {}) } })
  })
  return undefined
}
function sayPair(box: Box, pair: Pair, from: string, to: string, how: NonNullable<Pair['steps'][number]['how']>) { sayOf(box, pair, { to: 'off', row: from }); sayOf(box, pair, { to: 'held', row: to, how }) }
/** Those that are part of this one by now, the last first. */
export const joinedInto = (box: Pick<Box, 'all'>, id: string): Row[] => box.all('row').filter((one) => !!one.bin && one.joined?.to === id).sort((a, z) => z.joined!.at - a.joined!.at)
/** Why the two cannot be two again: the one that stays is gone, another one came into it since, or something happened to its goods, or a paper names it. */
export type Late = 'gone' | 'later' | 'moved' | 'paper'
export function mayPart(box: Look, gone: Row): Late | undefined {
  const { joined } = gone, keep = joined && box.one('row', joined.to), table = keep && box.one('table', keep.table); if (!gone.bin || !joined || !keep || keep.bin || !table) return 'gone'
  const { at } = joined; if (joinedInto(box, keep.id).some((one) => one.id !== gone.id && one.joined!.at > at)) return 'later'
  const count = keep.values[table.stock?.field ?? ''], late = (row: Row) => tripsOf(box, row).some((one) => one.at > at) || !!row.slips?.some((one) => one.at > at)
  if (late(keep) || late(gone) || (isCount(count) && count.at > at)) return 'moved'
  return [...box.all('order'), ...box.all('buy')].some((one) => one.at > at && one.lines.some((line) => line.stock === keep.id)) ? 'paper' : undefined
}
/** Two again. What came over goes back; what somebody changed since stays as it was changed. */
export function takeApart(box: Box, goneId: string, words: Words): Late | undefined {
  const gone = box.one('row', goneId), stop = gone ? mayPart(box, gone) : 'gone'; if (stop) return stop
  const { to, moved, gave } = gone!.joined!, by = box.me, parts = moved.map((one) => { const [of, what, ...id] = one.split('/'); return { of, what: what!, id: id.join('/') } }), kept = parts.filter((one) => one.of === 'keep')
  box.together(() => {
    for (const { what, id } of kept) release(box, to, id, Number(what))
    // Restore the retired row before recording any reversing stock slip on it.
    box.patch('row', goneId, { bin: undefined, joined: undefined, by, at: Date.now() })
    comeApart(box, goneId, to, joinedAs(goneId, to), words)
    for (const { what, id } of kept) keepFor(box, goneId, Number(what), id, { any: true })
    for (const { of, what, id } of parts) {
      if (of === 'order' || of === 'buy') { const one = box.one(of, id); if (one?.state === 'draft') box.patch(of, id, { lines: (one.lines as { id: string; stock?: string }[]).map((line) => (line.id === what && line.stock === to ? { ...line, stock: goneId } : line)) as never }) }
      if (of === 'slip') { const one = box.one('slip', id); if (one?.state === 'draft') box.patch('slip', id, { lines: one.lines.map((line, n) => (n === Number(what) && line.row === to ? { ...line, row: goneId } : line)) }) }
      if (of === 'pair') { const one = box.one('pair', id); if (one && standsAt(one).held?.row === to) sayPair(box, one, to, goneId, what as 'hand') }
      if (of === 'goes') { const one = box.one('row', id); if (one?.goes?.includes(to)) box.patch('row', id, { goes: one.goes.map((each) => (each === to ? goneId : each)), by, at: Date.now() }) }
      if (of === 'file') { const one = box.one('file', id); if (one?.shows) box.patch('file', id, { shows: [...new Set(what === 'both' ? (one.shows.includes(goneId) ? one.shows : [...one.shows, goneId]) : one.shows.map((each) => (each === to ? goneId : each)))] }) }
      if (of === 'rival') { const one = box.one('rival', id); if (one?.row === to) box.patch('rival', id, { row: goneId }) }
      if (of === 'coming') { const now = box.one('row', to)?.coming, n = Number(what); if (now) { box.patch('row', to, { coming: now.n > n ? { ...now, n: now.n - n } : undefined }); box.patch('row', goneId, { coming: { ...now, n } }) } }
    }
    const keep = box.one('row', to)!, back = Object.entries(gave ?? {}).filter(([id, { now }]) => JSON.stringify(keep.values[id]) === JSON.stringify(now))
    if (back.length) { const values = { ...keep.values }; for (const [id, { was }] of back) if (was === null) delete values[id]; else values[id] = was; box.patch('row', to, { values, by, at: Date.now() }) }
  })
}
