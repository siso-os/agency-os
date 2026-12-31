// origin: siso build. The module row of Whiteboards: menu and page.
import { Palette } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const boards = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'boards',
  label: t('Whiteboards', 'Bảng trắng'),
  icon: <Palette />,
  page: late(() => import('./boards.tsx')),
  whole: ([id]) => !!id && id !== 'bin' && id !== 'new',
  bleed: true,
})
