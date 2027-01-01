// origin: siso build. What stands at the counter where questions are answered: the shopkeeper in the picture that fits the moment, a few small things of the
// shop on the shelf behind, and whether its doors are open just now.
import { shop } from '../lib/now.ts'
import { openSaid } from '../lib/visit.ts'
import type { Lang } from '../../base/model.ts'
import type { Keeper } from '../settings.ts'
import type { Reply } from './answer.ts'

/** Hello, thinking it over, here it is, or writing it down. */
export type Pose = keyof Keeper
/** Who stands there: nobody asked yet, it is known, it is not or only in part, or it goes to a person. */
export const poseOf = (reply: Reply, sent: 'yes' | 'reach' | null): Pose => (sent ? 'note' : !reply.q || reply.hello ? 'hello' : reply.knows && !reply.which ? 'here' : 'think')
/** A house that gave one picture has that one for all four. */
export const keeperIn = (pose: Pose): string | undefined => { const { keeper } = shop().set; return keeper?.[pose] ?? keeper?.hello }

/** In centimetres: what is wider or higher stands on the floor. */
const WIDE = 34, HIGH = 46, MANY = 6
export interface Shelved { id: string; src: string; wide: number; shape: number }
/** One thing of each place in the rooms of the shop, as big as they are for each other. The highest stand outermost: between them is room for a head. */
export function shelved(): { left: Shelved[]; right: Shelved[] } {
  const { goods, set } = shop(), seen = new Set<string>()
  const all = (set.scenes ?? []).filter((one) => !one.off).flatMap((one) => one.spots).flatMap((spot) => {
    const one = spot.things.find((each) => { const of = goods.of.get(each.row); return of && of.state !== 'out' && each.alone && !each.hung && each.wide && each.shape && each.wide <= WIDE && each.wide / each.shape <= HIGH && !seen.has(of.id) }); if (!one) return []
    seen.add(goods.of.get(one.row)!.id); return [{ id: one.row, src: one.alone!, wide: one.wide!, shape: one.shape! }]
  }).slice(0, MANY).toSorted((a, z) => z.wide / z.shape - a.wide / a.shape)
  return { left: all.filter((_, i) => i % 2 === 0), right: all.filter((_, i) => i % 2 === 1).toReversed() }
}
/** Of several shops the one that is open; when all are shut, the first of them. */
export function doorsNow(lang: Lang): { open: boolean; said: string } | undefined {
  const all = (shop().set.places ?? []).filter((one) => !one.store).flatMap((one) => openSaid(lang, one.hours) ?? []); return all.find((one) => one.open) ?? all[0]
}
