// uihub: siso:agency-os
import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { Face, useMedia } from '@siso-blocks/bos'
import { useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { feed, release } from './stroke.ts'
import './punch.css'

const useT = words(
  { day: 'Day', in: 'In', out: 'Out', total: 'Hours', start: 'Start the clock', stop: 'Stop', today: 'Today', elapsed: 'Elapsed', card: 'Time card' },
  { day: 'Ngày', in: 'Vào', out: 'Ra', total: 'Giờ', start: 'Bắt đầu tính giờ', stop: 'Dừng', today: 'Hôm nay', elapsed: 'Đã làm', card: 'Thẻ giờ' },
)
export default function Machine({
  children,
  running,
  timer,
  seconds,
  punch,
  seal,
  week,
  auto = false,
}: {
  children: ReactNode
  running: boolean
  timer: string
  seconds?: string
  punch: () => void
  seal?: string
  week: string
  auto?: boolean
}) {
  const me = useMe(),
    t = useT(),
    still = useMedia('(prefers-reduced-motion: reduce)')
  const sheet = useRef<HTMLDivElement>(null),
    pointer = useRef<{ id: number; x: number; y: number } | undefined>(undefined),
    busy = useRef(false)
  const [state, phase] = useState('rest')
  const timers = useRef<number[]>([])
  function later(ms: number, f: () => void) {
    timers.current.push(window.setTimeout(f, ms))
  }
  function stroke() {
    if (busy.current) return
    busy.current = true
    const reset = () => {
      busy.current = false
      phase('rest')
      timers.current = []
    }
    if (still) {
      punch()
      later(300, reset)
      return
    }
    phase('feed')
    const line = sheet.current!.querySelector('[data-today]')?.getBoundingClientRect()
    const bottom = sheet.current!.offsetHeight
    const distance = line ? bottom - (line.bottom - sheet.current!.getBoundingClientRect().top) + 6 : 96
    sheet.current!.style.setProperty('--push', Math.round(distance) + 'px')
    later(222, () => {
      phase('hit')
      punch()
    })
    later(330, () => {
      phase('spring')
      sheet.current!.style.removeProperty('--push')
    })
    later(820, reset)
  }
  useEffect(() => {
    if (auto) stroke()
    return () => {
      timers.current.forEach(clearTimeout)
      busy.current = false
    }
  }, [])
  function down(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0 || busy.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    phase('press')
  }
  function move(e: PointerEvent<HTMLElement>) {
    const from = pointer.current
    if (!from || from.id !== e.pointerId || still) return
    sheet.current!.style.setProperty('--push', feed(e.clientY - from.y) + 'px')
  }
  function up(e: PointerEvent<HTMLElement>) {
    const from = pointer.current
    if (!from || from.id !== e.pointerId) return
    pointer.current = undefined
    if (e.type === 'pointerup' && release(e.clientY - from.y, e.clientX - from.x) !== 'return') stroke()
    else {
      phase('rest')
      sheet.current!.style.removeProperty('--push')
    }
  }
  const grip = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up }
  const label = running ? t.stop : t.start
  return (
    <div className="pc-machine" data-phase={state} data-in={running || undefined}>
      <div className="pc-slot">
        <div ref={sheet} className="pc-card">
          <div className="pc-owner" {...grip}>
            <Face name={me.name} src={me.photo} size={40} />
            <div>
              <small>{t.card}</small>
              <b>{me.name}</b>
            </div>
            <span>{week}</span>
          </div>
          <div className="pc-head">
            <span>{t.day}</span>
            <span>{t.in}</span>
            <span>{t.out}</span>
            <span>{t.total}</span>
          </div>
          {children}
          {seal && <strong className="pc-seal">{seal}</strong>}
          <div className="pc-grip" {...grip} aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </div>
      </div>
      <div className="pc-box">
        <i className="pc-screw" aria-hidden="true" />
        <i className="pc-screw" aria-hidden="true" />
        <div className="pc-dial">
          <small>{running ? t.elapsed : t.today}</small>
          <span role="timer">
            {timer}
            {seconds && <sup>{seconds}</sup>}
          </span>
        </div>
        <button
          type="button"
          className="pc-trigger ws-clock-do"
          {...grip}
          onClick={(e) => {
            if (!e.detail) stroke()
          }}
        >
          {label}
        </button>
        <div className="pc-mouse" aria-hidden="true" />
      </div>
    </div>
  )
}
