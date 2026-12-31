// origin: siso build. Search for Quests. Loaded only with the search.
import { Award } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const quests = (_lang: Lang, _t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('quest').filter((one) => !one.off && has(one.name, words)).map((one) => ({ id: one.id, title: one.name, icon: <Award />, href: to('quests'), worth: 4 })),
})
