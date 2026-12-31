// origin: siso build. Search results and quick starts for Checklists. Loaded only when the search opens.
import { ListTodo } from 'lucide-react'
import { Glyph } from '../base/glyph.tsx'
import type { Lang } from '../base/kind.ts'
import { fold, to } from '../base/words.ts'
import type { Module, Start } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const checksFind = (_lang: Lang, t: (en: string, vi: string) => string): { find: NonNullable<Module['find']>; starts: Start[] } => ({
  find: (box, words) => box.all('list').filter((one) => !one.bin && has(`${one.name} ${one.steps.map((step) => step.words).join(' ')}`, words)).map((one) => ({ id: one.id, title: one.name, line: has(one.name, words) ? undefined : one.steps.find((step) => words.some((word) => fold(step.words).includes(word)))?.words, icon: <Glyph icon={one.icon} />, href: to('checks', one.id), worth: has(one.name, words) ? 8 : 3 })),
  starts: [{ id: 'list', label: t('New checklist', 'Danh sách việc mới'), icon: <ListTodo />, run: () => to('checks', 'new') }],
})
