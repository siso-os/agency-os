// origin: siso build. Module registration for Profit.
import { PiggyBank } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'
import { seesBooks } from '../roles/pages.ts'

export const profitModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'profit',
  label: t('Profit', 'Lãi lỗ'),
  // Whoever sees only what was sold gets the sales report here, and the page says so too (`profit.tsx`).
  named: (box) => (seesBooks(box, box.one('person', box.me)) ? undefined : t('Sales report', 'Báo cáo bán hàng')),
  icon: <PiggyBank />,
  page: late(() => import('./profit.tsx')),
  deep: ([, , id]) => Number(!!id),
  bleed: true,
})
