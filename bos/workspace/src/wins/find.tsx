// origin: siso build. Search and quick start for Wins. Loaded only with the search.
import { Heart, Trophy } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { markSays } from './marks.ts'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const wins = (lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('thanks').filter((one) => has(`${one.words} ${one.to.map((id) => box.one('person', id)?.name ?? '').join(' ')}`, words)).slice(0, 12).map((one) => ({ id: one.id, title: one.words || markSays(one.mark, lang), line: `${box.one('person', one.by)?.name ?? ''} → ${one.to.map((id) => box.one('person', id)?.name ?? '').join(', ')}`, icon: <Trophy />, href: to('wins', 'at', one.id), worth: 4 })),
  starts: [{ id: 'thanks', label: t('Say thanks', 'Nói cảm ơn'), icon: <Heart />, run: () => to('wins', 'new') }],
})
