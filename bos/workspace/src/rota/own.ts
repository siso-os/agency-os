// origin: siso build. Which shifts are somebody's own, for the calendar and My day.
import type { Box } from '../base/box.ts'
import { to } from '../base/words.ts'
import { pageOn } from '../roles/pages.ts'
import { keyOf, wall, zoneOf } from '../calendar/times.ts'

/** Their own shifts, as they were told them. */
export const shiftsOf = (box: Box, who: string): { id: string; start: number; end: number; name: string; tone: 'neutral' | 'info' | 'ok' | 'warn' | 'crit' | 'action' }[] => box.all('duty').flatMap(({ id, told }) => { const post = told && box.one('post', told.post); return told?.who === who ? [{ id, start: told.start, end: told.end, name: post?.name ?? '', tone: post?.tone ?? 'neutral' }] : [] })
/** The same as a line over a day of the calendar: nothing is copied, a press opens the shift. */
export function shiftItems(box: Box, who: string, from: number, until: number) {
  const zone = zoneOf(box), mine = box.one('house', 'house')?.lang === 'vi' ? 'Ca của tôi' : 'My shift', time = (at: number) => new Date(wall(at, zone)).toISOString().slice(11, 16), link = pageOn(box, 'rota')
  return shiftsOf(box, who).flatMap(({ id, start, end, name, tone }) => { const day = new Date(`${keyOf(wall(start, zone))}T00:00`).getTime(); return day < from || day >= until ? [] : [{ id, name, hours: `${time(start)} – ${time(end)}`, title: `${time(start)} – ${time(end)} ${name || mine}`, start: day, all: true, point: true, fixed: true, tone, ...(link ? { href: to('rota', 'at', id) } : {}) }] })
}
