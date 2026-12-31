// origin: siso build. Search and quick start for Coach. Loaded only with the search.
import { Dumbbell } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const coach = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('rubric').filter((one) => !one.off && has(`${one.name} ${one.lines.map((line) => line.words).join(' ')}`, words)).map((one) => ({ id: one.id, title: one.name, line: t('What good looks like', 'Thế nào là tốt'), icon: <Dumbbell />, href: to('coach', 'good', one.id), worth: 4 })),
  starts: [{ id: 'practice', label: t('Practise something', 'Luyện tập'), icon: <Dumbbell />, run: () => to('coach', 'practice') }],
})
