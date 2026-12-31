// origin: siso build. What agents have in hand for one person, apart from what that person has to do themselves.
import type { Box } from '../base/box.ts'
import { to } from '../base/words.ts'
import type { Job } from '../base/model.ts'
import type { Busy } from '../needs.ts'

const inHand = (one: Job) => one.state === 'running' || one.state === 'waiting'
/** What they gave an agent, and what an agent of theirs is on, the oldest first. */
export const busyFor = (box: Box): Busy[] => box.all('job').filter((one) => inHand(one) && (one.by === box.me || box.one('person', one.agent)?.boss === box.me)).sort((a, z) => a.at - z.at).map((one) => ({ id: one.id, agent: one.agent, title: one.title, at: one.at, href: to('agents', one.id) }))
/** The rows an agent is on at this moment. */
export const rowsInHand = (box: Box): Set<string> => new Set(box.all('job').filter((one) => inHand(one) && one.on?.of === 'row').map((one) => one.on!.id))
