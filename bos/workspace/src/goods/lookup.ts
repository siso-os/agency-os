// Search the caller's projected catalogue. Never feed a row body, cost or supplier file to the model.
import type { Box } from '../base/box.ts'
import { throughAll, worked } from '../base/bites.ts'
import { hiddenFigure } from '../agents/figures.ts'
import { hiddenSupplier, limitsOf, seesCell } from '../roles/api.ts'
import { offersIn } from '../supply/theirs.ts'
import { textIn, thingOf } from './list.ts'

const normal = (s: string) => s.normalize('NFC').trim().toUpperCase()
const limit = 8
export function lookupSku(box: Box, input: unknown) {
  const query = typeof input === 'string' && input.length <= 100 ? normal(input) : ''
  const me = box.one('person', box.me), house = box.one('house', 'house')
  if (!query || !me || !house) return { match: 'none', items: [] }
  const limits = limitsOf(box, me)
  const { hits, match } = worked(box, 'sku ' + query, function* () {
    type Hit = { id: string; code: string }
    const exact: Hit[] = [], partial: Hit[] = []
    yield* throughAll(box, 'row', {}, row => {
      if (row.bin || row.erased) return
      const table = box.one('table', row.table), field = table?.sell?.code
      if (!table || !field || !seesCell(box, limits, table.id, field, row)) return
      const codes = textIn(table, row, field).split(/[,;\s]+/)
      const whole = codes.find(code => normal(code) === query)
      const code = whole ?? codes.find(code => normal(code).includes(query))
      const into = whole ? exact : partial
      if (code && into.length <= limit) into.push({ id: row.id, code: code.slice(0, 100) })
    })
    return exact.length ? { hits: exact, match: 'exact' } : { hits: partial, match: partial.length ? 'partial' : 'none' }
  })
  const selected = hits.slice(0, limit), ids = new Set(selected.map(hit => hit.id))
  const variants = new Map<string, { supplier: string; colour: string }[]>()
  if (ids.size && !hiddenSupplier(limits)) offersIn(box, Date.now(), offer => {
    if (!offer.row || !offer.colour || !box.one('row', offer.seller)) return
    const list = variants.get(offer.row) ?? []
    if (list.length < limit) list.push({ supplier: offer.who.slice(0, 80), colour: offer.colour.slice(0, 80) })
    variants.set(offer.row, list)
  }, (_, __, row) => !!row && ids.has(row))
  const items = selected.flatMap(({ id, code }) => {
    const row = box.one('row', id), table = row && box.one('table', row.table)
    if (!row || !table?.sell) return []
    const visible = (key?: string) => {
      const field = table.fields.find(f => f.id === key)
      return field && seesCell(box, limits, table.id, field.id, row) && !hiddenFigure(box, table, field, row)
    }
    const item = thingOf(box, house, table, row)
    if (!item) return []
    const stock = visible(table.stock?.field) ? item.level : undefined
    return [{ address: 'row/' + id, code, name: visible(table.fields[0]?.id) ? item.name.slice(0, 120) : undefined,
      price: visible(table.sell.price) ? item.price ?? null : undefined, currency: item.currency,
      stock: stock ?? null, status: stock === undefined ? 'unknown' : item.state,
      options: (table.sell.options ?? []).filter(visible).slice(0, limit).map(key => textIn(table, row, key).slice(0, 80)),
      variants: variants.get(id) ?? [] }]
  })
  return { match, ambiguous: hits.length > 1, more: hits.length > limit, items }
}
