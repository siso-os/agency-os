// origin: siso build. Module registration for Time.
import { Clock } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const timeModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'time',
  label: t('Time', 'Giờ làm'),
  icon: <Clock />,
  page: late(() => import('./time.tsx')),
  deep: ([at]) => Number(at === 'week'),
  bleed: true,
  asks: askIn(lang, 'time'),
})
