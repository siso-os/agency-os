// origin: a partner's rules, taken over as code and set on the box. The people at a customer: a name, what they do, how to reach them, and one of them the
// main one. Each is written down because they said yes to it, and that day stands with them. Whoever is taken out is gone: the server clears the log of them
// too (`server/forget.ts`), so no undo, no search and no file brings them back. Pure.
import { newId, type Buyer, type BuyerPerson, type BuyerRole } from '../base/model.ts'

export type CompanyCapability = 'company:approve' | 'company:manage'

const CAPABILITIES_BY_LEVEL: Record<BuyerRole, readonly CompanyCapability[]> = {
  buyer: [],
  approver: ['company:approve'],
  admin: ['company:approve', 'company:manage'],
}

export const isBuyerRole = (value: unknown): value is BuyerRole =>
  typeof value === 'string' && Object.hasOwn(CAPABILITIES_BY_LEVEL, value)

export const roleHasCapability = (level: BuyerRole, capability: CompanyCapability): boolean =>
  isBuyerRole(level) && CAPABILITIES_BY_LEVEL[level].includes(capability)

export const hasCompanyCapability = (
  person: Pick<BuyerPerson, 'role' | 'off'> | undefined,
  capability: CompanyCapability,
): boolean => {
  if (!person || person.off) return false
  const level: BuyerRole = isBuyerRole(person.role) ? person.role : 'buyer'
  return CAPABILITIES_BY_LEVEL[level].includes(capability)
}

export const MOST_PEOPLE = 20
export const newPerson = (): BuyerPerson => ({ id: newId(), name: '', yes: 0 })
/** The main one first, then as they were written down. */
export const peopleOf = (buyer: Pick<Buyer, 'people'> | undefined): BuyerPerson[] => [...(buyer?.people ?? [])].sort((a, z) => Number(!!z.main) - Number(!!a.main))
/** Tidied, with one main one at most: the first that says so. */
export function tidied(all: readonly BuyerPerson[]): BuyerPerson[] {
  let main = false
  return all.map(({ id, name, does, phone, email, main: is, yes, role, limit, off }) => {
    const first = !!is && !main; if (first) main = true
    return {
      id, name: name.trim(),
      ...(does?.trim() ? { does: does.trim() } : {}),
      ...(phone?.trim() ? { phone: phone.trim() } : {}),
      ...(email?.trim() ? { email: email.trim() } : {}),
      ...(first ? { main: true as const } : {}),
      yes,
      ...(isBuyerRole(role) ? { role } : {}),
      ...(limit !== undefined && Number.isSafeInteger(limit) && limit >= 0 ? { limit } : {}),
      ...(off ? { off: true as const } : {}),
    }
  })
}
export type NoPerson = 'name' | 'yes' | 'main' | 'many' | 'role' | 'limit' | 'admin'
export function wrongPeople(was: Pick<Buyer, 'people'> | null, now: Pick<Buyer, 'people'>): NoPerson | undefined {
  const all = now.people ?? []; if (JSON.stringify(all) === JSON.stringify(was?.people ?? [])) return
  if (all.length > MOST_PEOPLE) return 'many'
  if (all.some((one) => !one.name.trim())) return 'name'
  if (all.some((one) => !Number.isSafeInteger(one.yes) || one.yes <= 0)) return 'yes'
  if (all.filter((one) => one.main).length > 1 || new Set(all.map((one) => one.id)).size < all.length) return 'main'
  if (all.some((one) => one.role !== undefined && !isBuyerRole(one.role))) return 'role'
  if (all.some((one) => one.limit !== undefined && (!Number.isSafeInteger(one.limit) || one.limit < 0))) return 'limit'
  const hadManager = (was?.people ?? []).some((one) => hasCompanyCapability(one, 'company:manage'))
  const hasRoles = all.some((one) => one.role !== undefined)
  if (hadManager && hasRoles && !all.some((one) => hasCompanyCapability(one, 'company:manage'))) return 'admin'
}
/** Who was there and is not any more. */
export const goneFrom = (was: Pick<Buyer, 'people'> | null, now: Pick<Buyer, 'people'> | null): BuyerPerson[] => (was?.people ?? []).filter((one) => !now?.people?.some((each) => each.id === one.id))
