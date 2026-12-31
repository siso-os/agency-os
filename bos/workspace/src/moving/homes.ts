// origin: siso build. Where a business that moves in is put: its products, customers and suppliers go in the tables that are here for them, with the
// columns they lack added; where there is no such table, one is made.
import { TONES } from '../base/glyph-names.ts'
import { fold } from '../base/fold.ts'
import type { Choice, Field, PersonalAccess, Table } from '../base/model.ts'
import type { ReadyId } from '../roles/api.ts'

export type Part = 'goods' | 'people' | 'makers'
export interface Homes { goods: Table; people: Table; makers: Table; /** By part, which column says what. */ at: Record<Part, Record<string, string>>; /** The ones that are not as they were. */ touched: Set<string> }
const NAMES: Record<string, [en: string, vi: string, type: Field['type']]> = {
  name: ['Name', 'Tên', 'text'], picture: ['Picture', 'Ảnh', 'picture'], price: ['Price', 'Giá bán', 'money'], was: ['Price before', 'Giá cũ', 'money'], group: ['Group', 'Nhóm', 'choice'], here: ['In stock', 'Tồn kho', 'number'], code: ['Code', 'Mã', 'text'], brand: ['Brand', 'Hãng', 'text'], cost: ['Cost', 'Giá vốn', 'money'], from: ['Supplier', 'Nhà cung cấp', 'link'], about: ['About', 'Mô tả', 'long'], online: ['On the web', 'Bán trên web', 'check'],
  email: ['Email', 'Email', 'email'], phone: ['Phone', 'Điện thoại', 'phone'], town: ['Town', 'Tỉnh thành', 'text'], address: ['Address', 'Địa chỉ', 'text'], note: ['Note', 'Ghi chú', 'long'],
}
const ALIKE: Record<string, string[]> = { town: ['town', 'city', 'tinh thanh', 'thanh pho'], address: ['address', 'dia chi'], note: ['note', 'notes', 'ghi chu'] }
const GOODS = ['name', 'picture', 'price', 'was', 'group', 'here', 'code', 'brand', 'cost', 'from', 'about', 'online'], WHO = ['name', 'email', 'phone', 'town', 'address', 'note']

/** `mark`: what every id made here starts with. */
export function homesIn(tables: readonly Table[], mark: string, vi: boolean, by: string, at: number): Homes {
  const touched = new Set<string>(), say = (en: string, viet: string) => (vi ? viet : en), last = Math.max(0, ...tables.map((one) => one.order))
  const field = (key: string, more: Partial<Field> = {}): Field => { const [en, viet, type] = NAMES[key]!; return { id: key, name: say(en, viet), type, ...(type === 'choice' ? { options: [] } : {}), ...more } }
  const fresh = (id: string, n: number, [name, one, icon]: [string, string, string], fields: Field[], more: Partial<Table> = {}): Table => { touched.add(`${mark}-${id}`); return { id: `${mark}-${id}`, name, one, icon, order: last + n, fields, views: [{ id: 'all', name: say('Everything', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }], by, at, ...more } }
  const had = tables.filter((one) => !!one.sell).sort((a, z) => a.order - z.order)[0], supplied = had?.stock?.from ? had.fields.find((one) => one.id === had.stock!.from)?.to : undefined
  const makers = structuredClone(tables.find((one) => one.id === (supplied ?? `${mark}-makers`))) ?? fresh('makers', 3, [say('Suppliers', 'Nhà cung cấp'), say('Supplier', 'Nhà cung cấp'), 'Truck'], WHO.map((key) => field(key)))
  const people = structuredClone(tables.find((one) => one.id === `${mark}-people`) ?? tables.filter((one) => one.id !== makers.id && one.id !== had?.id && one.fields.some((each) => each.type === 'email' || each.type === 'phone')).sort((a, z) => a.order - z.order)[0]) ?? fresh('people', 2, [say('Customers', 'Khách hàng'), say('Customer', 'Khách hàng'), 'Users'], WHO.map((key) => field(key)))
  const goods = structuredClone(had) ?? fresh('goods', 1, [say('Products', 'Sản phẩm'), say('Product', 'Sản phẩm'), 'Package'], GOODS.map((key) => field(key, key === 'from' ? { to: makers.id } : {})), { stock: { field: 'here', cost: 'cost', from: 'from', moves: [] }, sell: { price: 'price', was: 'was', group: 'group', picture: 'picture', code: 'code', brand: 'brand', words: 'about', facts: [], online: 'online' } })
  const add = (table: Table, one: Field) => { const id = table.fields.some((each) => each.id === one.id) ? `${mark}-${one.id}` : one.id; if (!table.fields.some((each) => each.id === id)) table.fields.push({ ...one, id }); touched.add(table.id); return id }
  const sell = goods.sell!, stock = (goods.stock ??= { field: '', moves: [] })
  const take = (key: string, own: string | undefined, set: (id: string) => void, more: Partial<Field> = {}) => { if (own) return own; const id = add(goods, field(key, more)); set(id); return id }
  const at_goods = {
    name: goods.fields[0]!.id, price: sell.price, was: take('was', sell.was, (id) => { sell.was = id }), group: take('group', sell.group, (id) => { sell.group = id }), picture: take('picture', sell.picture, (id) => { sell.picture = id }), code: take('code', sell.code, (id) => { sell.code = id }), brand: take('brand', sell.brand, (id) => { sell.brand = id }), about: take('about', sell.words, (id) => { sell.words = id }), online: take('online', sell.online, (id) => { sell.online = id }),
    here: take('here', stock.field, (id) => { stock.field = id }), cost: take('cost', stock.cost, (id) => { stock.cost = id }), from: take('from', stock.from, (id) => { stock.from = id }, { to: makers.id }),
  }
  const who = (table: Table) => Object.fromEntries(WHO.map((key) => { if (key === 'name') return [key, table.fields[0]!.id]; const kind = NAMES[key]![2], own = table.fields.find((one) => (kind === 'email' || kind === 'phone' ? one.type === kind : ['text', 'long'].includes(one.type) && ALIKE[key]!.includes(fold(one.name)))); return [key, own?.id ?? add(table, field(key))] }))
  return { goods, people, makers, touched, at: { goods: at_goods, people: who(people), makers: who(makers) } }
}
/** The column of a fact ("Công suất"), made when it is not there yet. */
export function factIn(homes: Homes, mark: string, name: string): string {
  const { goods } = homes, found = goods.fields.find((one) => fold(one.name) === fold(name) && ['text', 'long'].includes(one.type)); if (found) return found.id
  const id = `${mark}-f${goods.fields.length}`; goods.fields.push({ id, name, type: 'text' }); goods.sell!.facts = [...(goods.sell!.facts ?? []), id]; homes.touched.add(goods.id); return id
}
export function choiceIn(homes: Homes, mark: string, label: string): string {
  const field = homes.goods.fields.find((one) => one.id === homes.at.goods.group)!, all = (field.options ??= []), found = all.find((one) => fold(one.label) === fold(label)); if (found) return found.id
  const one: Choice = { id: `${mark}-c${all.length}`, label, tone: TONES[all.length % TONES.length]! }; field.options = [...all, one]; homes.touched.add(homes.goods.id); return one.id
}
/** Where the history of a supplier stands: a column of its own, for only these roles, made when there is one to keep. */
export const historyOf = ({ makers }: Homes, mark: string): string | undefined => makers.fields.find((one) => one.id === `${mark}-history`)?.id
export function historyIn(homes: Homes, mark: string, vi: boolean, seenBy: () => string[]): string {
  const id = `${mark}-history`; if (historyOf(homes, mark)) return id
  homes.makers.fields.push({ id, name: vi ? 'Lịch sử nhập hàng' : 'What we bought', type: 'long', seenBy: seenBy() }); homes.touched.add(homes.makers.id); return id
}
/** Written on a person, not on their roles: with it not one of them opens suppliers or buying prices again. */
export const noSuppliersIn = ({ goods, makers, at }: Homes): PersonalAccess =>
  ({ rights: ['suppliers', `tables.${makers.id}.sees`], deny: [at.goods.cost!, at.goods.from!].map((field) => `${goods.id}.${field}`) })
/** Written on a person when cost/margin viewing is explicitly denied (e.g. gia_von.xem = false). */
export const noCostIn = ({ goods, at }: Homes): PersonalAccess =>
  ({ deny: [`${goods.id}.${at.goods.cost!}`] })
/** Combine imported per-person supplier and cost overrides. Denials always win over grants. */
export function staffAccessIn(homes: Homes, { noSuppliers, noCost, seesCost }: { noSuppliers?: boolean; noCost?: boolean; seesCost?: boolean }): PersonalAccess | undefined {
  const costPath = `${homes.goods.id}.${homes.at.goods.cost!}`
  const rights: string[] = [], deny: string[] = [], read: string[] = []
  if (noSuppliers) {
    const base = noSuppliersIn(homes)
    rights.push(...(base.rights ?? []))
    deny.push(...(base.deny ?? []))
  }
  if (noCost && !deny.includes(costPath)) deny.push(costPath)
  if (seesCost && !noSuppliers && !noCost) read.push(costPath)
  if (!rights.length && !deny.length && !read.length) return undefined
  return { ...(rights.length ? { rights } : {}), ...(deny.length ? { deny } : {}), ...(read.length ? { read } : {}) }
}
export const LIKE: readonly ReadyId[] = ['accounts', 'sales', 'warehouse', 'desk', 'manager', 'books']
