// origin: siso build. The module row of Wins: menu, page and asks.
import { Trophy } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const wins = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'wins',
  label: t('Wins', 'Thành tích'),
  icon: <Trophy />,
  page: late(() => import('./wins.tsx')),
  deep: ([tab]) => Number(tab === 'new'),
  bleed: true,
  asks: askIn(lang, 'wins'),
})
