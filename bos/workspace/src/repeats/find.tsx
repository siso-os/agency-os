// origin: siso build. Search and quick start for bills that repeat. Loaded only with the search.
import { Repeat } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Module } from '../modules.tsx'

export const repeats = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('repeat').filter((one) => { const text = fold(`${one.who} ${one.lines.map((line) => line.words).join(' ')}`); return words.every((word) => text.includes(word)) }).map((one) => ({
    id: one.id, title: one.who, line: `${t('Repeating bill', 'Hoá đơn định kỳ')} · ${one.lines.map((line) => line.words).join(', ')}`, icon: <Repeat />, href: to('repeats', one.id), worth: one.state === 'end' ? 2 : 5,
  })),
  starts: [{ id: 'repeat', label: t('Bill somebody every month', 'Lập hoá đơn định kỳ'), icon: <Repeat />, run: () => to('repeats', 'new') }],
})
