// origin: siso build. Files search results for `finds-kinds.tsx`.
import { Files as FilesIcon } from 'lucide-react'
import { forgive } from '../base/alike.ts'
import type { Lang } from '../base/kind.ts'
import { to, when } from '../base/words.ts'
import type { Module } from '../modules.tsx'

export const filesFinds = (_lang: Lang, _t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => box.all('file').flatMap((one) => {
    if (one.bin || one.of) return []
    const score = forgive(one.name, words)
    return score ? [{ id: one.id, title: one.name, line: when(one.at), icon: <FilesIcon />, href: to('files', one.id), worth: 3 + Math.min(6, score * 0.5), at: one.at }] : []
  }),
})
