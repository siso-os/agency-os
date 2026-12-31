// origin: siso build. The module row of Staff training.
import { GraduationCap } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const training = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'training',
  label: t('Staff training', 'Đào tạo nhân viên'),
  short: t('Training', 'Đào tạo'),
  icon: <GraduationCap />,
  page: late(() => import('./page.tsx')),
})
