// origin: siso build. Search and quick start for hiring. Loaded only with the search.
import { UserPlus } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Module } from '../modules.tsx'
import { stepOf } from './jobs.ts'

export const hiring = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => [
    ...box.all('opening').flatMap((one) => (words.every((word) => fold(`${one.title} ${one.where ?? ''}`).includes(word)) ? [{ id: one.id, title: one.title, line: `${t('Job', 'Vị trí')} · ${one.shut ? t('closed', 'đã đóng') : one.on ? t('on the web', 'đang tuyển') : t('not open yet', 'chưa đăng')}`, icon: <UserPlus />, href: to('hiring', one.id), worth: one.on ? 4 : 2 }] : [])),
    ...box.all('hopeful').flatMap((one) => { const opening = box.one('opening', one.opening); return opening && words.every((word) => fold(`${one.name} ${one.email ?? ''} ${one.phone ?? ''}`).includes(word)) ? [{ id: one.id, title: one.name, line: `${opening.title} · ${one.end ? t('answered', 'đã trả lời') : stepOf(opening, one).name}`, icon: <UserPlus />, href: to('hiring', 'who', one.id), worth: one.end ? 1 : 3 }] : [] }),
  ],
  starts: [{ id: 'opening', label: t('Look for somebody new', 'Tuyển người mới'), icon: <UserPlus />, run: () => to('hiring', 'new') }],
})
