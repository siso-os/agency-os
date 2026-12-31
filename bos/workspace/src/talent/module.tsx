// origin: siso build. The module row of Talent: menu, card, calendar and asks.
import { UsersRound } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const ROSTER = [late(() => import('./card.tsx'))]

export const talent = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'talent',
  label: t('Talent', 'Nghệ sĩ'),
  icon: <UsersRound />,
  cards: ROSTER,
  page: late(() => import('./talent.tsx')),
  days: () => import('./days.ts'),
  deep: ([at, more]) => (['dates', 'statements', 'lists'].includes(at ?? '') ? Number(!!more) : Number(!!at)),
  bleed: true,
  asks: askIn(lang, 'talent'),
})
