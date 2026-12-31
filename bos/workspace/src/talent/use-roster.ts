// origin: siso build. Availability, shortlist and temporary holds for the agency roster.
import { useMemo, useState } from 'react'
import { useToast, type ThingSize } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Booking } from './kinds.ts'
import { callOff, todayIn } from './acts.ts'
import { goodSpan, type Span } from './dates.ts'
import { availability, rosterOf, canUndoHold, UNDO_MS } from './availability.ts'
import { useRosterWords } from './roster-records.tsx'
import { find, readWishes, type Wish } from './find.ts'
import { put, spanWords, useT } from './say.ts'

export function useRoster() {
  const t = useT(), box = useBox(), { lang } = useHouse(), now = useNow(60_000), today = todayIn(box, now), every = useAll('talent'), bookings = useAll('booking')
  const [line, setLine] = useState(''), [chosen, setChosen] = useState<string[]>([])
  const all = useMemo(() => rosterOf(every, lang), [every, lang]), wishes = useMemo(() => readWishes(line, today), [line, today]), found = useMemo(() => find(all, wishes, bookings, now), [all, wishes, bookings, now]), span = wishes.find((one) => one.is === 'free')
  const say = (one: Wish) => (one.is === 'free' ? `${t.free} ${spanWords(one.span, lang)}` : one.words.trim()), pick = (id: string) => setChosen((was) => (was.includes(id) ? was.filter((one) => one !== id) : [...was, id]))
  const w = useRosterWords(), { toast } = useToast(), me = box.one('person', box.me)
  const [only, filter] = useState(false), [dates, setDates] = useState<Span>(), [holding, setHolding] = useState('')
  const days = dates ?? (span?.is === 'free' ? span.span : { from: today, until: today })
  const valid = goodSpan(days) && days.from >= today
  const choices = (matches: typeof found.all) => matches.map(({ talent: one, lacks }) => ({
    id: one.id, one, info: availability(one, days, bookings, now, today), lacks: lacks[0] && put(t.lacks, say(lacks[0])),
  }))
  const rows = choices(found.all).sort((a, b) => Number(b.info.free) - Number(a.info.free)), free = rows.filter(row => row.info.free), shown = only ? free : rows
  const near = only ? [] : choices(found.near)
  const [view, setView] = useState<ThingSize>('card'), [id, focusOn] = useState(''), [selecting, select] = useState(false)
  const focus = [...shown, ...near].some(row => row.id === id) ? id : shown[0]?.id ?? near[0]?.id ?? ''
  function resize(key: string, next: ThingSize) {
    focusOn(key)
    setView(next)
  }
  function search(value: string) {
    setLine(value)
    if (readWishes(value, today).some(it => it.is === 'free')) setDates(undefined)
  }
  function choose(from: string, until: string) {
    if (span) setLine(wishes.filter(it => it.is !== 'free').map(it => it.words).join(', '))
    setDates({ from, until })
  }
  const actions = { today, now, view, focus, resize, selecting, span: days, chosen, pick, hold: me && !me.left && !me.talent && me.access !== 'guest' ? setHolding : undefined }
  const done = (made?: Booking) => {
    setHolding('')
    if (!made) return
    const until = Date.now() + UNDO_MS
    toast({ type: 'success', title: put(w.held, box.one('talent', made.talent)!.stage), description: spanWords(made, lang), duration: UNDO_MS,
      action: { label: w.undo, onClick: () => {
        const current = box.one('booking', made.id)
        if (canUndoHold(current, made, box.me, until, Date.now())) callOff(box, current)
      } } })
  }
  return { t, w, box, today, lang, line, search, chosen, setChosen, days, valid, only, filter, holding, done, actions, select, selecting, view, setView, choose, free, wishes, say, shown, near, count: (wish: Wish) => find(all, [wish], bookings, now).all.length, empty: !every.length }
}
