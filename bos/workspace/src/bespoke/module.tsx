// origin: siso build. The module row of Made to order: menu, card and asks.
import { Scissors } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const MAKING = [late(() => import('./card.tsx'))]

export const bespoke = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'bespoke',
  label: t('Made to order', 'Đặt làm riêng'),
  icon: <Scissors />,
  cards: MAKING,
  page: late(() => import('./bespoke.tsx')),
  bleed: true,
  deep: ([at]) => Number(!!at && at !== 'mine' && at !== 'done'),
  asks: askIn(lang, 'bespoke'),
})
