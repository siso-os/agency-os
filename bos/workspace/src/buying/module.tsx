// origin: siso build. Navigation entry for Buying.
import { Truck } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const buying = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'buying',
  label: t('Buying', 'Mua hàng'),
  icon: <Truck />,
  page: late(() => import('./buying.tsx')),
  bleed: true,
  whole: ([at, more]) => at === 'new' || more === 'edit',
  deep: ([at, more]) => (at === 'waiting' ? Number(!!more) : Number(!!at) + Number(!!more)),
  asks: askIn(lang, 'buying'),
})
