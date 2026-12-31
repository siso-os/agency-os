// origin: own build. Navigation entry for Accounts.
import { askIn } from '../asks-late.ts'
import { KeyRound } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const accountsModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'accounts',
  label: t('Accounts', 'Tài khoản'),
  icon: <KeyRound />,
  asks: askIn(lang, 'accounts'),
  page: late(() => import('./accounts.tsx')),
  bleed: true,
})
