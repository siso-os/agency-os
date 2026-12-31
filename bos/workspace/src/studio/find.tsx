// origin: siso build. Search and quick start for Studio. Loaded only with the search.
import { Clapperboard } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const studio = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('clip').filter((one) => !one.bin && has(`${one.title} ${one.brief ?? ''} ${one.for?.label ?? ''}`, words)).map((one) => ({ id: one.id, title: one.title, line: one.for?.label, icon: <Clapperboard />, href: to('studio', one.id), worth: 6 })),
  starts: [{ id: 'clip', label: t('New piece', 'Bài dựng mới'), icon: <Clapperboard />, run: () => to('studio', 'new') }],
})
