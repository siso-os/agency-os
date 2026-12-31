// origin: siso build. Navigation entry for Rota.
import { CalendarClock } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const rota = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'rota',
  label: t('Rota', 'Lịch ca'),
  icon: <CalendarClock />,
  page: late(() => import('./rota.tsx')),
  deep: ([tab]) => Number(tab === 'at'),
  bleed: true,
  asks: askIn(lang, 'rota'),
})
