// origin: siso build. Calendar page module row for `pages.tsx`.
import { CalendarDays } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const calendarModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'calendar',
  label: t('Calendar', 'Lịch'),
  icon: <CalendarDays />,
  page: late(() => import('./calendar.tsx')),
  bleed: true,
  asks: askIn(lang, 'calendar'),
})
