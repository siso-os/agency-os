// origin: siso build. What an agent may do in hiring: see which jobs there are and write a new one, or new words for one that is shut. Who applied it never sees, and that a
// job stands on the web is said by a person.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Lang } from '../base/model.ts'
import { write } from '../docs/door.ts'
import { Wrong } from '../hands/names.ts'
import { offWords } from '../own/block.ts'
import { addAd, newOpening } from './acts.ts'
import type { Opening } from './kinds.ts'
import { adOf, JOBS, wrongOpening } from './jobs.ts'

export function jobsHand(box: Box, given: { title?: unknown; about?: unknown; place?: unknown; lang?: unknown; open?: unknown }): string {
  const house = box.one('house', 'house')!, lang: Lang = given.lang === 'vi' || given.lang === 'en' ? given.lang : house.lang, text = (value: unknown) => (typeof value === 'string' ? value.trim() : ''), title = text(given.title).slice(0, 120), about = text(given.about), off = offWords(house, 'hiring', 'Hiring')
  const stands = (one: Opening) => (one.shut ? 'closed' : one.on ? 'on the web' : wrongOpening(box, { ...one, on: true }) === 'gap' ? 'shut, gaps in brackets to fill' : 'shut, waits for a person to put it on the web'), line = (one: Opening) => `- ${one.title} (page/${adOf(box, one, lang)?.doc.id ?? 'none'})${one.where ? `, ${one.where}` : ''}: ${stands(one)}`
  if (!title) return [`# Jobs at ${JOBS}/`, off, ...box.all('opening').map(line), '\nWrite one with title, about (what the job is) and place. Who applied is not for agents.'].filter(Boolean).join('\n')
  if (given.open !== undefined) throw new Wrong('Whether a job stands on the web is said by a person.')
  const had = box.all('opening').find((one) => !one.shut && fold(one.title) === fold(title))
  if (had?.on && about) throw new Wrong('That job is on the web. A person changes its words, or takes it off first; say what should change in a comment on its page.')
  const one = had ?? newOpening(box, title, lang, about)
  if (had && about) box.patch('doc', box.one('doc', had.docs[lang]) ? had.docs[lang]! : addAd(box, had, lang), { body: write(about), at: Date.now() })
  if (text(given.place)) box.patch('opening', one.id, { where: text(given.place).slice(0, 80), at: Date.now() })
  return [`${had ? 'Changed' : 'Wrote'} ${line(box.one('opening', one.id)!).slice(2)}.`, off].filter(Boolean).join('\n')
}
