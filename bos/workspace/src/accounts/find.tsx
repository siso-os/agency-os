// origin: siso build. Search the same logins the person may open.
import { KeyRound } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Module } from '../modules.tsx'
import { mayUse } from '../logins/logins.ts'

export const accounts = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('login').flatMap(one => {
    if (!mayUse(box, one, box.one('person', box.me))) return []
    const client = box.one('accounts', one.id)?.client
    return words.every(w => fold([one.name, one.user, client].join(' ')).includes(w))
      ? [{ id: one.id, title: one.name, line: client || t('Accounts', 'Tài khoản'), icon: <KeyRound />, href: to('accounts', one.id) }] : []
  }),
})
