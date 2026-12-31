// origin: siso build. The module row of Shows: menu, card, calendar and asks.
import { Radio } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const AIR = [late(() => import('./card.tsx'))]

export const shows = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'shows',
  label: t('Shows', 'Buổi diễn'),
  icon: <Radio />,
  cards: AIR,
  page: late(() => import('./shows.tsx')),
  days: () => import('./days.ts'),
  bleed: true,
  asks: askIn(lang, 'shows'),
  whole: ([, sub]) => sub === 'host' || sub === 'overlay',
  deep: ([id, sub]) => (!id ? 0 : sub === 'host' || sub === 'overlay' ? 2 : 1),
})
