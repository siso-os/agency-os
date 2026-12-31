// origin: siso build. Navigation entry for Cases.
import { Route } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const flow = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'flow',
  label: t('Cases', 'Hồ sơ việc'),
  short: t('Cases', 'Hồ sơ'),
  icon: <Route />,
  page: late(() => import('./flow.tsx')),
  deep: ([at, more]) => (at === 'way' ? 1 + Number(!!more) : Number(!!at)),
  bleed: true,
  asks: askIn(lang, 'flow'),
})
