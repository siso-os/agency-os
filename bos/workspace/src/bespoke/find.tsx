// origin: siso build. Search and quick start for Made to order. Loaded only with the search.
import { Scissors } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const bespoke = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('commission').filter((one) => has(`${one.who} ${one.number} ${one.title} ${one.exact ?? ''}`, words)).map((one) => ({ id: one.id, title: `${one.title} · ${one.number}`, line: one.who, icon: <Scissors />, href: to('bespoke', one.id), worth: 5 })),
  starts: [{ id: 'commission', label: t('Write down a wish', 'Ghi yêu cầu mới'), icon: <Scissors />, run: () => to('bespoke', 'new') }],
})
