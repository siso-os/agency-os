// origin: siso build. Module registration for Outside.
import { Globe } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const outsideModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'outside',
  label: t('Outside', 'Trang khách'),
  icon: <Globe />,
  page: late(() => import('./outside.tsx')),
  whole: ([at]) => at === 'see',
  bleed: true,
  asks: askIn(lang, 'outside'),
})
