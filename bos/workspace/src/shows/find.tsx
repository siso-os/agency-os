// origin: siso build. Search and quick start for Shows. Loaded only with the search.
import { Radio } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { clock, fold, to, when } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const shows = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('show').filter((one) => has(`${one.title} ${one.places.map((p) => p.name).join(' ')}`, words)).map((one) => ({ id: one.id, title: one.title, line: `${when(one.start)} ${clock(one.start)}`, icon: <Radio />, href: to('shows', one.id), worth: 6 })),
  starts: [{ id: 'show', label: t('New show', 'Buổi diễn mới'), icon: <Radio />, run: () => to('shows', 'new') }],
})
