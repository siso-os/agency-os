// origin: siso build. The module row of agreed work by the month: menu, card, calendar and asks.
import { Handshake } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const MONTHLY = [late(() => import('./card.tsx'))]

export const retainer = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'retainer',
  label: t('Agreed work', 'Việc theo tháng'),
  icon: <Handshake />,
  cards: MONTHLY,
  mark: 'agreedWork',
  page: late(() => import('./retainer.tsx')),
  days: () => import('./days.ts'),
  bleed: true,
  deep: ([at, act]) => (!at || at === 'room' || at === 'ended' ? 0 : act ? 2 : 1),
  asks: askIn(lang, 'retainer'),
})
