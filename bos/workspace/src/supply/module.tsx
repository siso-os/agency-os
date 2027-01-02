// origin: siso build. Navigation entry for Supplier stock.
import { PackageSearch } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const supply = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'supply',
  label: t('Supplier stock', 'Tồn kho nhà cung cấp'),
  icon: <PackageSearch />,
  page: late(() => import('./supply.tsx')),
  bleed: true,
  asks: askIn(lang, 'supply'),
  deep: ([at, more, last]) => (at === 'at' ? Number(!!more) : at === 'sources' ? Number(!!more) : at === 'codes' ? Number(!!last) : 0),
})
