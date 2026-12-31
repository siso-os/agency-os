// origin: siso build. Module registration for Bank.
import { Scale } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const bankModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'bank',
  label: t('Match the money', 'Đối soát'),
  icon: <Scale />,
  page: late(() => import('./reconcile.tsx')),
  bleed: true,
  deep: ([at]) => Number(at === 'paper'),
})
