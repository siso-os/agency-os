// origin: siso build. Navigation entry for Checklists.
import { ListTodo } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const checks = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'checks',
  label: t('Checklists', 'Việc định kỳ'),
  icon: <ListTodo />,
  page: late(() => import('./checks.tsx')),
  deep: ([id]) => Number(!!id),
  bleed: true,
  asks: askIn(lang, 'checks'),
})
