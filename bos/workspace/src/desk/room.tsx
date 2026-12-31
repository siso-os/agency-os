// uihub: siso:bos-my-desk
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { Archive, Check, Coffee, StickyNote, X } from 'lucide-react'
import { paper } from './paper.ts'
import { partsOf, to } from '../base/words.ts'
import { useLive } from '../live/live.ts'
import { TeaButton } from '../live/round.tsx'
import { Office } from './office.tsx'
import { kitchen, useDesk, useAward, useOffice, useSeat } from './use-desk.ts'
import type { Person, Thanks } from '../base/model.ts'
import { Art } from './art.tsx'
import { type Gift } from './gifts.ts'
import { defaults, initial, keys, type Piece } from './layout.ts'
import { LiftOut, TurningTrophy, TrophyArt, ClaySpot } from '../base/art.tsx'
import { type Trophy } from '../wins/trophies.ts'
import { Stage } from './stage.tsx'
import { useT } from './words.ts'
import './room.css'

type Panel = 'drawer' | 'compose' | 'thanks' | 'trophy' | Gift
export default function Room({ person: entry, close }: { person: Person; close: (id: string) => void }) {
  const live = useLive()
  const [at, stand] = useState(() => {
    if (new URLSearchParams(location.hash.split('?')[1]).get('room') === 'kitchen') return kitchen.id
    const [page, id, view] = partsOf(location.hash)
    return page === 'people' && id && view === 'desk' ? id : entry.id
  })
  const { person, seat, neighbours } = useOffice(entry, at)
  const t = useT(), { mine, layout, present, note, gifts, people, save, leave } = useDesk(person)
  const { cards, starts, lit: awake } = useSeat(person)
  const [hand, carry] = useState<Gift>()
  const [packing, pack] = useState(false)
  const [award, setAward] = useState<{ item: Trophy; from: HTMLButtonElement }>()
  const room = useRef<HTMLElement>(null)
  const backTo = useRef<HTMLElement | null>(null)
  const [switched, light] = useState<boolean>(), [flipped, flip] = useState(false)
  const [panel, setPanel] = useState<Panel>(), [status, say] = useState(''), [text, write] = useState('')
  const [selected, select] = useState<string>()
  useEffect(() => {
    // The route takes the whole screen. Keep keyboard focus out of the covered app navigation.
    const root = document.getElementById('root'), previous = root?.inert
    if (root) root.inert = true
    room.current?.focus({ preventScroll: true })
    return () => { if (root) root.inert = !!previous }
  }, [])
  const lit = !starts && (switched ?? awake)
  function visit(next: Person) {
    if (panel) return
    light(undefined)
    stand(next.id)
    history.replaceState(history.state, '', next === kitchen ? to('people', entry.id, 'desk') + '?room=kitchen' : to('people', next.id, 'desk'))
    flip(false)
    say('')
  }
  function take(kind: Gift) {
    carry(kind)
    show(undefined)
    say('')
  }
  function show(next?: Panel) {
    if (next && document.activeElement instanceof HTMLElement) backTo.current = document.activeElement
    setPanel(next)
    if (!next) requestAnimationFrame(() => backTo.current?.focus({ preventScroll: true }))
  }
  function pick(card?: Thanks) {
    select(card?.id)
    show('thanks')
  }
  function press(id: Piece) {
    say('')
    if (id === 'lamp') light(!lit)
    else if (id === 'pot') pick()
    else if (id === 'frame') flip(value => !value)
    else if (id === 'note' || id === 'takeaway') show(id)
    else if (id === 'mug') mine ? live.showTea('mug') : say(t.hot)
    else if (id === 'dormouse') say(t.sleeping)
    else if (mine) show('drawer')
  }
  function send(kind: Gift) {
    if (mine || starts || (kind === 'note' && !text.trim())) return
    leave(kind, text)
    carry(undefined)
    write('')
    show(undefined)
    say(t.sent)
  }
  function trophy(item: Trophy, from: HTMLButtonElement) {
    setAward({ item, from })
    show('trophy')
  }
  return createPortal(<section className="ds-room" style={paper} ref={room} tabIndex={-1} aria-label={seat === kitchen ? t.kitchen : person.name} onKeyDown={e => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    if (panel) show(undefined)
    else if (hand) carry(undefined)
    else close(person.id)
  }}>
    <div className="ds-inside">
      <div inert={!!panel}>
        <Office person={seat} neighbours={neighbours} visit={visit} close={() => close(person.id)}>
          <Stage layout={present} lit={lit} starts={starts} person={person} mine={mine} cards={cards} save={save} press={press} pick={pick} open={trophy} note={note?.text} flipped={flipped} />
        </Office>
        {(seat !== kitchen || hand) && <footer className="ds-tools">
          {hand ? <>
            <button type="button" disabled={seat === kitchen || mine || !!starts} onClick={() => send(hand)} className="ds-hand">
              <Art id={hand} owner={person.id} text={text} />{t.put}
            </button>
            <button type="button" aria-label={t.cancel} onClick={() => carry(undefined)}><X /></button>
          </> : <>
            {!starts && (mine ? <button type="button" onClick={() => show('drawer')}><Archive />{t.drawer}</button> :
              <button type="button" onClick={() => { pack(false); show('compose') }}><StickyNote />{t.write}</button>)}
            {neighbours.length > 1 && <button type="button" aria-label={t.carry} title={t.carry} onClick={() => { pack(true); show('compose') }}><Coffee /></button>}
            <TeaButton />
            <p role="status">{status || (mine && !starts && !person.desk && <>{t.move}<span>{t.keys}</span></>)}</p>
          </>}
        </footer>}
      </div>
      {panel && <div className="ds-overlay" onClick={e => { if (e.currentTarget === e.target) show(undefined) }}>
        <section className="ds-panel">
          <header><h3>{panel === 'compose' ? (packing ? t.carry : t.write) : t[panel]}</h3><button type="button" autoFocus onClick={() => show(undefined)} aria-label={t.back}><X /></button></header>
          {panel === 'trophy' && award && <Award {...award} />}
          {panel === 'drawer' && <><div className="ds-tray">{keys.filter(id => !['lamp','pot','mug','note','takeaway'].includes(id)).map(id =>
            <button key={id} type="button" aria-label={(layout[id] ? t.folded : t.add) + ' ' + t[id]} aria-pressed={!!layout[id]} onClick={() => {
              const next = { ...layout }
              if (next[id]) delete next[id]
              else next[id] = initial(id)
              save(next)
            }}><Art id={id} owner={person.id} photo={person.photo} cover={person.cover} />{layout[id] && <Check />}</button>)}</div>
            <button type="button" onClick={() => { save(defaults(person.id)); show(undefined) }}>{t.reset}</button></>}
          {panel === 'compose' && <form onSubmit={e => { e.preventDefault(); packing ? take('note') : send('note') }}>
            <textarea aria-label={t.write} maxLength={240} value={text} onChange={e => write(e.target.value)} />
            <p>{t.also}</p><footer><button type="button" onClick={() => packing ? take('takeaway') : send('takeaway')}><Coffee />{packing ? t.takeaway : t.coffee}</button><button type="submit" disabled={!text.trim()}>{packing ? t.take : t.send}</button></footer>
          </form>}
          {panel === 'thanks' && <><p>{t.leaf}</p>{cards.slice().reverse().filter(card => !selected || card.id === selected).map(card => <blockquote key={card.id}>{card.words}<b>{people.get(card.by)?.name}</b></blockquote>)}</>}
          {(panel === 'note' || panel === 'takeaway') && gifts.filter(g => g.kind === panel).map(g => <blockquote key={g.message.id}>{g.text || t.takeaway}<b>{people.get(g.message.by)?.name}</b></blockquote>)}
        </section>
      </div>}
    </div>
  </section>, document.body)
}

function Award({ item, from }: { item: Trophy; from: HTMLButtonElement }) {
  const t = useT(), { name, label } = useAward(item)
  return <div className="ds-award" data-finish={item.finish}>
    <LiftOut from={from}>
      <TurningTrophy name={item.kind.art} label={label.name + '. ' + label.why} cut={{ front: label.name, back: [item.at!, label.why, name] }}
        turn={t.turn} back={t.front} still={<TrophyArt got thing={item.kind.art} art={<ClaySpot name={item.kind.art} tier={item.finish} size={208} />} />} />
    </LiftOut>
    <h3>{label.name}</h3><p>{label.dry}</p>
  </div>
}
