// origin: siso build. Three pages to start from on an empty one. Meeting notes begin with the meeting of now or next, and who comes.
import type { Box } from '../base/box.ts'
import { DAY } from '../base/clock.ts'
import type { Lang } from '../base/model.ts'
import { to } from '../base/kind.ts'
import { sayWhen, timesIn } from '../calendar/api.ts'
import { pageOn } from '../roles/api.ts'
import { TEMPLATES } from './templates.ts'
import { write, type Bit, type Block } from './write.ts'

export const starters = ['meeting', 'one-to-one', 'decision'].map(id => TEMPLATES.find(item => item.id === id)!)

export function meeting(box: Box, now: number) {
  if (!pageOn(box, 'calendar')) return
  return timesIn(box, now, now + 366 * DAY).find(day =>
    !day.cancelled && !day.private && !day.all && !day.row && day.kind !== 'task' && day.end > now &&
    day.says?.[box.me] !== 'no' && (day.people.includes(box.me) || day.by === box.me))
}

/** What the page is called then: the meeting's own name, else the kind of page. */
export const readyName = (box: Box, id: string, lang: Lang, now = Date.now()) => (id === 'meeting' ? meeting(box, now)?.title : undefined) ?? starters.find(item => item.id === id)?.[lang][0] ?? ''
const text = (value: string): Bit => ({ type: 'text', text: value, styles: {} })
export function readyPage(box: Box, id: string, lang: Lang, now = Date.now()): Block[] {
  const template = starters.find(item => item.id === id)
  if (!template) return []
  const blocks = write(template[lang][2])
  if (id !== 'meeting') return blocks
  const event = meeting(box, now)
  if (!event) return blocks
  const content: Bit[] = [
    { type: 'link', href: to('calendar', event.id), content: [{ type: 'text', text: event.title, styles: { bold: true } }] },
    text(' · ' + sayWhen(event)),
  ]
  for (const id of new Set(event.people)) {
    const who = box.one('person', id)
    if (who && !who.left && event.says?.[id] !== 'no') content.push(text(' '), { type: 'mention', props: { of: 'person', id } })
  }
  blocks[0]!.content = content
  return blocks
}
