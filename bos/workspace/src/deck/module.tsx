// origin: own build. Navigation entry for Friday cards.
import { Layers } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const DEALT = [late(() => import('./home.tsx'))]

export const deckModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'deck',
  mark: 'calendar',
  label: t('Friday cards', 'Thẻ thứ Sáu'),
  icon: <Layers />,
  cards: DEALT,
  page: late(() => import('./deck.tsx')),
  bleed: true,
})
