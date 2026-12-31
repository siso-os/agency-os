// origin: siso build. Search results and quick starts for Buying. Loaded only when the search opens.
import { Truck } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to, when } from '../base/words.ts'
import type { Module, Start } from '../modules.tsx'

// Whoever may not know the suppliers gets a purchase without a name on it.
const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const buyingFind = (_lang: Lang, t: (en: string, vi: string) => string): { find: NonNullable<Module['find']>; starts: Start[] } => ({
  find: (box, words) => box.all('buy').filter((one) => has(`${one.who ?? ''} ${one.number} ${one.bill ?? ''} ${one.lines.map((line) => line.words).join(' ')}`, words)).map((one) => ({ id: one.id, title: [one.who, one.number].filter(Boolean).join(' · '), line: when(one.at), icon: <Truck />, href: to('buying', one.id), worth: has(one.who ?? '', words) ? 6 : 4 })),
  starts: [{ id: 'buy', label: t('New purchase', 'Tạo phiếu nhập'), icon: <Truck />, run: () => to('buying', 'new') }],
})
