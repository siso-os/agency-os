// origin: siso build. Only the initial seed uses these defaults. Never re-enrol a stored workspace.
import type { Held } from '../base/model.ts'
import { AGENCY_CORE } from '../own/block.ts'
import { isShopHouse, mondayAgent } from './monday.ts'

export function enroll(held: Held): Held {
  const house = held.house![0]!, people = held.person!, agent = mondayAgent(house.me)
  if (!house.places.length && !house.front) {
    house.places = [...AGENCY_CORE]
    house.front = [...AGENCY_CORE]
  }
  if (!isShopHouse(house) && !people.some(one => one.id === agent.id)) people.push(agent)
  return held
}
