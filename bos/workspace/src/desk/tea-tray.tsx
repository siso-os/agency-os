// uihub: siso:bos-office-tea
import { Dialog, DialogContent, DialogTitle } from '@siso-blocks/bos/ui'
import { useEffect, useRef, useState } from 'react'
import { called } from '../base/called.ts'
import { pour } from './pour.ts'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTray } from './use-tea.ts'
import { Kettle } from '../live/round.tsx'
import { Art } from './art.tsx'
import { paper } from './paper.ts'
import './tea.css'

export default function Tray({ panel }: { panel?: 'mug' | 'tray' }) {
  const { me, people, t, round, how, edit, failed, visible, close, act, save } = useTray(panel)
  const board = useRef<HTMLDivElement>(null), [pouring, setPouring] = useState(false)
  const finish = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => finish.current?.(), [])
  function serve() {
    if (finish.current) return finish.current()
    if (!board.current) return
    setPouring(true)
    const stop = pour(board.current, () => finish.current?.())
    finish.current = () => {
      finish.current = undefined
      stop()
      setPouring(false)
      void act('ready')
    }
  }
  if (!panel) return visible && round?.ready && me.id !== round.host ? createPortal(<div role="status" className="tr-back" style={paper}>
    <Art id="mug" owner={me.id} />{t.back}</div>, document.body) : null
  const maker = round?.host === me.id
  const cups = round?.cups ?? (round?.joined ? [{ who: me.id, how }] : [])
  const title = panel === 'mug' ? t.how : !round ? t.start : round.ready ? t.back : maker ? t[round.drink] :
    [called(people.get(round.host)), t.preparing, t[round.drink].toLocaleLowerCase()].join(' ')
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent showCloseButton={false} className="tr-panel" style={paper}>
      <header><DialogTitle>{title}</DialogTitle><button type="button" aria-label={t.close} onClick={close}><X /></button></header>
      {panel === 'mug' ? <form onSubmit={e => { e.preventDefault(); save() }}>
        <Art id="mug" owner={me.id} />
        <input aria-label={t.how} value={how} placeholder={t.example} maxLength={48} onChange={e => edit(e.target.value)} />
        <button type="submit">{t.save}</button></form> : <>
        <div className="tr-board" ref={board} data-pouring={pouring}>
          <Kettle />
          {round && cups.map(({ who, how }) => <div className="tr-order" key={who}>
            <span className="tr-steam" aria-hidden /><Art id="mug" owner={who} /><b>{called(people.get(who))}</b>{how && <small>{how}</small>}
          </div>)}
        </div>
        <footer>
          {!round ? <><button type="button" onClick={() => void act('tea')}>{t.tea}</button><button type="button" onClick={() => void act('coffee')}>{t.coffee}</button></> :
            round.ready ? null : maker ? <><button type="button" disabled={pouring} onClick={() => void act('cancel')}>{t.cancel}</button>
              <button type="button" onClick={serve}>{pouring ? t.skip : t.ready}</button></> :
              round.joined ? <p>{t.waiting}</p> : <button type="button" onClick={() => void act('join')}>{t.joining}</button>}
        </footer>
      </>}
      {failed && <p role="status">{t.unavailable}</p>}
      </DialogContent>
  </Dialog>
}
