// origin: siso build. A buying company with several people on their own page: roles (buyer / approver / admin), per-order spending limits,
// internal approval by someone else inside that company when an order or counter-quote goes over a person's limit, and last-active-admin protection. Pure.
import type { Box } from '../base/box.ts'
import { newId, type Buyer, type BuyerPerson, type BuyerRole, type Order, type Person } from '../base/model.ts'
import { samePhone, sureOf } from '../base/phones.ts'
import { dayKey } from '../fields/values.ts'
import { keepersOf } from '../order-rules/acts.ts'
import { worthOf } from '../order-rules/api.ts'
import { hasCompanyCapability, isBuyerRole, MOST_PEOPLE, roleHasCapability, type CompanyCapability } from './people.ts'
import { buyerOf, type Here } from './price.ts'
import { isOver, newest } from './versions.ts'

export { hasCompanyCapability, isBuyerRole, roleHasCapability, type CompanyCapability }

export const BUYER_ROLES: readonly BuyerRole[] = ['buyer', 'approver', 'admin']
export const roleOf = (one: Pick<BuyerPerson, 'role'>): BuyerRole => one.role ?? 'buyer'
export const activePeople = (buyer: Pick<Buyer, 'people'> | undefined): BuyerPerson[] => (buyer?.people ?? []).filter((one) => !one.off)
/** Does this buying company use multi-person purchasing roles or limits? */
export const hasTeam = (buyer: Pick<Buyer, 'people'> | undefined): boolean => (buyer?.people ?? []).some((one) => one.role !== undefined || one.limit !== undefined)
/** Is this total strictly above this person's per-order spending limit? */
export const overSpend = (actor: Pick<BuyerPerson, 'limit'> | undefined, total: number): boolean => !!actor && actor.limit !== undefined && total > actor.limit
/** Current total of a draft trade order or quote version, in whole minor currency units. */
export const companyTotalOf = (order: Order): number => (order.quote?.versions?.length ? newest(order)!.all : worthOf(order))
/** Still waiting for an internal yes from someone else inside the buying company? */
export function needsCompanyYes(order: Order): boolean {
  if (order.state !== 'draft' || !order.company?.need) return false
  const total = companyTotalOf(order)
  return !order.company.yes || order.company.yes.total < total
}
/** Can `actor` give the internal company yes to `order`? Never the person who created it, and must hold `company:approve`. */
export function canApproveCompany(actor: BuyerPerson | undefined, order: Pick<Order, 'state' | 'company'>): boolean {
  if (order.state !== 'draft' || !hasCompanyCapability(actor, 'company:approve')) return false
  return order.company?.by !== actor!.id
}

/** What one person at a buying company sees of their own colleagues. Never another company's people. */
export interface CompanyMember { id: string; name: string; does?: string; phone?: string; email?: string; role: BuyerRole; limit?: number; off?: true }
export const companyPeopleOf = (here: Here, row: string): CompanyMember[] => (buyerOf(here, row)?.people ?? []).map(({ id, name, does, phone, email, role, limit, off }) => ({
  id, name, ...(does ? { does } : {}), ...(phone ? { phone } : {}), ...(email ? { email } : {}), role: roleOf({ role }), ...(limit !== undefined ? { limit } : {}), ...(off ? { off } : {}),
}))

export interface CompanyApproval {
  id: string; number: string; kind: 'order' | 'quote'; day: string; all: number; currency: string; words: string
  by: string; byName: string; needs: boolean; approvedBy?: string; approvedTotal?: number; version?: number; expired?: boolean
}
/** Draft trade orders and quotes of THIS company that involve company spending-limit approvals. Never another company's. */
export function companyApprovalsOf(here: Here, row: string, today = dayKey(Date.now())): CompanyApproval[] {
  const people = new Map((buyerOf(here, row)?.people ?? []).map((one) => [one.id, one.name]))
  return here.all('order')
    .filter((one) => one.row === row && one.state === 'draft' && !!one.company && (one.from === 'trade' || !!one.quote))
    .sort((a, z) => z.at - a.at)
    .map((one) => {
      const last = one.quote ? newest(one) : undefined
      const all = last ? last.all : worthOf(one)
      const needs = needsCompanyYes(one)
      return {
        id: one.id, number: one.number, kind: one.quote ? 'quote' as const : 'order' as const,
        day: dayKey(one.at), all, currency: last?.currency ?? one.currency,
        words: (last?.lines ?? one.lines).map((each) => each.words).filter(Boolean).slice(0, 3).join(', '),
        by: one.company!.by, byName: one.company!.name || people.get(one.company!.by) || '',
        needs,
        ...(one.company!.yes ? { approvedBy: one.company!.yes.name, approvedTotal: one.company!.yes.total } : {}),
        ...(last ? { version: last.n, ...(isOver(last, today) ? { expired: true } : {}) } : {}),
      }
    })
}

function tellSeller(box: Box, order: Order, en: string, vi: string) {
  const words = box.one('house', 'house')!.lang === 'vi' ? vi : en
  for (const to of keepersOf(box, order)) {
    const one: Person | undefined = box.one('person', to)
    if (one && !one.left && !one.agent) box.put('notice', { id: newId(), to, by: box.me, at: Date.now(), words: `${words} ${order.number}`, on: { of: 'order', id: order.id } })
  }
}

export type ApproveResult = 'gone' | 'role' | 'self' | 'closed' | 'ok'
/** Another approver or admin inside the same buying company approves an over-limit trade order or quote version. */
export function approveCompanyOrder(box: Box, row: string, id: string, actor: BuyerPerson | undefined, now = Date.now()): ApproveResult {
  const order = box.one('order', id)
  if (!order || order.row !== row) return 'gone'
  if (order.state !== 'draft' || (!order.quote && order.from !== 'trade')) return 'closed'
  const last = order.quote ? newest(order) : undefined
  if (last && isOver(last, dayKey(now))) return 'closed'
  if (!hasCompanyCapability(actor, 'company:approve')) return 'role'
  if (order.company?.by === actor!.id) return 'self'
  const total = companyTotalOf(order)
  if (!Number.isSafeInteger(total) || total < 0) return 'closed'
  const wasWaiting = needsCompanyYes(order)
  box.quietly(() => {
    box.patch('order', id, {
      company: {
        by: order.company?.by ?? '',
        ...(order.company?.name ? { name: order.company.name } : {}),
        need: false,
        yes: { by: actor!.id, name: actor!.name, at: now, total },
      },
    })
    if (wasWaiting && !order.quote) tellSeller(box, order, 'Approved inside their company, waits for your yes:', 'Đã được duyệt nội bộ công ty khách, chờ bạn đồng ý:')
  })
  return 'ok'
}

export type AddPersonResult = 'role' | 'name' | 'contact' | 'limit' | 'many' | 'dup' | BuyerPerson
/** Company admin adds another buyer/approver/admin to their own company. */
export function addCompanyPerson(
  box: Box,
  row: string,
  actor: BuyerPerson | undefined,
  input: { name: string; email?: string; phone?: string; does?: string; role?: BuyerRole; limit?: number },
  now = Date.now(),
): AddPersonResult {
  if (!hasCompanyCapability(actor, 'company:manage')) return 'role'
  const buyer = buyerOf(box, row); if (!buyer) return 'role'
  const name = input.name.trim(), email = input.email?.trim() ?? '', phone = input.phone?.trim() ?? '', does = input.does?.trim() ?? ''
  if ([...name].length < 2 || name.length > 100) return 'name'
  const hasEmail = !!email && /^\S+@\S+\.\S+$/.test(email)
  const surePhone = phone ? sureOf(box, phone) : undefined
  if (!hasEmail && !surePhone) return 'contact'
  if (input.limit !== undefined && (!Number.isSafeInteger(input.limit) || input.limit < 0)) return 'limit'
  const list = buyer.people ?? []
  if (list.length >= MOST_PEOPLE) return 'many'
  const mailKey = email.toLowerCase()
  if (list.some((one) => (hasEmail && one.email?.trim().toLowerCase() === mailKey) || (surePhone && one.phone && samePhone(sureOf(box, one.phone) ?? one.phone, surePhone)))) return 'dup'
  const assigned: BuyerRole = isBuyerRole(input.role) ? input.role : list.some((one) => hasCompanyCapability(one, 'company:manage')) ? 'buyer' : 'admin'
  const made: BuyerPerson = {
    id: newId(), name,
    ...(does ? { does: does.slice(0, 80) } : {}),
    ...(hasEmail ? { email } : {}),
    ...(surePhone ? { phone } : {}),
    role: assigned,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
    yes: now,
  }
  box.quietly(() => { box.patch('buyer', row, { people: [...list, made] }) })
  return made
}

export type EditPersonResult = 'role' | 'gone' | 'limit' | 'admin' | 'ok'
/** Company admin changes a colleague's role, spending limit, or active state. Refuses demoting/pausing the last active admin. */
export function editCompanyPerson(
  box: Box,
  row: string,
  actor: BuyerPerson | undefined,
  targetId: string,
  patch: { role: BuyerRole; limit?: number; off?: boolean },
): EditPersonResult {
  if (!hasCompanyCapability(actor, 'company:manage')) return 'role'
  const buyer = buyerOf(box, row), list = buyer?.people ?? []
  const target = list.find((one) => one.id === targetId); if (!target) return 'gone'
  if (!isBuyerRole(patch.role)) return 'role'
  if (patch.limit !== undefined && (!Number.isSafeInteger(patch.limit) || patch.limit < 0)) return 'limit'
  const hadManage = hasCompanyCapability(target, 'company:manage')
  const keepsManage = !patch.off && roleHasCapability(patch.role, 'company:manage')
  if (hadManage && !keepsManage) {
    const activeManagers = list.filter((one) => hasCompanyCapability(one, 'company:manage')).length
    if (activeManagers <= 1) return 'admin'
  }
  const next = list.map((one) => {
    if (one.id !== targetId) return one
    const { limit: _oldLimit, off: _oldOff, ...rest } = one
    return { ...rest, role: patch.role, ...(patch.limit !== undefined ? { limit: patch.limit } : {}), ...(patch.off ? { off: true as const } : {}) }
  })
  box.quietly(() => { box.patch('buyer', row, { people: next }) })
  return 'ok'
}
