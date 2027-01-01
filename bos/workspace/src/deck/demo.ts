// origin: own build. The crew a made-up business already has. Each Monday since has both its completed action and its message in the room; the others are the rules this business had anyway, hired on a Friday before the first thing they did.
import type { Box } from '../base/box.ts'
import { worldOf } from '../base/browser.ts'
import { DAY, HOUR, dayAfter, dayIn, fromWall, wallOf } from '../base/clock.ts'
import type { Held, Rule } from '../base/model.ts'
import { readyRules } from '../rules/ready.ts'
import { opening } from './deal.ts'
import { helper } from './helpers.ts'
import type { DeckRecord } from './kinds.ts'

/** Which helper, the rule it is here, and how many weeks ago it was hired. */
const HERE = [['late-bill', 'r-bill', 11], ['quote-followup', 'r-quote', 5], ['late', 'r-late', 2], ['bad-asked', 'r-asked', 1]] as const

export function withCrew<T extends Held>(held: T, now: number, { weeks = 3, room: quiet }: { /** How long the drum has been beating, */ weeks?: number; /** and in which room, where it is not the first. */ room?: string } = {}): T {
  const house = held.house![0]!, { zone, lang, me: by } = house
  const week = opening(house, now - weeks * 7 * DAY)
  const starter = readyRules(worldOf(held) as Box, lang, week.id).find(one => one.id === 'monday')
  const say = starter?.rule.then[0]
  if (!starter || say?.do !== 'say') return held
  const title = helper('monday', lang)!.name
  const beat = quiet ? { ...say, room: quiet } : say
  const rule: Rule = { ...starter.rule, then: [beat], id: 'deck-' + week.id, name: title, on: true, tests: [], at: week.at, since: week.at, by }
  const ran = [...held.ran ?? []], message = [...held.message ?? []]
  for (let day = week.id; day <= dayIn(now, zone); day = dayAfter(day)) {
    if (new Date(wallOf(day)).getUTCDay() !== 1) continue
    const at = fromWall(wallOf(day) + 9 * HOUR, zone), id = rule.id + '.' + day
    if (at < week.at || at > now) continue
    const { room, words } = beat
    message.push({ id: id + '.message', room, words, at, by, via: rule.id, marks: {} })
    ran.push({ id, rule: rule.id, at, state: 'done', did: [{ id: say.id, do: 'say', words, made: { of: 'room', id: room } }] })
  }
  const deck: DeckRecord[] = [{ id: week.id, title, by, at: week.at, rule: rule.id, helper: starter.id }], rules = [...held.rule ?? [], rule]
  for (const [id, of, ago] of HERE) {
    const n = rules.findIndex((one) => one.id === of), { id: day, at } = opening(house, now - ago * 7 * DAY)
    if (n < 0) continue
    rules[n] = { ...rules[n]!, at, since: at }
    deck.push({ id: day, title: helper(id, lang)!.name, by, at, rule: of, helper: id })
  }
  // What a rule did before the day it was hired here is left out: it was not there yet.
  const hired = new Map(deck.map((one) => [one.rule, one.at]))
  return { ...held, rule: rules, ran: ran.filter((one) => one.at >= (hired.get(one.rule) ?? 0)), message, deck }
}
