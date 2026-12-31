// origin: siso build. The same pieces by stage: words and a figure over each column, a hairline between them, the still as the card. On a desk a piece is
// carried along; a phone shows one stage at a time.
import { useState } from 'react'
import { usePhone } from '@siso-blocks/bos/desk'
import type { Clip, ClipState } from '../base/model.ts'
import { to } from '../base/words.ts'
import { STATES, isWaitingOn } from './engine.ts'
import { Still } from './screen.tsx'
import { Stands } from './wall.tsx'
import { useT } from './words.ts'

export function Board({ clips, today, me, onMove }: { clips: Clip[]; today: string; me: string; onMove: (id: string, state: ClipState) => void }) {
  const t = useT(), phone = usePhone(), [over, setOver] = useState<ClipState>(), [picked, setPicked] = useState<ClipState>(), columns = STATES.map((state) => ({ state, all: clips.filter((one) => one.state === state).sort((a, z) => (a.due ?? '9').localeCompare(z.due ?? '9')) })), shown = picked ?? columns.find((one) => one.all.some((each) => isWaitingOn(each, me)))?.state ?? columns.find((one) => one.all.length)?.state ?? 'idea'
  return (
    <div className="ws-st-page">
      {phone ? <div className="ws-st-stages" role="group" aria-label={t.stages}>{columns.map((one) => <button key={one.state} type="button" aria-pressed={one.state === shown} onClick={() => setPicked(one.state)}>{t[`st_${one.state}`]} <b>{one.all.length}</b></button>)}</div> : null}
      <div className="ws-st-board">{columns.filter((one) => !phone || one.state === shown).map((one) => (
        <section key={one.state} aria-label={t[`st_${one.state}`]} data-over={over === one.state || undefined} onDragOver={(event) => { event.preventDefault(); if (over !== one.state) setOver(one.state) }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined) }} onDrop={(event) => { event.preventDefault(); setOver(undefined); const id = event.dataTransfer.getData('text/plain'); if (id) onMove(id, one.state) }}>
          {phone ? null : <h2>{t[`st_${one.state}`]}<b>{one.all.length}</b></h2>}
          {one.all.length ? one.all.map((each) => <a key={each.id} className="ws-st-card" href={to('studio', each.id)} draggable onDragStart={(event) => { event.dataTransfer.setData('text/plain', each.id); event.dataTransfer.effectAllowed = 'move' }}><Still clip={each} /><b>{each.title}</b><Stands clip={each} today={today} me={me} /></a>) : <p className="ws-none">{t.noneHere}</p>}
        </section>))}</div>
    </div>
  )
}
