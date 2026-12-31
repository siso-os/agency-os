// origin: siso build. Search and quick start for Whiteboards. Loaded only with the search.
import { Palette } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { fold, to, when } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { live as liveBoards } from './making.ts'
import { wordsOn } from './things.ts'

const has = (text: string, words: string[]) => { const folded = fold(text); return words.every((word) => folded.includes(word)) }
const near = (text: string, words: string[]) => text.split('\n').find((line) => has(line, words)) ?? text.split('\n').find((line) => words.some((word) => fold(line).includes(word))) ?? ''

export const boards = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => liveBoards(box.all('board')).flatMap((one) => { const name = has(one.title, words), text = name ? '' : wordsOn(one.drawn); return name || has(text, words) ? [{ id: one.id, title: one.title || t('Untitled', 'Chưa đặt tên'), line: name ? when(one.at) : near(text, words).slice(0, 120), icon: <Palette />, href: to('boards', one.id), worth: name ? 9 : 4 }] : [] }),
  starts: [{ id: 'board', label: t('New whiteboard', 'Bảng trắng mới'), icon: <Palette />, run: () => to('boards', 'new') }],
})
