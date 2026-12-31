// origin: siso build. Money page module row for `pages.tsx`.
import { Banknote } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const OWED = [late(() => import('./card.tsx').then((all) => ({ default: all.LateCard })))]

export const moneyModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'money',
  label: t('Money', 'Tiền'),
  icon: <Banknote />,
  cards: OWED,
  page: late(() => import('./money.tsx')),
  deep: ([id, at]) => (id === 'bank' ? Number(at === 'line') : Number(!!id)),
  bleed: true,
  asks: askIn(lang, 'money'),
})
