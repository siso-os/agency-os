// origin: siso build. The module row of Outreach: menu, card and waits.
import { Send } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const LEADS = [late(() => import('./card.tsx'))]

export const reach = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'reach',
  label: t('Outreach', 'Tìm khách'),
  short: t('Outreach', 'Tìm khách'),
  icon: <Send />,
  cards: LEADS,
  page: late(() => import('./desk.tsx')),
  deep: ([at]) => (!at || at === 'steps' || at === 'stats' || at === 'import' ? 0 : 1),
  bleed: true,
  waits: (box) => box.all('reach').filter((one) => one.state === 'open' && one.paused === 'replied').length,
})
