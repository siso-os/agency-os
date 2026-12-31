// origin: siso build. Who wrote and waits for an answer, on the first page.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useMe } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { Bare, CardFaces, HomeCard, put } from '../home/card.tsx'
import { heapOf, isFresh, isMine } from './heap.ts'

const useT = words({ open: 'talks to answer', one: 'talk to answer', fresh: '{n} you have not read', read: 'You have read them all', none: 'Everybody has an answer' }, { open: 'tin cần trả lời', one: 'tin cần trả lời', fresh: '{n} tin bạn chưa đọc', read: 'Bạn đã đọc hết', none: 'Ai cũng đã được trả lời' })
export default function InboxCard() {
  const t = useT(), me = useMe().id, threads = useAll('thread'), now = useNow(60_000)
  const open = useMemo(() => threads.filter((one) => heapOf(one, now) === 'open' && isMine(one, me)).sort((a, z) => (z.heard ?? 0) - (a.heard ?? 0)), [threads, me, now]), fresh = open.filter((one) => isFresh(one, me)).length
  if (!threads.length) return null
  return <HomeCard of={['thread']} href={to('inbox')} icon="Inbox:action" hue={215} art={open.length ? <CardFaces who={open.map(({ who }) => ({ name: who.name, ...(who.photo ? { photo: who.photo } : {}) }))} /> : <Bare id="emptyDone" />} figure={String(open.length)} says={open.length === 1 ? t.one : t.open} line={fresh ? put(t.fresh, fresh) : open.length ? t.read : t.none} />
}
