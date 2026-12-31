// origin: siso build. Module registration for Pay.
import { Coins } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const payModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'pay',
  label: t('Pay', 'Lương'),
  icon: <Coins />,
  page: late(() => import('./pay.tsx')),
  deep: ([at, who]) => Number(!!who && at !== 'shares'),
  bleed: true,
  asks: askIn(lang, 'pay'),
})
