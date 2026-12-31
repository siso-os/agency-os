// origin: siso build. Numbers search results and quick-starts for `finds-kinds.tsx`.
import { ChartNoAxesCombined, Target } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { titleOf } from './names.ts'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const numbersFinds = (lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => [
    ...box.all('goal').filter((one) => has(one.name, words)).map((one) => ({ id: one.id, title: one.name, line: t('Goal', 'Mục tiêu'), icon: <Target />, href: to('numbers', 'goal', one.id), worth: 7 })),
    ...box.all('panel').filter((one) => has(one.name, words)).map((one) => ({ id: one.id, title: one.name, icon: <ChartNoAxesCombined />, href: to('numbers', 'board', one.id), worth: 6 })),
    ...box.all('card').filter((one) => !one.goal).flatMap((one) => {
      const title = titleOf(box, one, lang, one.as)
      return has(title, words) ? [{ id: one.id, title, line: box.one('panel', one.panel)?.name, icon: <ChartNoAxesCombined />, href: to('numbers', 'card', one.id), worth: 6 }] : []
    }),
  ],
  starts: [{ id: 'goal', label: t('New goal', 'Mục tiêu mới'), icon: <Target />, run: () => to('numbers', 'goal', 'new') }],
})
