// origin: siso build. Search and quick start for the help centre. Loaded only with the search.
import { LifeBuoy } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Module } from '../modules.tsx'
import { docFor } from './pages.ts'

export const help = (lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('helppage').flatMap((one) => { const doc = docFor(box, one, lang)?.doc; return doc && words.every((word) => fold(doc.title).includes(word)) ? [{ id: one.id, title: doc.title, line: `${t('Help centre', 'Trung tâm trợ giúp')} · ${one.on ? t('open to everybody', 'đang mở') : t('not open yet', 'chưa mở')}`, icon: <LifeBuoy />, href: to('help', one.id), worth: one.on ? 4 : 2 }] : [] }),
  starts: [{ id: 'answer', label: t('Write an answer for customers', 'Viết câu trả lời cho khách'), icon: <LifeBuoy />, run: () => to('help', 'new') }],
})
