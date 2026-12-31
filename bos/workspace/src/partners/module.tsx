// origin: siso build. The module row of Partners: menu, card, calendar and asks.
import { Handshake } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const SENT = [late(() => import('./card.tsx'))]

export const partners = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'partners',
  label: t('Partners', 'Đối tác'),
  icon: <Handshake />,
  cards: SENT,
  page: late(() => import('./partners.tsx')),
  days: () => import('./days.ts'),
  bleed: true,
  deep: ([at, sub]) => (!at || ['shelf', 'join', 'list', 'terms'].includes(at) ? 0 : sub ? 2 : 1),
  asks: askIn(lang, 'partners'),
})
