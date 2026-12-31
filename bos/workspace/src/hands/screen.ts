// origin: siso build. An agent makes a screen the way a person does: it says what should be on it (screens/read.ts reads that) and hears
// what was understood, what was not, and where it stands.
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import { KINDS, newId, type Held, type PartOf, type Screen } from '../base/model.ts'
import { clock, dayStart } from '../base/words.ts'
import { DAY, timesIn } from '../calendar/times.ts'
import { owed } from '../inbox/owe.ts'
import { cardSays } from '../numbers/say.ts'
import { byHand, layOut, nameOf } from '../screens/make.ts'
import { readScreen, type Told } from '../screens/read.ts'
import { partsOf, rowsIn, saysPart, saysScreen } from '../screens/say.ts'
import { screensOf } from '../screens/who.ts'
import { Wrong, addressOf, people, personBy, readsAs as fieldText, tables } from './names.ts'

const SHOWN = 6

const langOf = (box: Box) => box.one('house', 'house')?.lang ?? 'en', mine = (box: Box) => screensOf(box.all('screen'), box.one('person', box.me)!)
function screenAt(box: Box, said: string): Screen {
  const at = addressOf(said), all = mine(box), found = all.find((one) => one.id === (at?.[0] === 'screen' ? at[1] : '')) ?? all.find((one) => one.name.toLowerCase() === said.trim().toLowerCase())
  if (!found) throw new Wrong(`There is no screen “${said}”.${all.length ? ` There are ${all.map((one) => `${one.name} (screen/${one.id})`).join(', ')}.` : ''}`)
  return found
}
const forWhom = (box: Box, one: Screen) => (one.who?.length ? one.who.map((id) => box.one('person', id)?.name ?? '').join(', ') : 'everybody')
/** The screen as a sentence that could be said again, changed. */
export function readsAs(box: Box, one: Screen): string {
  return `screen/${one.id} at #/screens/${one.id}, for ${forWhom(box, one)}${one.top ? ', in the bar at the top' : ''}\n${one.name}: ${saysScreen(box, one, langOf(box)).join(', ')}`
}
const here = (box: Box) => { const all = tables(box).map((one) => one.name); return all.length ? `Tables here: ${all.join(', ')}.` : 'There are no tables here yet: set_up makes them.' }
const missed = (told: Told) => told.bits.filter((one) => !one.what && !one.name).map((one) => `“${one.words}”`)
/** `near`: it comes with a whole business, whose tables are meant first, and laid down again it changes the one of its name. */
export function screen(box: Box, given: Record<string, unknown>, near?: Set<string>, /** A thing nobody has told us of becomes a table. For an agent it is a word to put right: it makes tables with set_up. */ makes = false): string {
  const says = String(given.says ?? '').trim(); let old = given.screen ? screenAt(box, String(given.screen)) : undefined
  if (!says && !old) throw new Wrong(`Say what should be on it, such as “Front desk: customers waiting, who is on, a button to clock in”.${mine(box).length ? ` There are ${mine(box).map((one) => `${one.name} (screen/${one.id})`).join(', ')}.` : ''}`)
  const who = Array.isArray(given.who) ? given.who.map((one) => personBy(box, one).id) : undefined, top = typeof given.top === 'boolean' ? given.top || undefined : undefined, more = { ...(who ? { who: who.length ? who : undefined } : {}), ...('top' in given ? { top } : {}) }
  if (!says) { box.patch('screen', old!.id, more); return readsAs(box, box.one('screen', old!.id)!) }
  const heard = readScreen(box, says, undefined, near), told: Told = makes ? heard : { ...heard, bits: heard.bits.map((one) => (one.fresh ? { ...one, what: undefined, fresh: undefined } : one)) }; if (!told.bits.some((one) => one.what)) throw new Wrong(`Nothing of that can be put on a screen: ${missed(told).join(', ')}. It shows rows of any table (“late jobs”, “my tasks as tickets”, “orders as a board”), figures (“how many open jobs”, “money in by month”), who is on, what is on today, customers waiting, a checklist, a page, a chat, a form, and buttons. ${here(box)}`)
  if (near) old ??= mine(box).find((one) => one.name.toLowerCase() === told.name.toLowerCase())
  const id = old?.id ?? newId(), name = told.name || old?.name || nameOf(told), one = layOut(box, id, told, { name, who: told.who ?? old?.who, ...(old && name === old.name ? { icon: old.icon } : {}), ...more }, !!old && byHand(box, id)), not = missed(told), fresh = told.bits.flatMap(({ fresh }) => (fresh ? [`${fresh.name} (table/${fresh.id})`] : []))
  return [`${old ? 'Changed' : 'Made'} ${readsAs(box, one)}`, fresh.length ? `New with it: ${[...new Set(fresh)].join(', ')}.` : '', not.length ? `Not understood, so not on it: ${not.join(', ')}. Say those in other words, with screen set. ${here(box)}` : ''].filter(Boolean).join('\n')
}
/** The screen as it stands this minute, part by part, for whoever cannot look at it. */
export function screenNow(box: Box, one: Screen): string {
  const lang = langOf(box), now = Date.now(), all = people(box), who = (ids: string[]) => ids.map((id) => all.get(id)?.name).filter(Boolean).join(', '), some = (many: string[], what: string) => (many.length ? `${many.length}: ${many.slice(0, SHOWN).join('; ')}${many.length > SHOWN ? ` and ${many.length - SHOWN} more` : ''}` : what)
  const stands = (what: PartOf): string => {
    switch (what.is) {
      case 'rows': { const table = box.one('table', what.table); if (!table) return 'its table is gone'; const [first, ...rest] = table.fields, tell = rest.filter((field) => field.type === 'choice' || field.type === 'date' || field.type === 'person').slice(0, 3)
        return some(rowsIn(box, what, table).map((row) => { const more = tell.map((field) => fieldText(box, table, row, field)).filter(Boolean).join(', '); return `${first ? fieldText(box, table, row, first) : ''}${more ? ` (${more})` : ''}` }), 'nothing on it now') }
      case 'number': return cardSays(box, { ask: what.ask, as: what.as }).split('\n').slice(1).join(' ')
      case 'team': return some(box.all('shift').filter((shift) => shift.end === undefined && !all.get(shift.who)?.left).map((shift) => who([shift.who])), 'nobody is on')
      case 'today': return some(timesIn(box, dayStart(now), dayStart(now) + DAY).sort((a, z) => a.start - z.start).map((time) => `${time.all ? '' : `${clock(time.start)} `}${time.title}`), 'nothing today')
      case 'waits': return some(owed(box, now).map((one) => one.name), 'nobody waits')
      case 'press': return what.does.way === 'row' ? `makes a row in ${box.one('table', what.does.table)?.name ?? 'a table that is gone'}` : what.does.way === 'say' ? `says “${what.does.words}” in ${box.one('room', what.does.room)?.name ?? 'a room that is gone'}` : what.does.way === 'go' ? `opens #/${what.does.to}` : 'starts and stops the hours of whoever presses it'
      default: return ''
    }
  }
  return `${readsAs(box, one)}\nNow on it:\n${partsOf(box.all('part'), one.id).map(({ what }) => { const now = stands(what); return `- ${what.is === 'press' ? `button “${what.words}”` : saysPart(box, what, lang)}${now ? `: ${now}` : ''}` }).join('\n')}`
}
/** For the search: what stands on it, in words. */
export const screenWords = (box: Box, one: Screen) => partsOf(box.all('part'), one.id).map((part) => saysPart(box, part.what, langOf(box))).join(', ')
/** A workspace's first contents with these screens on top: `withScreens(bare(…), ['Front desk: customers waiting, late jobs, who is on'])`. Words that say nothing here stop it. */
export function withScreens(first: Held, says: string[]): Held {
  const box = new Box(memorySource(), first)
  for (const one of says) { const lost = missed(readScreen(box, one)); if (lost.length) throw new Error(`Not understood in the screen “${one}”: ${lost.join(', ')}.`); screen(box, { says: one, top: true }, undefined, true) }
  return Object.fromEntries(KINDS.map((kind) => [kind, box.all(kind)])) as Held
}
