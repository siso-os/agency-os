// origin: siso build. The help centre for agents: what it says to somebody's last words, what stands in it, and one more answer, which a person opens.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { World } from '../base/line.ts'
import type { Lang, Turn } from '../base/model.ts'
import { write } from '../docs/door.ts'
import { isOn, offWords } from '../own/block.ts'
import { Wrong } from '../hands/names.ts'
import { addLang, addPage, addShelf } from './begin.ts'
import type { HelpPage } from './kinds.ts'
import { asAnswer, asked, docFor, fitsThem, HELP, howOf, LANGS, lastAsked, shelfName, shelvesOf, wrongPage } from './pages.ts'

export function helpFor(here: World, turns: readonly Turn[]): string[] {
  const house = here.one('house', 'house'), words = house && isOn(house, 'help') ? lastAsked(turns) : '', { hits } = fitsThem(here, words)
  return hits.length ? ['', 'What our help centre says, which may be the answer:', ...hits.map((one) => `${one.doc.title} (page/${one.doc.id})\n${asAnswer(one, undefined)}`)] : []
}

const stands = (here: World, one: HelpPage) => { const why = wrongPage(here, { ...one, on: true }); return one.on && !why ? 'open' : why === 'gap' ? 'shut, gaps in brackets to fill' : why ? 'shut, nothing in it that everybody may read' : 'shut, ready to be opened by a person' }
/** The help centre for an agent: what stands in it and what was looked for in vain; or one more answer, or new words for one. Whoever opens it is a person. */
export function helpCentre(box: Box, given: { title?: unknown; about?: unknown; section?: unknown; lang?: unknown; open?: unknown }): string {
  const house = box.one('house', 'house')!, lang: Lang = given.lang === 'vi' || given.lang === 'en' ? given.lang : house.lang, title = typeof given.title === 'string' ? given.title.trim().slice(0, 140) : '', about = typeof given.about === 'string' ? given.about.trim() : '', shelves = shelvesOf(box), all = box.all('helppage'), off = offWords(house, 'help', 'Help centre')
  const line = (one: HelpPage) => { const found = docFor(box, one, lang), { helped, reads } = howOf([one], Date.now()), shelf = shelves.find((each) => each.id === one.shelf); return `- ${found?.doc.title || one.slug} (page/${found?.doc.id ?? 'none'})${shelf ? `, on ${shelfName(shelf, lang)}` : ''}: ${stands(box, one)}${reads ? `, ${reads} reads in 30 days` : ''}${helped === undefined ? '' : `, helped ${Math.round(helped * 100)}%`}` }
  if (!title) { const vain = asked(box).slice(0, 20); return [`# Help centre at ${HELP}/`, off, ...all.map(line), vain.length ? '\n## Looked for in vain' : '', ...vain.map((one) => `- ${one.words}, ${one.n} times`), '\nWrite or change one with title (the question), about (the answer) and section (its shelf).'].filter(Boolean).join('\n') }
  const wanted = fold(title), had = all.find((one) => LANGS.some((of) => fold(box.one('doc', one.docs[of])?.title ?? '') === wanted)), named = typeof given.section === 'string' ? fold(given.section.trim()) : '', shelf = named ? shelves.find((one) => LANGS.some((of) => fold(shelfName(one, of)) === named)) ?? addShelf(box, String(given.section).slice(0, 60)) : undefined
  if (had?.on && about) throw new Wrong('That answer is open to everybody. A person changes its words, or shuts it first; say what should change in a comment on its page.')
  let one = had ?? addPage(box, { title, body: about, shelf: shelf?.id, lang })
  if (had) {
    const id = had.docs[lang] ?? addLang(box, had, lang, title); if (about) box.patch('doc', id, { body: write(about), at: Date.now() })
    if (shelf && had.shelf !== shelf.id) box.patch('helppage', had.id, { shelf: shelf.id, at: Date.now() })
    one = box.one('helppage', had.id)!
  }
  const why = wrongPage(box, { ...one, on: true }); if (given.open === true && !one.on && !why) { box.patch('helppage', one.id, { on: true, at: Date.now() }); one = box.one('helppage', one.id)! }
  if (given.open === false && one.on) { box.patch('helppage', one.id, { on: false, at: Date.now() }); one = box.one('helppage', one.id)! }
  return [`${had ? 'Changed' : 'Wrote'} ${line(one).slice(2)}.`, off].filter(Boolean).join('\n')
}
