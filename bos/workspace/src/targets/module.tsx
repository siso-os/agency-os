// origin: siso build. The module row of Targets.
import { Target } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const targets = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'targets',
  label: t('Post targets', 'Chỉ tiêu bài đăng'),
  icon: <Target />,
  page: late(() => import('./targets.tsx')),
  bleed: true,
  deep: ([at]) => (!at || at === 'posts' ? 0 : 1),
})
