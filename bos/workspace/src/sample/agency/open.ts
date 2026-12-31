// origin: siso build. A first phone visit can draw the day and the open case before all the other parts arrive.
import { withCrew } from '../../deck/public.ts'
import type { Held, House } from '../../base/model.ts'
import { beginning } from './beginning.ts'
import { PARTS } from './parts.ts'
export { pick, type Agency, type Team } from './beginning.ts'

export function agency(house: Partial<House> = {}, media = '', start = beginning(house, media)): Held {
  return withCrew(start.build(PARTS), start.now)
}
