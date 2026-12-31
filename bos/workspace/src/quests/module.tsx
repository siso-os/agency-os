// origin: siso build. The module row of Quests: menu, card and asks.
import { Award } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const PLAY = [late(() => import('./card.tsx'))]

export const quests = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'quests',
  label: t('Quests', 'Nhiệm vụ'),
  icon: <Award />,
  cards: PLAY,
  page: late(() => import('./page.tsx')),
  deep: () => 0,
  bleed: true,
  asks: askIn(lang, 'quests'),
})
