// origin: siso build. The module row of How we do it: menu, page and asks.
import { BookOpenText } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const ways = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'ways',
  label: t('Handbook', 'Sổ tay'),
  short: t('Handbook', 'Sổ tay'),
  icon: <BookOpenText />,
  aside: true,
  page: late(() => import('./page.tsx')),
  deep: ([what, id]) => Number(!!what && !!id),
  bleed: true,
  asks: askIn(lang, 'ways'),
})
