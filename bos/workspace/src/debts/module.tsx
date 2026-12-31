// origin: siso build. Navigation entry for Who owes.
import { HandCoins } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const debts = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'debts',
  label: t('Who owes', 'Công nợ'),
  icon: <HandCoins />,
  page: late(() => import('./debts.tsx')),
  bleed: true,
  deep: ([at, more]) => (at === 'way' || at === 'ages' ? Number(!!more) : Number(!!at)),
})
