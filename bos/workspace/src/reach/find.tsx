// origin: siso build. Search for Outreach. Loaded only with the search.
import { Send } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { rowName } from '../base/links.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const reach = (_lang: Lang, _t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('reach').flatMap((one) => { const row = box.one('row', one.id), name = row ? rowName(box, row.id) : ''; return name && has(`${name} ${one.source ?? ''}`, words) ? [{ id: one.id, title: name, line: one.source, icon: <Send />, href: to('reach', one.id), worth: 6 }] : [] }),
})
