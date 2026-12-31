// origin: siso build. Files page module row for `pages.tsx`.
import { Files as FilesIcon } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const filesModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'files',
  label: t('Files', 'Tệp'),
  icon: <FilesIcon />,
  page: late(() => import('./files.tsx')),
  bleed: true,
})
