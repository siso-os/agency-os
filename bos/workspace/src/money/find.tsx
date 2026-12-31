// origin: siso build. Money search results and quick-starts for `finds-kinds.tsx`.
import { Banknote } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { hiddenAmount } from '../proof/known.ts'
import { billSum, minor, newBill } from './sums.ts'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const moneyFinds = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('bill')
    .filter((one) => has(`${one.who} ${one.number} ${one.lines.map((line) => line.words).join(' ')}`, words))
    .map((one) => ({ id: one.id, title: [one.who, one.number].filter(Boolean).join(' · '), line: one.amountHidden ? hiddenAmount(_lang) : minor(billSum(one).all, one.currency), icon: <Banknote />, href: to('money', one.id), worth: 6 })),
  starts: [{ id: 'invoice', label: t('New invoice', 'Hoá đơn mới'), icon: <Banknote />, run: (box) => to('money', box.put('bill', newBill(box.all('bill'), 'in', box.one('house', 'house')!.currency, box.me)).id) }],
})
