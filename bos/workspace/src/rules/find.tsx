// origin: siso build. Search results and quick starts for Automations. Loaded only when the search opens.
import { Zap } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module, Start } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const rulesFind = (_lang: Lang, t: (en: string, vi: string) => string): { find: NonNullable<Module['find']>; starts: Start[] } => ({
  find: (box, words) => box.all('rule').filter((one) => one.name && has(one.name, words)).map((one) => ({ id: one.id, title: one.name!, icon: <Zap />, href: to('rules', one.id), worth: 5 })),
  starts: [{ id: 'rule', label: t('New automation', 'Tự động hoá mới'), icon: <Zap />, run: () => to('rules', 'new') }],
})
