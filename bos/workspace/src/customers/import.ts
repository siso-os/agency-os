import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { newId, type Row } from '../base/model.ts'
import { linesOf } from '../base/phones.ts'
import { same } from '../base/merge.ts'
import { acquired, assigned, canImport, sources } from './intake.ts'
import { contactIndex } from './identity.ts'
import { isTold, toldOf, type Told } from './stage.ts'
import { faceOf, peopleTables } from './who.ts'

const labels = {
  phone: ['phone', 'mobile', 'telephone', 'phone number', 'sdt', 'dien thoai', 'so dien thoai'],
  name: ['name', 'customer', 'customer name', 'ten', 'ten khach hang', 'khach hang', 'ho ten'],
  email: ['email', 'e-mail'], code: ['code', 'customer code', 'ma khach hang', 'ma kh', 'ma'],
  source: ['source', 'source code', 'nguon', 'nguon khach'], seller: ['seller', 'owner', 'nguoi phu trach', 'nguoi ban'],
  stage: ['stage', 'giai doan'], group: ['group', 'classification', 'nhom', 'phan loai'],
}
const plain = (text: string) => fold(text).trim()
type Issue = 'badPhone' | 'badEmail' | 'badCode' | 'conflict' | 'badSource' | 'badSeller' | 'badStage' | 'badGroup' | 'needName'
type Warning = 'keptName' | 'keptPhone' | 'keptSource' | 'derived'
export interface PreviewRow {
  line: number; phone: string; name: string; state: 'fresh' | 'match' | 'duplicate' | 'error'
  issue?: Issue; warnings: Warning[]; duplicate?: number[]; id?: string; before?: number
  values?: Row['values']; seller?: string; source?: string; stage?: Told
}
const rank = { duplicate: 0, error: 1, match: 2, fresh: 3 }
function destination(box: Box, target?: string) {
  const tables = peopleTables(box)
  return target ? tables.find(table => table.id === target) : tables[0]
}
export function previewBook(box: Box, cells: string[][], target?: string): PreviewRow[] | undefined {
  const me = box.one('person', box.me), table = destination(box, target)
  if (!me || !canImport(box, me) || !table) return
  const start = cells.slice(0, 30).findIndex(row => row.some(cell => labels.phone.includes(plain(cell))))
  if (start < 0) return
  const face = faceOf(table), index = contactIndex(box), codes = new Map(box.all('buyer').map(one => [one.code.toLowerCase(), one.id]))
  const staff = box.all('person').filter(one => !one.left && !one.agent && one.access !== 'guest'), known = sources(box), stages = toldOf(box)
  const header = cells[start]!.map(plain), lines = new Map<string, number[]>()
  const rows = cells.slice(start + 1).flatMap((cells, offset) => {
    const get = (key: keyof typeof labels) => cells[header.findIndex(name => labels[key].includes(name))]?.trim() ?? ''
    if (!cells.some(cell => cell.trim())) return []
    const phone = get('phone'), line = start + offset + 2, numbers = linesOf(box, phone)
    for (const n of numbers) { if (!lines.has(n)) lines.set(n, []); lines.get(n)!.push(line) }
    return [{ get, phone, numbers, line }]
  })
  const preview = rows.map(({ get, line, phone, numbers }): PreviewRow => {
    const name = get('name'), warnings: Warning[] = [], base = { line, phone, name, warnings }
    const fail = (issue: Issue): PreviewRow => ({ ...base, state: 'error', issue })
    const duplicate = [...new Set(numbers.flatMap(n => lines.get(n) ?? []))]
    if (duplicate.length > 1) return { ...base, state: 'duplicate', duplicate }
    const code = get('code').toLowerCase(), byCode = codes.get(code), email = get('email'), source = get('source')
    if (code && (!byCode || box.one('row', byCode)?.bin || box.one('row', byCode)?.table !== table.id)) return fail('badCode')
    if ((!phone && !code) || (phone && (!face.phone || !numbers.length || numbers.some(n => !/^[1-9]\d{8,14}$/.test(n))))) return fail('badPhone')
    if (email && (!face.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return fail('badEmail')
    const ids = new Set([...index.find('phone', phone), ...index.find('email', email), ...(code && byCode ? [byCode] : [])].filter(id => box.one('row', id)?.table === table.id))
    if (ids.size > 1) return fail('conflict')
    const [id] = ids, had = box.one('row', id)
    if (!face.name || (!had && !name)) return fail('needName')
    const values: Row['values'] = had ? { ...had.values } : { [face.name.id]: name, ...(face.phone ? { [face.phone.id]: phone } : {}), ...(email && face.email ? { [face.email.id]: email } : {}) }
    if (had && name && name !== values[face.name.id]) warnings.push('keptName')
    if (had && phone && face.phone && phone !== values[face.phone.id]) warnings.push('keptPhone')
    if (source && !known.includes(source)) return fail('badSource')
    if (source && had?.came && source !== had.came.first.source) warnings.push('keptSource')
    const seller = get('seller').toLowerCase(), who = staff.filter(one => [one.name, one.id, one.email].some(v => v && v.toLowerCase() === seller))
    if (seller && who.length !== 1) return fail('badSeller')
    if (seller) Object.assign(values, assigned(table, who[0]!.id))
    const group = get('group')
    if (group) {
      const option = face.kind?.options?.find(o => o.id === group || plain(o.label) === plain(group))
      if (!option || !face.kind) return fail('badGroup')
      values[face.kind.id] = option.id
    }
    const stage = plain(get('stage'))
    if (['ordered', 'bought', 'repeat', 'again', 'da mua', 'da dat', 'khach quen'].includes(stage)) warnings.push('derived')
    else if (stage && (!isTold(stage) || stage === 'talking/back')) return fail('badStage')
    return { ...base, state: had ? 'match' : 'fresh', values, id, before: had?.at, seller: seller ? who[0]!.id : undefined,
      source: had?.came ? undefined : source || undefined, stage: isTold(stage) && stages.get(id ?? '') !== stage ? stage : undefined }
  })
  // Alternate numbers can identify the same stored page. Two fresh rows can also share an email.
  const holders = new Map<string, number[]>()
  const keyOf = (item: PreviewRow) => {
    if (item.id) return 'row/' + item.id
    const email = face.email && item.values?.[face.email.id]
    return email ? 'email/' + String(email).toLowerCase() : undefined
  }
  for (const item of preview) {
    const key = keyOf(item)
    if (!key) continue
    if (!holders.has(key)) holders.set(key, [])
    holders.get(key)!.push(item.line)
  }
  return preview.map((item): PreviewRow => {
    const duplicate = holders.get(keyOf(item) ?? '')
    if (!duplicate || duplicate.length < 2) return item
    const { line, phone, name } = item
    return { line, phone, name, state: 'duplicate', duplicate, warnings: [] }
  }).sort((a, b) => rank[a.state] - rank[b.state] || a.line - b.line)
}

export function applyBook(box: Box, cells: string[][], preview: PreviewRow[], target?: string) {
  const checked = previewBook(box, cells, target), table = destination(box, target)
  if (!table || !checked || !same(checked, preview)) return
  const at = Date.now(), by = box.me, file = newId(), valid = checked.filter(row => row.values)
  let order = box.all('row').reduce((n, row) => row.table === table.id ? Math.max(n, row.order) : n, 0), changed = 0
  box.together(() => {
    for (const item of valid) {
      const had = box.one('row', item.id), id = had?.id ?? newId()
      if (!had || !same(had.values, item.values) || item.source || (item.seller && !faceOf(table).person && item.seller !== had.intake?.seller)) {
        box.put('row', { ...(had ?? { id, made: at, order: ++order, table: table.id }), by, at, values: item.values!,
          intake: { file, before: had?.at, seller: item.seller ?? had?.intake?.seller, source: item.source },
          ...(item.source ? { came: acquired(box, item.source, at) } : {}) })
      } else if (!item.stage) continue
      if (item.stage) box.put('call', { id: newId(), to: id, name: item.name, why: 'import', how: 'skip', stage: item.stage, by, at })
      changed++
    }
  })
  return changed
}
