// origin: siso build. The module row of Shift desk: menu, card, mark and asks.
import { Headset } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const FLOOR = [late(() => import('./card.tsx'))]

export const cover = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'cover',
  label: t('Shift desk', 'Bàn trực'),
  icon: <Headset />,
  cards: FLOOR,
  mark: 'roleDesk',
  page: late(() => import('./cover.tsx')),
  deep: ([tab, id]) => Number(tab === 'account' && !!id),
  bleed: true,
  asks: askIn(lang, 'cover'),
})
