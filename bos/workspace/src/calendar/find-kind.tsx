// origin: siso build. Calendar search results and quick-starts for `finds-kinds.tsx`.
import { CalendarDays, CalendarPlus } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { detailsFor } from './access.ts'
import { clock, daysTo, fold, to, when } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const calendarFinds = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('day')
    .filter((one) => !one.cancelled && detailsFor(one,box.one('person',box.me)!) && has(`${one.title} ${one.about ?? ''} ${one.place ?? ''}`, words))
    .map((one) => ({ id: one.id, title: one.title, line: `${when(one.start)}${daysTo(one.start) ? ` ${clock(one.start)}` : ''}${one.place ? ` · ${one.place}` : ''}`, icon: <CalendarDays />, href: to('calendar', one.id), worth: 5 })),
  starts: [{ id: 'event', label: t('New event', 'Sự kiện mới'), icon: <CalendarPlus />, run: () => to('calendar', 'new') }],
})
