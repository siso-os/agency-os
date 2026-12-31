// origin: siso build. The module row of How we do it: menu, page and asks.
import { BookOpenText } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const ways = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'ways',
  label: t('How we do it', 'Cách làm việc'),
  short: t('Guides', 'Cách làm'),
  icon: <BookOpenText />,
  page: late(() => import('./page.tsx')),
  deep: ([what, id]) => Number(!!what && !!id),
  bleed: true,
  asks: askIn(lang, 'ways'),
})
