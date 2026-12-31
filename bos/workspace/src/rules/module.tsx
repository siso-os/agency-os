// origin: siso build. Navigation entry for Automations.
import { Zap } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const rules = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'rules',
  label: t('Automations', 'Tự động hoá'),
  icon: <Zap />,
  page: late(() => import('./rules.tsx')),
  bleed: true,
})
