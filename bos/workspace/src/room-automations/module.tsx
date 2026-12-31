// origin: siso build. The module row of Room automations.
import { MessageSquare } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const roomAutomations = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'room-automations',
  label: t('Room automations', 'Tin tự gửi vào phòng'),
  icon: <MessageSquare />,
  page: late(() => import('./room-automations.tsx')),
  bleed: true,
  deep: ([at]) => (!at || at === 'rooms' ? 0 : 1),
})
