// origin: siso build. The module row of Coach: menu, card and asks.
import { Dumbbell } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const LOOK = [late(() => import('./card.tsx'))]

export const coach = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'coach',
  label: t('Coach', 'Kèm nghề'),
  icon: <Dumbbell />,
  cards: LOOK,
  page: late(() => import('./coach.tsx')),
  deep: ([tab, id]) => Number(!!tab && (!['me', 'practice', 'team', 'good'].includes(tab) || !!id)),
  bleed: true,
  asks: askIn(lang, 'coach'),
})
