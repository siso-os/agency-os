// origin: siso build. All that the page of one person knows before it draws: who looks, how near they stand, what the person keeps and does,
// and whom they work with. The page asks here once and only draws.
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, usePeople } from '../../base/box.ts'
import { hourIn, zoneOf } from '../../base/clock.ts'
import { isAgencyOnlyAgent, isShopWorkspace } from '../../agents/api.ts'
import { awayNow, isOwner, lineOf, under, works } from '../../base/line.ts'
import type { Person } from '../../base/model.ts'
import { live } from '../../docs/pages.ts'
import { isDone, list } from '../../fields/values.ts'
import { useHas } from '../../modules.tsx'
import { plays, standingOf } from '../../wins/work.ts'
import { seesHow } from './over.ts'
import { aheadOf, weekOf } from './week.ts'

/** Kinds that are only counted here: the page draws again when one of them does. */
const COUNTED = ['duty', 'leave', 'round', 'turn', 'thanks', 'questdone'] as const
export function useThisPerson(person: Person) {
  const box = useBox(), has = useHas(), now = useNow(30_000), people = usePeople(), all = useAll('person'), rows = useAll('row'), tables = useAll('table'), papers = useAll('doc'), stays = useAll('stay')
  for (const one of COUNTED) useAll(one)
  const mine = person.id === box.me, boss = isOwner(people.get(box.me)), here = !person.left && !person.agent, away = person.left ? undefined : awayNow(box, person), over = seesHow(box, person)
  const zone = zoneOf(box) || 'UTC', theirs = person.zone || zone, ahead = aheadOf(theirs, zone, now), hour = hourIn(now, theirs), night = hour < 7 || hour >= 22
  const shop = isShopWorkspace(box), keep = (one: Person) => !(shop && isAgencyOnlyAgent(one))
  const staff = under(box, person.id).filter(keep), above = people.get(lineOf(all).boss.get(person.id) ?? '')
  const beside = all.filter((one) => works(one) && keep(one) && one.id !== person.id && one.id !== above?.id && !staff.includes(one) && !!person.team && one.team === person.team), near = [...(above && keep(above) ? [above] : []), ...staff, ...beside]
  const docs = live(papers).filter((one) => (one.keeper ?? one.by) === person.id && !one.parent && !one.only).sort((a, z) => z.at - a.at), stay = stays.find((one) => one.id === person.id)
  const holds = tables.map((table) => { const who = table.fields.filter((one) => one.type === 'person'); return { table, rows: rows.filter((row) => row.table === table.id && !row.bin && !isDone(table, row) && who.some((field) => list(row.values[field.id]).includes(person.id))) } }).filter((one) => one.rows.length)
  const standing = here && has('wins') && plays(person) ? standingOf(box, person.id, now) : undefined, week = here ? weekOf(box, person, now) : undefined
  return { now, mine, boss, here, away, over, zone, theirs, ahead, night, staff, above, beside, near, docs, stay, holds, standing, week }
}
