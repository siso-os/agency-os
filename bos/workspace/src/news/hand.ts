// origin: siso build. What an agent may do with our letters: see which there are and how they did, and write one or new words for one that has not gone. Who reads us it never
// sees, and that a letter goes is said by a person.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { write } from '../docs/door.ts'
import { Wrong } from '../hands/names.ts'
import { offWords } from '../own/block.ts'
import { addLetter, newLetter } from './acts.ts'
import type { Newsletter } from './kinds.ts'
import { docFor, NEWS, pressedBy, standOf, wrongLetter } from './letters.ts'

export function newsHand(box: Box, given: { title?: unknown; about?: unknown; lang?: unknown; open?: unknown }): string {
  const house = box.one('house', 'house')!, lang: Lang = given.lang === 'vi' || given.lang === 'en' ? given.lang : house.lang, text = (value: unknown) => (typeof value === 'string' ? value.trim() : ''), title = text(given.title).slice(0, 140), about = text(given.about), off = offWords(house, 'news', 'Newsletters')
  const stands = (one: Newsletter) => { const how = standOf(one); return how === 'draft' ? (wrongLetter(box, one) === 'gap' ? 'draft, gaps in brackets to fill' : wrongLetter(box, one) ? 'draft, not written yet' : 'draft, ready for a person to send') : how === 'planned' ? 'goes by itself' : `${how === 'going' ? 'going out' : 'out'}, ${one.out!.sent} sent, ${pressedBy(one)} pressed something in it` }
  const line = (one: Newsletter) => `- ${docFor(box, one, lang)?.doc.title ?? one.slug} (page/${docFor(box, one, lang)?.doc.id ?? 'none'}): ${stands(one)}`
  if (!title) return [`# Letters at ${NEWS}/`, off, ...[...box.all('newsletter')].sort((a, z) => z.at - a.at).slice(0, 30).map(line), '\nWrite one with title and about (its words; a line that is only a link becomes a button). A person sends it. Who reads us is not for agents.'].filter(Boolean).join('\n')
  if (given.open !== undefined) throw new Wrong('That a letter goes out is said by a person.')
  if (!about) throw new Wrong('A letter needs its words in about.')
  const had = box.all('newsletter').find((one) => docFor(box, one, lang)?.doc.title.trim().toLowerCase() === title.toLowerCase())
  if (had?.go || had?.out) throw new Wrong('That letter has gone out, or goes by itself. Write a new one.')
  if (had) { const id = addLetter(box, had, lang); box.patch('doc', id, { body: write(about) }); return `Changed. ${line(box.one('newsletter', had.id)!)}` }
  return `Written. ${line(newLetter(box, title, lang, about))}\nA person sends it.${off ? ` ${off}` : ''}`
}
