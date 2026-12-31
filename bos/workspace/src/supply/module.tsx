// origin: siso build. Navigation entry for Supplier stock.
import { PackageSearch } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const supply = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'supply',
  label: t('Supplier stock', 'Tồn kho nhà cung cấp'),
  icon: <PackageSearch />,
  page: late(() => import('./supply.tsx')),
  bleed: true,
  deep: ([at, more, last]) => (at === 'at' ? Number(!!more) : at === 'sources' ? Number(!!more) : at === 'codes' ? Number(!!last) : 0),
})
