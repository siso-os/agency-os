// origin: siso build. Navigation entry for hiring.
import { UserPlus } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const hiring = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'hiring',
  label: t('Hiring', 'Tuyển người'),
  icon: <UserPlus />,
  page: late(() => import('./hiring.tsx')),
  bleed: true,
  asks: askIn(lang, 'hiring'),
})
