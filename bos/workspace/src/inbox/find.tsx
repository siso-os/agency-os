// origin: siso build. Inbox search results and quick-starts for `finds-kinds.tsx`.
import { Inbox } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to, when } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { shown } from '../base/phones.ts'
import { turnsOf } from './threads.ts'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }
const near = (text: string, words: string[]) => text.split('\n').find((line) => has(line, words)) ?? text.split('\n').find((line) => words.some((word) => fold(line).includes(word))) ?? ''

export const inboxFinds = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('thread').flatMap((one) => {
    const name = has(`${one.who.name} ${one.who.phone ?? ''} ${one.who.handle ?? ''}`, words)
    const turn = name ? undefined : turnsOf(box.all('turn'), one.id).findLast((each) => has(each.words, words))
    return name || turn
      ? [{ id: one.id, title: one.who.name, line: turn ? near(turn.words, words).slice(0, 120) : shown(one.who.phone) || when(one.at), icon: <Inbox />, href: turn ? to('inbox', one.id, 'at', turn.id) : to('inbox', one.id), worth: name ? 8 : 3 }]
      : []
  }),
  starts: [{ id: 'customer', label: t('Write to a customer', 'Nhắn cho khách'), icon: <Inbox />, run: () => to('inbox', 'new') }],
})
