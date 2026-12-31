// origin: siso build. Search and quick start for agreed work by the month. Loaded only with the search.
import { Handshake } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const retainer = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('deal').filter((one) => has(one.who, words)).map((one) => ({
    id: one.id, title: one.who, line: t('Agreed work', 'Việc theo tháng'), icon: <Handshake />, href: to('retainer', one.id), worth: 5,
  })),
  starts: [{ id: 'deal', label: t('Write down agreed work', 'Ghi thỏa thuận theo tháng'), icon: <Handshake />, run: () => to('retainer', 'new') }],
})
