// origin: siso build. Search and quick start for Safety. Loaded only with the search.
import { LifeBuoy } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to, when } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const care = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('incident').filter((one) => has(`${box.one('person', one.who)?.name ?? ''} ${one.steps.at(-1)?.words ?? ''}`, words)).map((one) => ({ id: one.id, title: box.one('person', one.who)?.name ?? '', line: one.steps.at(-1)?.words || when(one.at), icon: <LifeBuoy />, href: to('care', 'case', one.id) })),
  starts: [{ id: 'help', label: t('Call somebody to help', 'Gọi người tới giúp'), icon: <LifeBuoy />, run: () => to('care') }],
})
