// origin: siso build. Search and quick start for letters to readers. Loaded only with the search.
import { Mail } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Module } from '../modules.tsx'
import { docFor } from './letters.ts'

export const news = (lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('newsletter').flatMap((one) => { const doc = docFor(box, one, lang)?.doc; return doc && words.every((word) => fold(doc.title).includes(word)) ? [{ id: one.id, title: doc.title, line: `${t('Newsletter', 'Thư gửi khách')} · ${one.out ? t('gone out', 'đã gửi') : t('not sent yet', 'chưa gửi')}`, icon: <Mail />, href: to('news', one.id), worth: one.out ? 2 : 3 }] : [] }),
  starts: [{ id: 'letter', label: t('Write to our readers', 'Viết thư cho người đọc'), icon: <Mail />, run: () => to('news', 'new') }],
})
