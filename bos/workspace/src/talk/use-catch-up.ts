// Keep unread cursors, in-flight changes and undo separate from the message display.
import { useEffect, useMemo, useState } from 'react'
import { TOGETHER_UNDO_MS } from '@siso-blocks/bos'
import { useAll, useBox, usePeople, useSaving } from '../base/box.ts'
import { useQuietSince } from '../base/reading.ts'
import { cards, contextFor, markCard, preview } from './catch-rules.ts'
import { sayIn } from './rooms.ts'

type Recovery = { key: string; text: string; back?: () => void }
export function useCatchUp(t: Record<'sent' | 'marked' | 'later' | 'waiting', string>) {
  const box = useBox(), people = usePeople(), saving = useSaving(), quiet = useQuietSince()
  const rooms = useAll('room'), messages = useAll('message'), notices = useAll('notice')
  const all = useMemo(() => cards(box), [box,rooms,messages,notices,people])
  const [skipped, skip] = useState<string[]>([]), [chosen, choose] = useState(all[0]?.key)
  const [last, remember] = useState<Recovery>(), [shown, show] = useState<string>(), [writing, write] = useState<string>()
  const [completed, count] = useState(0)
  const remaining = all.filter(c => !skipped.includes(c.key))
  const live = remaining.find(c => c.key === chosen) ?? remaining[0]
  // Keep arrivals after the card came into view for the next decision, even while typing.
  const [snapshot, pin] = useState(live)
  const card = live && snapshot && snapshot.key === live.key ? preview(live,snapshot) : live
  useEffect(() => { if (live?.key !== snapshot?.key || card === live && live !== snapshot) pin(live) }, [live, snapshot, card])
  const current = card?.key, replying = !!card && writing === current
  const [online,setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return () => { window.removeEventListener('online',update); window.removeEventListener('offline',update) }
  }, [])
  const waiting = !online || quiet !== null || saving.state === 'waiting'
  useEffect(() => {
    if (!last) return
    const timeout = setTimeout(() => remember(undefined), TOGETHER_UNDO_MS)
    return () => clearTimeout(timeout)
  }, [last])
  useEffect(() => { if (current !== chosen) { choose(current); write(undefined) } }, [current, chosen])
  function act(read: boolean, sent = false) {
    if (!card) return
    const back = read ? markCard(box,card) : undefined
    if (read && !back) return
    if (!read) skip([...skipped,card.key])
    remember({ key:card.key, back, text:sent ? t.sent : read ? t.marked : t.later })
    count(n => n+1)
    choose(remaining[remaining.indexOf(card)+1]?.key)
    write(undefined)
  }
  const undo = last && !replying ? () => {
    last.back?.()
    skip(skipped.filter(id => id !== last.key))
    choose(last.key)
    count(n => Math.max(0,n-1))
    remember(undefined)
  } : undefined
  const move = (step:number) => {
    if (card) choose(remaining[(remaining.indexOf(card)+step+remaining.length)%remaining.length]!.key)
  }
  const context = card ? contextFor(messages,card) : []
  const failed = saving.state === 'refused' && !!last?.back
  function reply(text: string) {
    if (!card || !text || !cards(box).some(c => c.key === card.key)) return
    sayIn(box,card.room,text,card.parent?.id)
    act(true,true)
  }
  const review = () => { skip([]); count(0); remember(undefined) }
  return {
    box, people, current, card, context, replying, waiting, failed, shown, show, write, reply, review, move, act,
    left: remaining.length, total: completed + remaining.length, unread: all.length,
    status: failed ? saving.why : last?.text ?? (card && waiting ? t.waiting : null),
    undo: failed ? undefined : undo,
  }
}
