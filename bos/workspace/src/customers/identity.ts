// Exact contact keys are scoped to one workspace. A merged page still owns its keys, so splitting it restores them.
import type { Box } from '../base/box.ts'
import { linesOf } from '../base/phones.ts'
import type { ContactKey } from './kinds.ts'

type Here = Pick<Box, 'one' | 'all'>
export type Channel = ContactKey['kind']
export const channels: Channel[] = ['phone', 'email', 'fb_psid', 'zalo_id', 'pancake_id', 'haravan_id', 'market_buyer', 'tiktok_id']
const validPhone = (value: string) => /^[1-9]\d{8,14}$/.test(value)
const email = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value.toLowerCase() : ''

export function keyValue(box: Pick<Box, 'one'>, kind: Channel, input: string): string {
  if (typeof input !== 'string' || input.length > 254) return ''
  const value = input.trim()
  switch (kind) {
    case 'phone': {
      const numbers = linesOf(box, value)
      return numbers.length === 1 && validPhone(numbers[0]!) ? '+' + numbers[0] : ''
    }
    case 'email': return email(value)
    case 'fb_psid': return /^\d+:\d+$/.test(value) ? value : ''
    case 'market_buyer': return /^(SHOPEE|LAZADA|TIKTOK):[\w.-]+$/i.test(value) ? value.replace(/^[^:]+/, s => s.toUpperCase()) : ''
    case 'tiktok_id': return /^\d+$/.test(value) ? value : ''
    case 'pancake_id': case 'zalo_id': case 'haravan_id': return /^[\w.-]+$/.test(value) ? value : ''
    default: return ''
  }
}

export function currentPage(box: Pick<Box, 'one'>, id: string) {
  let page = box.one('row', id)
  const past = new Set<string>()
  while (page?.bin && page.joined && !past.has(page.id)) {
    past.add(page.id)
    page = box.one('row', page.joined.to)
  }
  return page && !page.bin ? page.id : undefined
}

// Box keeps the same arrays until that kind changes. A fresh server transaction has its own view.
const cached = new WeakMap<Here, { sources: unknown[]; index: ReturnType<typeof buildIndex> }>()
export function contactIndex(box: Here) {
  const sources = [box.all('row'), box.all('table'), box.all('contactKey'), box.one('house', 'house')?.currency]
  const had = cached.get(box)
  if (had && sources.every((source, i) => had.sources[i] === source)) return had.index
  const index = buildIndex(box)
  cached.set(box, { sources, index })
  return index
}

function buildIndex(box: Here) {
  const byKey = new Map<string, Set<string>>(), accounts = new Map<string, ContactKey[]>()
  function add(kind: Channel, value: string, id: string) {
    if (!value) return
    const key = kind + '/' + value
    if (!byKey.has(key)) byKey.set(key, new Set())
    byKey.get(key)!.add(id)
  }
  const fields = new Map(box.all('table').map(t => [t.id, t.fields.filter(f => f.type === 'phone' || f.type === 'email')]))
  for (const row of box.all('row')) {
    const id = row.bin ? currentPage(box, row.id) : row.id
    if (!id) continue
    for (const field of fields.get(row.table) ?? []) {
      const value = String(row.values[field.id] ?? '').trim()
      if (!value) continue
      if (field.type === 'phone') for (const n of linesOf(box, value).filter(validPhone)) add('phone', '+' + n, id)
      else add('email', email(value), id)
    }
  }
  for (const key of box.all('contactKey')) {
    const id = currentPage(box, key.row)
    if (!id) continue
    add(key.kind, key.value, id)
    if (!accounts.has(id)) accounts.set(id, [])
    accounts.get(id)!.push(key)
  }
  const oldest = (a: string, b: string) => (box.one('row', a)?.made ?? 0) - (box.one('row', b)?.made ?? 0) || a.localeCompare(b)
  const find = (kind: Channel, input: string) => {
    const values = kind === 'phone' ? linesOf(box, input).filter(validPhone).map(n => '+' + n) : [keyValue(box, kind, input)]
    return [...new Set(values.flatMap(v => [...(byKey.get(kind + '/' + v) ?? [])]))].sort(oldest)
  }
  const lookup = (q: string) => {
    const query = q.normalize('NFKC').trim()
    const kinds = channels.filter(kind => kind !== 'phone' || /^[+\d().\s-]+$/.test(query))
    return [...new Set(kinds.flatMap(kind => find(kind, query)))].sort(oldest)
  }
  function doubles() {
    const groups: { kind: 'phone' | 'email'; value: string; ids: string[] }[] = []
    for (const [key, set] of byKey) {
      if (set.size < 2 || !(key.startsWith('phone/') || key.startsWith('email/'))) continue
      const tables = new Map<string, string[]>()
      for (const id of set) {
        const table = box.one('row', id)!.table
        if (!tables.has(table)) tables.set(table, [])
        tables.get(table)!.push(id)
      }
      for (const ids of tables.values()) if (ids.length > 1) groups.push({ kind: key.startsWith('phone/') ? 'phone' : 'email', value: key.slice(6), ids: ids.sort(oldest) })
    }
    return groups.sort((a, b) => b.kind.localeCompare(a.kind) || a.value.localeCompare(b.value))
  }
  return { find, lookup, doubles, accounts }
}
