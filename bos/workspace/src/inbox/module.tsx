// origin: siso build. Inbox page module row for `pages.tsx`.
import { Inbox } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'
import { unreadFor } from './heap.ts'

const WRITE = [late(() => import('./card.tsx'))]

export const inboxModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'inbox',
  data: ['thread', 'turn', 'deed', 'evening', 'row', 'bill', 'call', 'flow', 'case'],
  label: t('Inbox', 'Hộp thư khách'),
  short: t('Inbox', 'Hộp thư'),
  icon: <Inbox />,
  cards: WRITE,
  page: late(() => import('./inbox.tsx')),
  whole: ([id]) => !!id && id !== 'settings',
  bleed: true,
  waits: (box) => unreadFor(box.all('thread'), box.me),
  asks: askIn(lang, 'inbox'),
})
