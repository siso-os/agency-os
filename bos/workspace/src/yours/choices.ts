// origin: workspace. Only rules and presentation choices travel with a person. No records, totals or executable expressions.
import type { House, Person, Role } from '../base/model.ts'
import type { Need } from '../order-rules/heaps.ts'

export const VIEWS = ['list', 'cards', 'open', 'tickets', 'timeline'] as const
export type View = typeof VIEWS[number]
export type Screen = 'phone' | 'desk'
export type Show = 'todo' | 'owe' | 'all' | 'off'
export type Heap = 'web' | Need
export interface Question { q: string; show: Show | 'search'; heap: Heap | ''; before: string; view: View }
export type Pin = { id: string; rule: Question }
export interface SavedFilterSort { by: string; down?: boolean }
export interface SavedFilterValue { filters: Record<string, string | string[]>; sort?: SavedFilterSort | null }
type Slots = {
  'desk.mug': string
  'app.mode': House['mode']
  'app.spacing': NonNullable<House['spacing']>
} & Record<`home.order.${Screen}`, string[]> & Record<`home.board.${Screen}`, HomeBoardChoice> & Record<`menu.${Screen}`, MenuChoice> & Record<`home.pin.${string}`, Question | false>
  & Record<`orders.view.${Screen}` | `home.view.${string}.${Screen}`, View>
  & Record<`filter.${string}`, SavedFilterValue>
  & Record<`cols.${string}`, string[]>
export type Slot = keyof Slots
export type Choices = Partial<{ [K in Slot]: { v: 1; value: Slots[K] } }>
export const pinKey = (id: string): `home.pin.${string}` => `home.pin.${id}`
export const filterKey = (screen: string): `filter.${string}` => `filter.${screen}`
export const colsKey = (screen: string): `cols.${string}` => `cols.${screen}`
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
/** The cards of the first page in their order: how wide each lies, and which are put away. */
export type HomeBoardChoice = { id: string; span: 'half' | 'wide' | 'full'; off?: true }[]
/** The pages of the menu in their order: which are put away, and the part one was moved into (`shell/rows.ts`). It never opens a page: what a person may not see is not in the menu it is laid over. */
export type MenuChoice = { id: string; off?: true; in?: string }[]
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const view = (x: unknown): x is View => VIEWS.some((v) => v === x)
const rule = (x: unknown) => record(x) && Object.keys(x).length === 5 && typeof x.q === 'string' && x.q.length <= 120
  && ['todo', 'owe', 'all', 'off', 'search'].some((s) => x.show === s) && ['', 'web', 'confirm', 'make', 'hand', 'owe', 'spare'].some((h) => x.heap === h)
  && typeof x.before === 'string' && (!x.before || isTime(x.before)) && view(x.view)
const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype'])
const validFilterValue = (x: unknown): boolean => {
  if (!record(x)) return false
  const keys = Object.keys(x)
  if (!keys.includes('filters') || keys.some((k) => k !== 'filters' && k !== 'sort')) return false
  if (!record(x.filters)) return false
  const entries = Object.entries(x.filters)
  if (entries.length > 24) return false
  for (const [k, v] of entries) {
    if (BAD_KEY.has(k) || !/^[a-zA-Z0-9._-]{1,48}$/.test(k)) return false
    if (typeof v === 'string') { if (v.length > 200) return false }
    else if (Array.isArray(v)) { if (v.length > 50 || !v.every((item) => typeof item === 'string' && item.length <= 200)) return false }
    else return false
  }
  if (x.sort !== undefined && x.sort !== null) {
    if (!record(x.sort)) return false
    const sk = Object.keys(x.sort)
    if (!sk.includes('by') || sk.some((k) => k !== 'by' && k !== 'down')) return false
    if (typeof x.sort.by !== 'string' || !x.sort.by || x.sort.by.length > 48) return false
    if (x.sort.down !== undefined && typeof x.sort.down !== 'boolean') return false
  }
  return true
}
const validCols = (x: unknown): boolean => Array.isArray(x) && x.length > 0 && x.length <= 80 && new Set(x).size === x.length && x.every((id) => typeof id === 'string' && /^[a-zA-Z0-9:._-]{1,64}$/.test(id))
const valid = (key: string, x: unknown) => {
  if (key === 'desk.mug') return typeof x === 'string' && x.length <= 48 && !/[\r\n]/.test(x)
  if (key === 'app.mode') return x === 'dark' || x === 'light' || x === 'system'
  if (key === 'app.spacing') return x === 'close' || x === 'normal' || x === 'open'
  if (/^home\.order\.(phone|desk)$/.test(key)) return Array.isArray(x) && x.length <= 64 && new Set(x).size === x.length && x.every((id) => typeof id === 'string' && /^(needs|pages|day|pin-[a-z0-9]{1,24})$/.test(id))
  if (/^home\.board\.(phone|desk)$/.test(key)) return Array.isArray(x) && x.length <= 32 && x.every((one) => record(one) && typeof one.id === 'string' && /^[a-z_]{1,24}$/.test(one.id) && ['half', 'wide', 'full'].some((span) => one.span === span) && (one.off === undefined || one.off === true) && Object.keys(one).every((name) => name === 'id' || name === 'span' || name === 'off')) && new Set(x.map((one) => one.id)).size === x.length
  if (/^menu\.(phone|desk)$/.test(key)) return Array.isArray(x) && x.length <= 256 && x.every((one) => record(one) && typeof one.id === 'string' && /^[a-z0-9][\w/-]{0,95}$/.test(one.id) && (one.off === undefined || one.off === true) && (one.in === undefined || (typeof one.in === 'string' && /^[a-z]{1,12}$/.test(one.in))) && Object.keys(one).every((name) => name === 'id' || name === 'off' || name === 'in')) && new Set(x.map((one) => one.id)).size === x.length
  if (/^home\.pin\.[a-z0-9]{1,24}$/.test(key)) return x === false || rule(x)
  if (/^filter\.[a-z0-9][a-z0-9._-]{0,47}$/.test(key)) return validFilterValue(x)
  if (/^cols\.[a-z0-9][a-z0-9._-]{0,47}$/.test(key)) return validCols(x)
  return /^(orders\.view|home\.view\.[a-z0-9]{1,24})\.(phone|desk)$/.test(key) && view(x)
}

/** Read an earlier card name as tickets. Unknown versions stay stored until the person resets that piece. */
function upgrade(key: string, choice: unknown) {
  if (!record(choice)) return
  const value = choice.v === 0 && choice.value === 'cards' ? 'tickets' : choice.value
  if ((choice.v === 0 || choice.v === 1) && valid(key, value)) return { v: 1, value }
}
export function validChoices(next: unknown, old: Choices | undefined, locked: boolean) {
  if (next === undefined) return true
  if (!record(next) || Object.keys(next).length > 128) return false
  return Object.entries(next).every(([key, choice]) => {
    if (Object.hasOwn(old ?? {}, key) && JSON.stringify(old?.[key as Slot]) === JSON.stringify(choice)) return true
    return !(locked && key.startsWith('app.')) && record(choice) && choice.v === 1 && Object.keys(choice).length === 2 && valid(key, choice.value)
  })
}
export function resolve(house: House, me: Person | undefined, roles: Role[], safe = false) {
  const defaults = Object.assign({}, house.personal, ...((me?.roles ?? []).map((id) => roles.find((one) => one.id === id)?.personal))) as Choices
  const active: Choices = {}, failed: string[] = []
  if (!safe) for (const [key, choice] of Object.entries<unknown>({ ...defaults, ...me?.personal })) {
    if (house.keeps && key.startsWith('app.')) continue
    const part = upgrade(key, choice)
    if (part) Object.assign(active, { [key]: part })
    else {
      failed.push(key)
      // A retired way of drawing a pin must not retire an otherwise usable filter.
      if (key.startsWith('home.pin.') && record(choice) && record(choice.value)) {
        const plain = { ...choice.value, view: 'list' }
        if (valid(key, plain)) Object.assign(active, { [key]: { v: 1, value: plain } })
      }
    }
  }
  const pins = Object.entries(active).flatMap(([key, choice]): Pin[] => key.startsWith('home.pin.') && choice?.value ? [{ id: key.slice(9), rule: choice.value as Question }] : [])
  return { active, defaults, failed, pins, mode: active['app.mode']?.value ?? house.mode, spacing: active['app.spacing']?.value ?? house.spacing }
}
export function place(ids: string[], saved: string[] = []) {
  return [...saved.filter((id) => ids.includes(id)), ...ids.filter((id) => !saved.includes(id))]
}
export function pickups<T extends { order: { placed?: { pickup?: boolean }; state: string; day?: string; time?: string } }>(rows: T[], today: string, before: string) {
  let missing = 0
  const matches = rows.filter(({ order }) => {
    if (!order.placed?.pickup || order.state === 'over' || order.state === 'cancelled' || (order.day && order.day !== today)) return false
    if (!order.day || !order.time || !isTime(order.time)) { missing++; return false }
    return order.time < before
  })
  return { matches, missing }
}
