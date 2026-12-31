// origin: siso build. Search results for Cases. Loaded only when the search opens.
import { Route } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const flowFind = (_lang: Lang, _t: (en: string, vi: string) => string): { find: NonNullable<Module['find']> } => ({
  find: (box, words) => box.all('case').filter((one) => has(one.name, words)).map((one) => ({ id: one.id, title: one.name, line: box.one('flow', one.flow)?.name, icon: <Route />, href: to('flow', one.id), worth: 5 })),
})
