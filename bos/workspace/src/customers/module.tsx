// origin: siso build. Module registration for Customers.
import { Contact } from 'lucide-react'
import { askIn, callsNow } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const customersModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'customers',
  label: t('Customers', 'Khách hàng'),
  short: t('Customers', 'Khách'),
  icon: <Contact />,
  page: late(() => import('./customers.tsx')),
  bleed: true,
  instead: 'calls',
  waits: callsNow,
  asks: askIn(lang, 'customers'),
  deep: ([at, more]) => (!at || at === 'today' || at === 'all' ? 0 : at === 'asks' ? Number(!!more) : 1),
})
