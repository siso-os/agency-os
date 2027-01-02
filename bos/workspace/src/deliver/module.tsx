// origin: siso build. Navigation entry for Deliveries.
import { PackageOpen } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const deliver = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'deliver',
  label: t('Deliveries', 'Giao hàng'),
  icon: <PackageOpen />,
  page: late(() => import('./deliver.tsx')),
  bleed: true,
  // The fleet has pages under its pages: a paper of a vehicle, the form of a trip.
  deep: ([at, more, id, last]) => (at === 'fleet' ? Math.min(2, Number(!!more) + Number(!!last && !!id && last !== 'no')) : at === 'all' || at === 'money' || at === 'reconcile' || at === 'files' ? Number(!!more) : Number(!!at)),
})
