// origin: siso build. The board: a column for each state, late ones first, one press to a piece. On a desk a card is carried to the next column; what the
// money or the customer does not allow yet is said, and the piece stands where it was. On a phone one column stands at a time.
import { useState } from 'react'
import { UserRoundX } from 'lucide-react'
import { Button, SearchInput, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { usePhone } from '@siso-blocks/bos/desk'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Top } from '../base/list.tsx'
import type { Commission, CommissionState } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { numbered } from '../till/said.ts'
import { columnsOf, isLate, type Look } from './board.ts'
import { isOpen, step, toChange } from './piece.ts'
import { Look as Picture, Paid } from './parts.tsx'
import { noSays, stateSays, useT } from './say.ts'
import type { Pieces } from './use.ts'

export function Card({ one, pieces, big }: { one: Commission; pieces: Pieces; big?: boolean }) {
  const t = useT(), late = isLate(one, pieces.today), left = toChange(one).length, on = one.day ?? one.wants
  return (
    <a className="ws-bsp-card" href={to('bespoke', one.id)} data-big={big || undefined} draggable onDragStart={(event) => { event.dataTransfer.setData('text/plain', one.id); event.dataTransfer.effectAllowed = 'move' }}>
      <Picture one={one} className="ws-bsp-shot" />
      <span className="ws-bsp-said"><b>{one.title}</b><span>{one.who}</span>{one.pics?.length || one.tries.length ? null : <q>{one.words}</q>}</span>
      <span className="ws-bsp-foot">{on ? <time dateTime={on} data-late={late || undefined}>{late ? fill(t.dueLate, { d: day(on) }) : day(on)}</time> : <span>{t.noDay}</span>}{left ? <em>{left === 1 ? t.change1 : fill(t.changeN, { n: left })}</em> : null}{one.maker ? <Faces ids={[one.maker]} size={22} /> : null}</span>
      <Paid money={pieces.money.get(one.id)} />
    </a>
  )
}
export function Board({ pieces, look, setLook }: { pieces: Pieces; look: Look; setLook: (next: Look) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), phone = usePhone(), { toast } = useToast(), [at, setAt] = useState<CommissionState>(), [over, setOver] = useState<CommissionState>(), { all, today } = pieces
  const open = all.filter(isOpen), columns = columnsOf(all, look), makers = [...new Set(open.flatMap((one) => one.maker ?? []))].sort((a, z) => (people.get(a)?.name ?? '').localeCompare(people.get(z)?.name ?? '')), late = open.filter((one) => isLate(one, today)).length, count = (state: CommissionState) => open.filter((one) => one.state === state).length
  if (!open.length) return <Nothing under scene="workshop-bench" title={t.noPieces} line={t.noPiecesLine}><Button onClick={() => go('bespoke', 'new')}>{t.newWish}</Button></Nothing>
  const shown = at ?? columns.find((one) => one.all.length)?.state ?? 'asked', any = columns.some((one) => one.all.length)
  // What a step still needs is asked on its page, where the button for it stands.
  const drop = (id: string, state: CommissionState) => { setOver(undefined); const one = box.one('commission', id); if (!one || one.state === state) return; if (one.state === 'asked' && state === 'agreed') return go('bespoke', id); const stop = step(box, id, state); if (stop) toast({ type: 'error', title: one.title, description: noSays(lang, stop) }) }
  const part = (id: string, sum: number, says: string, tone: 'crit' | 'warn' | 'ok' | 'action') => ({ id, sum, shown: numbered(sum), says, tone })
  return (
    <div className="ws-bsp-page">
      <Top apart figure={numbered(open.length)} says={open.length === 1 ? t.inHandOne : t.inHand} parts={[part('late', late, t.late, 'crit'), part('asked', count('asked'), t.wishes, 'warn'), part('check', count('check'), t.looks, 'action'), part('ready', count('ready'), t.readyNow, 'ok')]} />
      <div className="ws-bsp-tools">
        <SearchInput value={look.words ?? ''} onValueChange={(words) => setLook({ ...look, words })} label={t.find} placeholder={t.find} />
        <div role="group" aria-label={t.maker} className="ws-bsp-makers">
          {makers.map((id) => <button key={id} type="button" aria-pressed={look.maker === id} onClick={() => setLook({ ...look, maker: look.maker === id ? undefined : id })}><Faces ids={[id]} size={24} /><span>{called(people.get(id))}</span></button>)}
          {open.some((one) => !one.maker) ? <button type="button" aria-pressed={look.maker === '-'} onClick={() => setLook({ ...look, maker: look.maker === '-' ? undefined : '-' })}><UserRoundX aria-hidden="true" /><span>{t.nobody}</span></button> : null}
        </div>
      </div>
      {!any ? <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => setLook({})}>{t.clear}</Button>} /> : <>
        {phone ? <div className="ws-bsp-pick" role="group" aria-label={t.board}>{columns.map((one) => <button key={one.state} type="button" aria-pressed={one.state === shown} onClick={() => setAt(one.state)}>{stateSays(lang, one.state).label} <b>{numbered(one.all.length)}</b></button>)}</div> : null}
        <div className="ws-bsp-board">{columns.filter((one) => !phone || one.state === shown).map((one) => (
          <section key={one.state} aria-label={stateSays(lang, one.state).label} data-over={over === one.state || undefined} onDragOver={(event) => { event.preventDefault(); if (over !== one.state) setOver(one.state) }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined) }} onDrop={(event) => { event.preventDefault(); drop(event.dataTransfer.getData('text/plain'), one.state) }}>
            {phone ? null : <h2>{stateSays(lang, one.state).label}<b>{numbered(one.all.length)}</b></h2>}
            {one.all.length ? one.all.map((each) => <Card key={each.id} one={each} pieces={pieces} />) : <p className="ws-none">{t.emptyCol}</p>}
          </section>))}</div>
      </>}
    </div>
  )
}
