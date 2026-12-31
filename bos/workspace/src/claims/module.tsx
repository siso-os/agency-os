// origin: siso build. The module row of Sale claims.
import { ReceiptText } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const claims = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'claims',
  label: t('Sale claims', 'Đơn bán ngoài'),
  icon: <ReceiptText />,
  page: late(() => import('./claims.tsx')),
  bleed: true,
})
