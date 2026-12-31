// origin: siso build. Navigation entry for Found.
import { Search } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const found = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'found',
  label: t('Found', 'Tìm thấy'),
  icon: <Search />,
  page: late(() => import('./found.tsx')),
  bleed: true,
  deep: ([at, id]) => (at === 'write' ? 1 : at === 'page' || (at === 'words' && id !== 'new' && id !== 'file') ? Number(!!id) : 0),
})
