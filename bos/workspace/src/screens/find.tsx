// origin: siso build. Search results and quick starts for Screens. Loaded only when the search opens.
import { PanelsTopLeft } from 'lucide-react'
import { Glyph } from '../base/glyph.tsx'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module, Start } from '../modules.tsx'
import { screensOf } from './who.ts'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const screensFind = (_lang: Lang, t: (en: string, vi: string) => string): { find: NonNullable<Module['find']>; starts: Start[] } => ({
  find: (box, words) => screensOf(box.all('screen'), box.one('person', box.me)!).filter((one) => has(one.name, words)).map((one) => ({ id: one.id, title: one.name, line: t('Screen', 'Màn hình'), icon: <Glyph icon={one.icon} size={18} />, href: to('screens', one.id), worth: 8 })),
  starts: [{ id: 'screen', label: t('New screen', 'Màn hình mới'), icon: <PanelsTopLeft />, run: () => to('screens', 'new') }],
})
