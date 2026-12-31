// origin: siso build. The made-up shop's four teams as departments, from the ready set the app itself proposes to a shop: who leads each, who is in it.
import type { Department, Held, Lang } from '../../base/model.ts'
import { presetDrafts } from '../../departments/engine.ts'
import { midnight } from './year.ts'

const LEADS: [draft: string, head: string][] = [['shop-floor', 'idris'], ['warehouse', 'mai'], ['marketing', 'suki'], ['office', 'owen']]

export function departmentsShop(held: Held, now: number, lang: Lang): Required<Pick<Held, 'department'>> {
  const drafts = new Map(presetDrafts('shop', lang).map((one) => [one.id, one])), people = (held.person ?? []).filter((one) => !one.left && !one.agent && one.access !== 'owner')
  return { department: LEADS.map(([id, head], order): Department => {
    const team = people.find((one) => one.id === head)!.team!
    return { ...drafts.get(id)!, name: team, teams: [team], head, people: people.filter((one) => one.team === team).map((one) => one.id), order, by: 'nora', at: midnight(now, -60) + 9 * 3_600_000 }
  }) }
}
