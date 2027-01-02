// origin: siso build. Module registration for Goods (Products).
import { Tags } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'
import { isPage } from './pages.ts'

export const goodsModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'goods',
  label: t('Products', 'Sản phẩm'),
  icon: <Tags />,
  page: late(() => import('./goods.tsx')),
  // A product has a way back of its own, and stands beside the list on a desk.
  deep: ([page, id]) => Number(isPage(page) && !(page === 'online' && !!id)),
  bleed: true,
  // The list shows none of them. What does read them waits by itself (`goods.tsx`).
  farTexts: true,
  // It is drawn from the products. Orders, bills and payments come behind it (`useNeeds` in modules.tsx), and what reads them waits by itself.
  data: ['row'],
})
