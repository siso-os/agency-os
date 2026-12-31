// origin: a partner's screen, taken over as code and set on the box. Two pages for one customer become one: what they bought, owe and wrote goes over to
// the page that stays, the other is put in the bin and remembers what was its own, so it can be split off again. Where orders or invoices
// move, the money moves with them, and that waits for a yes (`yes/gate.ts`).
import { setBuyer } from '../trade/terms.ts'
import { wallsOf } from '../trade/walls.ts'
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Kind, Row, Table } from '../base/model.ts'
import { linesOf, samePhone } from '../base/phones.ts'
import { empty, list } from '../fields/values.ts'
import { whoHas } from './who.ts'
import { carryProfile, restoreProfile } from './join-profile.ts'
import { canJoinPage, financial, moving, pendingJoin } from './join-rules.ts'
export { wrongCustomerJoin, joinedAttribution } from './join-rules.ts'

type Here = Pick<Box, 'all' | 'one'>
const MOVES = moving
/** Where the page of another table names them. */
const pointers = (tables: Table[], to: string) => tables.flatMap((table) => table.fields.filter((field) => field.type === 'link' && field.to === to).map((field) => [table.id, field.id] as const))

export interface Moves { orders: number; bills: number; talks: number }
/** What would go over. */
export const movesOf = (box: Here, gone: string): Moves => { const n = (of: (typeof MOVES)[number]) => (box.all(of) as { row?: string }[]).filter((one) => one.row === gone).length; return { orders: n('order'), bills: n('bill'), talks: n('thread') } }
/** Somebody else in the same table with the same number: most likely the same person. */
export const twinOf = (box: Box, table: Table, row: Row) => { const field = table.fields.find((one) => one.type === 'phone'); return field ? whoHas(box, String(row.values[field.id] ?? ''), { but: row.id, table: table.id }) : undefined }

/** What the page that stays takes from the other: a field it has nothing in, and a number it does not know yet beside its own. */
export function fillsOf(box: Pick<Box, 'one'>, table: Table, keep: Row, gone: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const field of table.fields) {
    const own = keep.values[field.id], other = gone.values[field.id]
    if (empty(other)) continue
    if (empty(own)) out[field.id] = other
    else if (field.type === 'choices') {
      const union = [...new Set([...list(own), ...list(other)])]
      if (!same(own, union)) out[field.id] = union
    }
    else if (field.type === 'phone') { const had = linesOf(box, String(own)), more = linesOf(box, String(other)).filter((one) => /[1-9]/.test(one) && !had.some((each) => samePhone(one, each))); if (more.length) out[field.id] = `${String(own).trim()} / ${String(other).trim()}` }
  }
  return out
}

/** `agreed`: they were told that one of them is hidden and all of it will be, or that a share comes along. Without that nothing is joined. */
export function join(box: Box, table: Table, keep: Row, gone: Row, agreed = false): boolean {
  if (keep.id === gone.id || keep.table !== gone.table || keep.bin || gone.bin) return false
  if (table.id !== keep.table || !same(box.one('row', keep.id), keep) || !same(box.one('row', gone.id), gone)) return false
  if (!canJoinPage(box, box.me, keep) || !canJoinPage(box, box.me, gone) || pendingJoin(box, keep.id, gone.id)) return false
  const customer: NonNullable<NonNullable<Row['joined']>['customer']> = { keep: keep.at, gone: gone.at, final: !!financial(box, gone.id).length, people: [], places: [], copied: [], referrals: [], links: [] }
  const { group, partner, hides, stop } = wallsOf(box, keep.id, gone.id, box.me); if (stop || ((hides || partner) && !agreed)) return false
  const before = box.one('buyer', keep.id)?.group, terms = { ...(group ? { group: { ...(before ? { was: before } : {}), now: group } } : {}), ...(partner ? { partner: { now: partner } } : {}) }
  const at = Date.now(), by = box.me, moved: string[] = [], fills = fillsOf(box, table, keep, gone)
  box.together(() => {
    if (group || partner) setBuyer(box, keep.id, { ...(group ? { group } : {}), ...(partner ? { partner } : {}) })
    for (const of of MOVES) for (const one of box.all(of) as { id: string; row?: string }[]) if (one.row === gone.id) { box.patch(of as 'order', one.id, { row: keep.id }); moved.push(`${of}/${one.id}`) }
    for (const [at2, field] of pointers(box.all('table'), table.id)) for (const one of box.all('row')) {
      const links = list(one.values[field])
      if (one.table !== at2 || !links.includes(gone.id)) continue
      customer.links.push([one.id, field, links])
      const next = [...new Set(links.map(id => id === gone.id ? keep.id : id))]
      box.patch('row', one.id, { values: { ...one.values, [field]: next }, by, at })
    }
    carryProfile(box, keep.id, gone.id, customer)
    if (!keep.came && gone.came) customer.copied.push('came')
    const now = box.one('row', keep.id) ?? keep
    if (Object.keys(fills).length || customer.copied.includes('came')) box.patch('row', keep.id, { ...(customer.copied.includes('came') ? { came: gone.came } : {}), values: { ...now.values, ...fills }, by, at })
    box.patch('row', gone.id, { bin: at, by, at, joined: { to: keep.id, by, at, moved, customer, ...(Object.keys(fills).length ? { gave: Object.fromEntries(Object.entries(fills).map(([key, value]) => [key, { was: keep.values[key] ?? null, now: value }])) } : {}), ...(Object.keys(terms).length ? { terms } : {}) } })
  })
  return true
}
/** Who was put together with this one and can be split off again, the latest first. */
export const joinedTo = (box: Pick<Box, 'all'>, id: string): Row[] => box.all('row').filter((one) => !!one.bin && one.joined?.to === id).sort((a, z) => z.joined!.at - a.joined!.at)

/** Two customers again. Only what came over goes back; what was changed since stays as it was changed. */
export function split(box: Box, gone: Row): boolean {
  const { joined } = gone
  const survivor = box.one('row', joined?.to)
  if (!joined || !gone.bin || !same(gone, box.one('row', gone.id)) || !survivor || survivor.bin || joined.customer?.final) return false
  if (!canJoinPage(box, box.me, survivor) || !canJoinPage(box, box.me, gone) || pendingJoin(box, joined.to, gone.id)) return false
  const at = Date.now(), by = box.me
  box.together(() => {
    for (const key of joined.moved) {
      const [of, ...rest] = key.split('/') as [Kind, ...string[]]
      const [id, field] = (of === 'row' ? rest : [rest.join('/')]) as [string, string?], one = box.one(of, id) as { row?: string; values?: Row['values'] } | undefined
      if (!one) continue
      if (field) { const has = list(one.values?.[field]); if (has.includes(joined.to)) box.patch('row', id, { values: { ...one.values, [field]: has.map((each) => (each === joined.to ? gone.id : each)) }, by, at }) }
      else if (one.row === joined.to) box.patch(of as 'order', id, { row: gone.id })
    }
    if (joined.customer) {
      restoreProfile(box, joined.to, gone.id, joined.customer)
      if (joined.customer.copied.includes('came') && same(survivor.came, gone.came)) box.patch('row', survivor.id, { came: undefined, by, at })
      for (const [id, field, before] of joined.customer.links) {
        const row = box.one('row', id)
        if (!row) continue
        const current = list(row.values[field]), after = [...new Set(before.map(key => key === gone.id ? joined.to : key))]
        if (!current.includes(joined.to)) continue
        const links = same(current, after) ? before : [...new Set([...current.filter(key => key !== joined.to || before.includes(joined.to)), gone.id])]
        box.patch('row', id, { values: { ...row.values, [field]: links }, by, at })
      }
    }
    const keep = box.one('row', joined.to)!, back = Object.entries(joined.gave ?? {}).filter(([key, { now }]) => JSON.stringify(keep.values[key]) === JSON.stringify(now))
    if (back.length) { const values = { ...keep.values }; for (const [key, { was }] of back) if (was === null) delete values[key]; else values[key] = was; box.patch('row', keep.id, { values, by, at }) }
    const own = box.one('buyer', keep.id), { group, partner } = joined.terms ?? {}; if (own && ((group && own.group === group.now) || (partner && same(own.partner, partner.now)))) setBuyer(box, keep.id, { ...(group && own.group === group.now ? { group: group.was } : {}), ...(partner && same(own.partner, partner.now) ? { partner: undefined } : {}) })
    box.patch('row', gone.id, { bin: undefined, joined: undefined, by, at })
  })
  return true
}
/** Whose page a call or a remark belongs to by now: those are signed by whoever wrote them, so they stay where they are and are read from here. */
export const pagesOf = (box: Pick<Box, 'all'>, id: string): Set<string> => new Set([id, ...box.all('row').flatMap((one) => (one.bin && one.joined?.to === id ? [one.id, ...pagesOf(box, one.id)] : []))])
