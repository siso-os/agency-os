// origin: siso build. The quests as an agent reads and makes them: in the same one sentence a person types. What it makes waits for a yes.
import type { Box } from '../base/box.ts'
import type { Quest } from '../base/model.ts'
import { teamsOf } from '../base/teams.ts'
import { makeQuest } from './acts.ts'
import { doneBy, isDone, isLive, roundOf, thoseFor, todayFor } from './quests.ts'
import { read } from './sentence.ts'

const OF = /^\s*(?:quest|nhiệm vụ)\s*:\s*/i
export const isQuest = (said: unknown): said is string => typeof said === 'string' && OF.test(said)
/** `automate` with a name that begins "Quest:". What had to be guessed is said back, so that the agent says it on. */
export function questFrom(box: Box, said: string): string {
  const words = said.replace(OF, ''), is = read(words, { teams: teamsOf(box).map((one) => one.name), depts: box.all('department'), people: box.all('person') }, box.one('house', 'house')?.lang ?? 'en')
  if (!is) return 'Say who, what, how many and how often: “Quest: everybody on nights: answer within 5 minutes, ten times, this week”.'
  const one = makeQuest(box, is), guess = is.guessed.map((each) => ({ per: 'each week, as nothing was said of how often', need: 'once, as no number was said', counts: 'by a picture or a link that somebody looks at, as the app cannot count this' })[each])
  return `Made quest/${one.id} ${sayQuest(box, one)}${guess.length ? `. Taken: ${guess.join('; ')}` : ''}`
}
const sayQuest = (box: Box, one: Quest) => { const { team, dept, part, who } = one.for, whom = [who?.map((id) => box.one('person', id)?.name).filter(Boolean).join(', '), box.one('department', dept)?.name ?? team, part ? `who works ${part}s` : ''].filter(Boolean).join(', '); return `“${one.name}”, for ${whom || 'everybody'}, ${one.need} each ${one.per === 'once' ? 'person, once' : one.per}, ${one.counts.by === 'app' ? 'counts itself' : 'is shown and looked at'}` }
/** What stands on the first page an agent reads. */
export function questsTold(box: Box): string {
  const day = todayFor(box), all = box.all('quest').filter((one) => isLive(one, day)); if (!all.length) return ''
  return `\n## Quests\n${all.slice(0, 12).map((one) => { const those = thoseFor(box, one, day); return `${sayQuest(box, one)}: ${those.filter((each) => isDone(doneBy(box, one.id, each.id, roundOf(one.per, day)))).length} of ${those.length} did it (quest/${one.id})` }).join('\n')}\nA new one: automate with only a name, “Quest: ” and one sentence of who, what, how many and how often.`
}
