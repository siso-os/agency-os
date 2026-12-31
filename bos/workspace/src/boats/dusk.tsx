// uihub: siso:agency-os
import { useEffect, useMemo, useRef } from 'react'
import { useMedia } from '@siso-blocks/bos'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { dayStart, words } from '../base/words.ts'
import { useHour } from '../base/sky/living.tsx'
import { worldOf } from '../base/sky/worlds.ts'
import { holidayOn } from '../time/holidays.ts'
import { dayKey } from '../fields/values.ts'
import { nextIn } from './leaving.ts'
import { daysOn, hm, minutesOf } from '../time/hours.ts'
import { useFleetWords, work } from './fleet.ts'
import { dayIn } from '../base/clock.ts'
import { prepare } from './moor.ts'
import { ShiftDialog } from '../punch/door.tsx'
import './dusk.css'

// Only the open workspace remembers having played the sequence. There is no
// new activity record, browser storage, or message sent to anyone.
const shown = new WeakMap<object, { who: string; day: number }>()
const useT = words(
  { night: 'Good night', see: 'See you', bye: 'See you tomorrow', one: 'thing finished', many: 'things finished', close: 'Close' },
  { night: 'Chúc ngủ ngon', see: 'Hẹn gặp lại', bye: 'Hẹn mai gặp lại', one: 'việc đã xong', many: 'việc đã xong', close: 'Đóng' },
)
export default function Dusk({ at, done }: { at: number; done: () => void }) {
  const box = useBox(),
    t = useT(),
    house = useHouse(),
    me = useMe(),
    { mix } = useHour(),
    fleet = useFinishedToday(at)
  const world = worldOf(house.ground),
    air = world.shore === undefined,
    plate = air ? world : worldOf('world:lake')
  const start = dayStart(at),
    minutes = minutesOf(
      box.all('shift').filter((s) => s.who === box.me),
      start,
      daysOn(start, 1),
      at,
    )
  const next = nextIn(
    at,
    box.all('duty').flatMap((d) => (!d.off && d.told?.who === box.me ? [d.told] : [])),
    me.work?.days ?? house.work?.days,
    (date) => box.all('leave').some((l) => l.state === 'yes' && l.who === box.me && !l.half && l.from <= dayKey(date) && dayKey(date) <= l.until),
    (date) => !!holidayOn(house.off?.country, dayKey(date)),
  )
  const bye = !next
    ? t.night
    : next === daysOn(start, 1)
      ? t.bye
      : t.see + ' ' + new Intl.DateTimeFormat(house.lang === 'vi' ? 'vi' : 'en', { weekday: 'long' }).format(next)
  const previous = useRef(shown.get(box)).current
  const repeated = previous?.who === box.me && previous.day === start
  const still = useMedia('(prefers-reduced-motion: reduce)') || repeated
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    title = useRef<HTMLSpanElement>(null),
    note = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let frame = 0,
      stopped = false,
      timeout: ReturnType<typeof setTimeout>
    const el = dialog.current!
    const end = (event?: Event) => {
      event?.preventDefault()
      event?.stopPropagation()
      if (stopped) return
      stopped = true
      done()
    }
    const near = ['night', 'dusk', 'predawn'].includes(mix.near) ? 'sunset' : mix.near
    document.addEventListener('keydown', end, true)
    prepare(plate.links[near], plate.links.dusk, air, fleet.slice(0, 7))
      .then((draw) => {
        if (stopped) return
        shown.set(box, { who: box.me, day: start })
        el.showModal()
        const begin = performance.now()
        function paint(now: number) {
          if (stopped) return
          draw(canvas.current!, title.current!, note.current!, still ? 7200 : now - begin)
          if (!still) frame = requestAnimationFrame(paint)
        }
        paint(begin)
        timeout = setTimeout(end, repeated ? 3200 : 7300)
      })
      .catch(() => end())
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
      document.removeEventListener('keydown', end, true)
      el.close()
    }
  }, [still])
  return (
    <ShiftDialog scene dialog={dialog} label={bye} closeLabel={t.close} dismiss={done}>
      <canvas ref={canvas} aria-hidden="true" />
      <span ref={title} className="ws-after-title" aria-hidden="true" />
      <div ref={note} className="ws-after-note">
        <strong>{bye}</strong>
        {fleet.length > 0 && (
          <span>
            {hm(minutes)} · {fleet.length} {fleet.length === 1 ? t.one : t.many}
          </span>
        )}
      </div>
    </ShiftDialog>
  )
}

// The closing scene freezes only the signed-in person's recorded work.
// It does not include a pending answer or the rest of Friday's fleet.
function useFinishedToday(at: number) {
  const box = useBox(),
    t = useFleetWords()
  return useMemo(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const day = dayIn(at, zone)
    return [...work(box, t, day, day, zone, at).values()].filter((b) => b.who === box.me && b.at <= at).sort((a, b) => a.at - b.at)
  }, [at, box, box.me, t.answer])
}
