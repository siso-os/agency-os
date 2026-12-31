// origin: siso build. Search for Talent. Loaded only with the search.
import { UsersRound } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const talent = (_lang: Lang, _t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('talent').filter((one) => has(`${one.stage} ${one.craft.join(' ')} ${one.languages.join(' ')} ${one.skills.join(' ')}`, words)).map((one) => ({ id: one.id, title: one.stage, line: one.craft.join(' · '), icon: <UsersRound />, href: to('talent', one.id), worth: 6 })),
})
