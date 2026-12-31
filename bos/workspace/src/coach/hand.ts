// origin: siso build. How an agent looks at somebody's work, with the tools it has: `open score/<key>` gives the piece with every place numbered and the lines
// to answer, `tick` answers one. What it finds decides nothing: it stands beside the line for the person who looks, and where it is not sure it says so.
import type { Box } from '../base/box.ts'
import { Wrong } from '../hands/names.ts'
import { hand } from '../rota/word.ts'
import { finishLook, giveFocus, setLine, startLook } from './acts.ts'
import { ideaFor } from './focus.ts'
import { mayLook } from './may.ts'
import { picksFor } from './pick.ts'
import { idOf, linesAt, openLines, readKey, resultIn, turnsIn, type On } from './score.ts'

/** The places in it that can be pointed at, in order. */
function placesIn(box: Box, on: On): { at: string; words: string }[] {
  if (on.of === 'thread') return turnsIn(box, on.id).map((one) => ({ at: one.id, words: `${one.way === 'in' ? box.one('thread', on.id)?.who.name ?? 'Customer' : box.one('person', one.by)?.name ?? 'Us'}: ${one.words}` }))
  const practice = on.of === 'practice' ? box.one('practice', on.id) : undefined
  return practice?.said?.map((one) => ({ at: one.id, words: `${one.by === 'me' ? box.one('person', practice.who)?.name : practice.name}: ${one.words}` })) ?? practice?.marks?.map((one) => ({ at: String(one.at), words: one.words })) ?? []
}
const find = (box: Box, id: string) => {
  const key = readKey(id) && box.one('person', readKey(id)!.who) ? id : id.slice(0, id.lastIndexOf('.')), at = readKey(key)
  if (!at || !mayLook(box, box.me, at.who) || (at.of !== 'seen' && !box.one(at.of, at.id))) throw new Wrong(`There is nothing to look at under score/${id}. Open score/next for a list.`)
  return { key, on: { of: at.of, id: at.id } as On, who: at.who }
}
export function openScore(box: Box, id: string): string {
  if (id === 'next') { const all = picksFor(box, box.me, Date.now()).filter((one) => !box.one('score', idOf(one.key, box.me))?.done); return all.length ? `To look at:\n${all.map((one) => `score/${one.key}: ${box.one('person', one.who)?.name}`).join('\n')}` : 'Nothing to look at now.' }
  const { key, on, who } = find(box, id), score = startLook(box, on, who); if (!score) throw new Wrong('Nobody has written down what good looks like yet.')
  const lines = linesAt(box.one('rubric', score.rubric), score.version), places = placesIn(box, on), call = on.of === 'call' ? box.one('call', on.id)?.words : undefined
  return [`# ${box.one('person', who)?.name}`, ...(call ? [call] : []), ...places.map((one, n) => `[${n + 1}] ${one.words}`), '', ...lines.map((line, n) => { const mark = score.lines[line.id]; return `${n + 1}. ${line.words}${line.fails ? ' (missed, the whole fails)' : ''}: ${mark ? `${mark.ok === undefined ? 'did not come up' : mark.ok ? 'right' : 'missed'}${mark.unsure ? ', not sure' : ''}${mark.why ? `. ${mark.why}` : ''}` : 'open'}` }), ...(score.done ? [] : ['', `Answer each: tick with list score/${key}, step 1, value yes, no, none (it did not come up) or unsure, and for a no a note with the place in it: “Gives no day [4]”.`])].join('\n')
}
export function tickScore(box: Box, id: string, step: unknown, value: unknown, note: string): string {
  const { on, who } = find(box, id), score = startLook(box, on, who); if (!score) throw new Wrong('Nobody has written down what good looks like yet.')
  if (score.done) throw new Wrong('You have looked at that already. It stands.')
  const lines = linesAt(box.one('rubric', score.rubric), score.version), line = lines[Number(step) - 1] ?? lines.find((one) => one.words === step); if (!line) throw new Wrong(`It has ${lines.length} lines. Say which by its number.`)
  const said = value === true || value === undefined ? 'yes' : value === false ? 'no' : String(value).toLowerCase(); if (!['yes', 'no', 'none', 'unsure'].includes(said)) throw new Wrong('Say yes, no, none or unsure.')
  const n = /\[(\d+)\]/.exec(note)?.[1], place = n ? placesIn(box, on)[Number(n) - 1] : undefined, why = note.replace(/\s*\[\d+\]/g, '').trim(); if (n && !place) throw new Wrong(`There is no place [${n}] in it.`)
  if (said === 'no' && !why) throw new Wrong('Say why it was missed, in a sentence somebody would be glad to read.')
  // Not sure is an answer too: a person looks at that line first.
  setLine(box, score, line.id, { ...(said === 'none' || said === 'unsure' ? {} : { ok: said === 'yes' }), ...(why ? { why } : {}), ...(place ? { at: place.at } : {}), ...(said === 'unsure' ? { unsure: true } : {}) })
  const now = box.one('score', score.id)!, left = openLines(lines, now.lines).length
  if (left) return `${line.words}: written down. ${left} left.`
  if (!finishLook(box, now)) return `${line.words}: written down. Not one line came up, so it cannot be finished.`
  const { right, of } = resultIn(box, box.one('score', score.id)!); return `Done: ${right} of ${of} right. A person decides what counts.`
}
/** One thing for somebody to work on, taken from what they missed. It is said to them once a person has said yes. */
export function tickFocus(box: Box, who: string): string {
  if (!mayLook(box, box.me, who)) throw new Wrong(`${box.one('person', hand(box, box.me))?.name ?? 'Nobody'} is not above them.`)
  const idea = ideaFor(box, who, Date.now()); if (!idea) throw new Wrong('They work on something already, or missed nothing.')
  return `${box.one('person', who)?.name}: ${giveFocus(box, idea).words}`
}
