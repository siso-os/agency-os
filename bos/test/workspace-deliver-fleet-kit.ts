// A small made-up shop with its own vehicles, for the tests of the fleet's pages: several people at the same data, and a source that asks the server's own
// rules about every edit, one after the other, and takes a step whole or not at all.
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Held, Kind, Person } from '../workspace/src/base/model.ts'
import type { Source } from '../workspace/src/base/model-source.ts'
import type { FleetCost, FleetTrip, Vehicle } from '../workspace/src/deliver/kinds.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { mayWrite, type Here } from '../workspace/src/server/sight.ts'

export const today = dayKey(Date.now())
export const inDays = (n: number) => dayKey(Date.now() + n * 86_400_000)
export const person = (id: string, name: string, part: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part })
export const PEOPLE = [person('ann', 'Ann Reed', { access: 'owner' }), person('olga', 'Olga Marsh', { access: 'owner' }), person('bob', 'Bob Hale'), person('dan', 'Dan Lowe')]
const paper = (id: string, kind: 'registration' | 'inspection' | 'insurance', days = 200) => ({ id, kind, expires: inDays(days), by: 'ann', at: 1 })
export const van = (part: Partial<Vehicle> = {}): Vehicle => ({
  id: 'van', plate: '29H-123.45', name: 'White van', kind: 'van', driver: 'bob', startKm: 45_000, state: 'active', by: 'ann', at: 1,
  papers: [paper('p1', 'registration'), paper('p2', 'inspection'), paper('p3', 'insurance'), { id: 'p4', kind: 'licence', driver: 'bob', expires: inDays(500), by: 'ann', at: 1 }], ...part,
})
export const trip = (part: Partial<FleetTrip> = {}): FleetTrip => ({ id: 'trip', number: 'TR-0001', vehicle: 'van', driver: 'bob', on: today, state: 'planned', stops: [], note: 'Collect tiles', by: 'bob', at: 1, ...part })
export const cost = (part: Partial<FleetCost> = {}): FleetCost => ({ id: 'cost', vehicle: 'van', kind: 'toll', on: today, cents: 4500, currency: 'GBP', state: 'waiting', by: 'bob', at: 1, ...part })

export interface Shop { kept: Record<string, { id: string }[]>; sent: Change[][]; /** The same data, as somebody else has it in front of them. */ as: (me: string) => Box; one: <T>(of: Kind, id: string) => T | undefined; /** What is said instead of an answer, once. */ away?: Error }
export function fleetShop(more: Held = {}, lang: 'en' | 'vi' = 'en'): Shop {
  const base = bare({ name: 'Shop', currency: 'GBP', lang }, { id: 'ann', name: 'Ann Reed' }), files = new Map<string, Blob>()
  const kept = structuredClone({ ...base, person: PEOPLE, vehicle: [van()], fleetTrip: [], fleetCost: [], ...more, house: [{ ...base.house![0]!, places: ['home', 'orders', 'deliver', 'after'], carriers: [{ id: 'own', name: '', by: 'own', days: 1 }], ...(more.house?.[0] ?? {}) }] }) as unknown as Shop['kept']
  const shop: Shop = {
    kept, sent: [], one: <T>(of: Kind, id: string) => kept[of]?.find((one) => one.id === id) as T | undefined,
    as: (me) => new Box({
      read: async () => structuredClone(kept) as Held,
      write: async (changes: Change[]) => {
        await Promise.resolve()
        if (shop.away) { const error = shop.away; shop.away = undefined; throw error }
        const next = { ...kept }
        for (const { of, item, now } of changes) {
          const all = next[of] ?? [], was = all.find((one) => one.id === item) ?? null, world: Here = { all: (kind: Kind) => (next[kind] ?? []) as never, one: (kind: Kind, id: string | null | undefined) => next[kind]?.find((one) => one.id === id) as never }
          const whole = now ? JSON.parse(JSON.stringify(now)) as { id: string } : null, said = mayWrite(world, me, { of, was, now: whole } as never)
          if (said !== true) throw new Error(said)
          next[of] = [...all.filter((one) => one.id !== item), ...(whole ? [whole] : [])]
        }
        Object.assign(kept, next); shop.sent.push(changes)
      },
      keepFile: async (id: string, file: Blob) => { files.set(id, file) }, openFile: async (id: string) => files.get(id) ?? null,
    } as unknown as Source, { ...structuredClone(kept) as Held, house: [{ ...structuredClone(kept.house![0]) as object, me }] } as Held),
  }
  return shop
}
