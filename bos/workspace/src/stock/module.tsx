// origin: siso build. Stock page module row for `pages.tsx`.
import { Warehouse } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { askIn } from '../asks-late.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const SHELF = [late(() => import('./card.tsx').then((all) => ({ default: all.ShelfCard })))]

export const stockModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'stock',
  label: t('Stock', 'Tồn kho'),
  icon: <Warehouse />,
  cards: SHELF,
  page: late(() => import('./page.tsx')),
  deep: () => 0,
  asks: askIn(lang, 'stock'),
  bleed: true,
})
