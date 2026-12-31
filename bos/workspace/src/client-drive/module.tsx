// origin: siso build. The module row of Client drive.
import { FolderKanban } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const clientDrive = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'client-drive',
  label: t('Client drive', 'Kho tệp khách'),
  icon: <FolderKanban />,
  page: late(() => import('./client-drive.tsx')),
  bleed: true,
  deep: ([, at]) => (!at || at === 'all' || at === 'away' ? 0 : 1),
})
