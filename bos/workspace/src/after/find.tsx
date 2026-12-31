// origin: siso build. Search results for After the sale. Loaded only when the search opens.
import { Barcode, Wrench } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { rowName } from '../base/links.ts'
import { fold, to } from '../base/words.ts'
import type { Module } from '../modules.tsx'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }

export const afterFind = (_lang: Lang, _t: (en: string, vi: string) => string): { find: NonNullable<Module['find']> } => ({
  find: (box, words) => [
    ...box.all('piece').filter((one) => has(one.code, words)).slice(0, 12).map((one) => ({ id: one.id, title: one.code, line: rowName(box, one.row), icon: <Barcode />, href: to('after', 'piece', one.id), worth: fold(one.code) === words.join(' ') ? 10 : 5 })),
    ...box.all('claim').filter((one) => has(`${one.who} ${one.number} ${one.what} ${one.words}`, words)).map((one) => ({ id: one.id, title: `${one.what} · ${one.number}`, line: one.who, icon: <Wrench />, href: to('after', 'claim', one.id), worth: 5 })),
    ...box.all('errand').filter((one) => has(`${one.who} ${one.number} ${one.about} ${one.place}`, words)).map((one) => ({ id: one.id, title: `${one.about || one.who} · ${one.number}`, line: one.place, icon: <Wrench />, href: to('after', 'visit', one.id), worth: 4 })),
  ],
})
