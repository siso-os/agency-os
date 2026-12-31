// origin: siso build. The module row of Studio: menu, card, calendar and asks.
import { Clapperboard } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const CUT = [late(() => import('./card.tsx'))]

export const studio = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'studio',
  label: t('Studio', 'Phòng dựng'),
  icon: <Clapperboard />,
  cards: CUT,
  page: late(() => import('./studio.tsx')),
  days: () => import('./days.ts'),
  bleed: true,
  deep: ([at]) => Number(!!at && at !== 'week' && at !== 'worked' && at !== 'links' && at !== 'board'),
  asks: askIn(lang, 'studio'),
})
