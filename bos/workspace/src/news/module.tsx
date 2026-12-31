// origin: siso build. Navigation entry for letters to readers.
import { Mail } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const news = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'news',
  label: t('Newsletters', 'Thư gửi khách'),
  icon: <Mail />,
  page: late(() => import('./news.tsx')),
  bleed: true,
  asks: askIn(lang, 'news'),
})
