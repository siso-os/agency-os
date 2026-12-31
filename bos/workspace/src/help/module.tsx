// origin: siso build. Navigation entry for the help centre.
import { LifeBuoy } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const help = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'help',
  label: t('Help centre', 'Trợ giúp'),
  icon: <LifeBuoy />,
  page: late(() => import('./help.tsx')),
  bleed: true,
  asks: askIn(lang, 'help'),
})
