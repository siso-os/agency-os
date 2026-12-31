// origin: siso build. Navigation entry for After the sale.
import { Wrench } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const after = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'after',
  label: t('After the sale', 'Sau bán hàng'),
  icon: <Wrench />,
  page: late(() => import('./after.tsx')),
  bleed: true,
  deep: ([at, of]) => Number(!!of || at === 'rules'),
  waits: (box) => box.all('claim').filter((one) => one.state === 'asked').length,
})
