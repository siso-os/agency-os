// The card of the walk says what somebody may do on a page, read from their rights: for every job a business makes, without a word written for it.
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Role } from '../workspace/src/base/model.ts'
import '../workspace/src/all.tsx'
import dutyEn from '../workspace/src/every-page/duty-en.ts'
import dutyVi from '../workspace/src/every-page/duty-vi.ts'
import type { Duties } from '../workspace/src/every-page/duties.ts'
import { jobsOn, mayOn, sayMay } from '../workspace/src/every-page/may.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const start = await shop(), goods = start.table!.find((one) => one.sell?.price && one.stock?.cost)!
const all = { sees: 'all', add: true, change: true } as const
const job = (id: string, more: Partial<Role>): Role => ({ id, name: id, order: 1, opens: ['goods', 'stock', 'orders', 'till', 'debts', 'profit', 'docs', 'customers', 'deliver'], parts: {}, tables: {}, ...more }) as Role
const jobs = [
  job('seller', { cuts: true, hideSuppliers: true, parts: { orders: all, owed: all, customers: all, docs: { sees: 'all' } }, tables: { [goods.id]: { ...all, columns: { [goods.stock!.cost!]: 'hidden', [goods.sell!.price!]: 'read' } } } }),
  job('packer', { parts: { orders: { sees: 'all', change: true }, customers: { sees: 'own' } }, tables: { [goods.id]: { sees: 'all' } } }),
  job('books', { parts: { orders: all, bills: all }, tables: { [goods.id]: { sees: 'all' } } }),
]
const box = new Box(memorySource(), { ...start, role: jobs }), as = (...roles: string[]) => ({ id: 'x', name: 'X', access: 'member', roles }) as unknown as Person
const says = (role: string, page: string, lang: 'en' | 'vi' = 'en') => sayMay(box, as(role), page, lang).join(' ')

it('says what a job may not do, and what it does not see', () => {
  expect(says('seller', 'goods')).toBe('You do not set the prices. You do not see what things cost us or who we buy from.')
  expect(says('seller', 'docs')).toBe('You look here. Changing is for somebody else.')
  expect(says('packer', 'orders')).toBe('You may change what is here, not add to it.')
  expect(says('packer', 'customers')).toBe('You see only your own here.')
  expect(says('packer', 'goods', 'vi')).toContain('Bạn chỉ xem ở đây.')
})
it('says who may lower a price, and nothing of it to whoever only packs', () => {
  expect(says('seller', 'till')).toBe('You may lower a price.')
  expect(says('books', 'orders')).toBe('A price is as it stands. Ask before you lower one.')
  expect(says('packer', 'orders')).not.toContain('price')
})
it('is quiet where somebody may do all of it, where no right speaks of the page, and to an owner', () => {
  expect(says('seller', 'debts')).toBe('')
  expect(says('seller', 'home')).toBe('')
  const timed = new Box(memorySource(), { ...start, role: [job('timed', { opens: ['time'], parts: { hours: { sees: 'own', add: true, change: true } } })] })
  expect(mayOn(timed, timed.all('role'), 'time')).toBe('own')
  expect(sayMay(timed, as('timed'), 'time', 'en')).toEqual([])
  expect(sayMay(box, { ...as(), access: 'owner' } as Person, 'goods', 'en')).toEqual([])
})
it('takes whoever keeps the books for a writer of the profit, and anybody else for a reader', () => {
  expect(mayOn(box, [jobs[2]!], 'profit')).toBe('change')
  expect(mayOn(box, [jobs[0]!], 'profit')).toBe('look')
})
it('puts the jobs side by side for an owner, only where they differ', () => {
  expect(jobsOn(box, 'docs')).toEqual([{ may: 'look', names: ['seller'] }])
  expect(jobsOn(box, 'orders')).toEqual([{ may: 'change', names: ['seller', 'books'] }, { may: 'mend', names: ['packer'] }])
  expect(jobsOn(box, 'till')).toEqual([{ may: 'change', names: ['seller', 'books'] }, { may: 'mend', names: ['packer'] }])
  expect(jobsOn(box, 'home')).toEqual([])
  const more = new Box(memorySource(), { ...start, role: [...jobs, job('chief', { tables: { [goods.id]: all } })] })
  expect(jobsOn(more, 'goods')).toEqual([{ may: 'change', names: ['seller', 'chief'] }, { may: 'price', names: ['chief'] }, { may: 'look', names: ['packer', 'books'] }])
})
it('has a line for lookers on the same pages in both languages', () => {
  const looks = (of: Duties) => Object.keys(of).filter((id) => of[id]![2]).sort()
  expect(looks(dutyVi)).toEqual(looks(dutyEn))
  expect(looks(dutyEn).length).toBeGreaterThan(15)
})
