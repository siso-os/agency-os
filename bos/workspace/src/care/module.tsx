// origin: siso build. The module row of Safety: menu, card and asks.
import { LifeBuoy } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const HELP = [late(() => import('./card.tsx'))]

export const care = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'care',
  label: t('Safety', 'Báo sự cố'),
  icon: <LifeBuoy />,
  cards: HELP,
  page: late(() => import('./care.tsx')),
  deep: ([tab, id]) => Number(tab === 'case' && !!id),
  bleed: true,
  asks: askIn(lang, 'care'),
})
