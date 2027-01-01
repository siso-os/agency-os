// origin: siso build. Navigation entry for Till.
import { Store } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const till = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'till',
  label: t('Till', 'Bán hàng'),
  icon: <Store />,
  page: late(() => import('./till.tsx')),
  bleed: true,
  farTexts: true,
  whole: ([at, id]) => !!at && at !== 'sales' && (at !== 'drawer' || id === 'count'),
  deep: ([at, ...more]) => (at === 'back' ? 3 : at === 'pay' || at === 'sale' ? 2 : at === 'drawer' ? 1 + more.length : Number(!!at)),
})
