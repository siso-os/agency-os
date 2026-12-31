// origin: siso build. The roster: everybody in large pictures with the one thing to know today. Say what you need in plain words, several wishes at once;
// whoever is one wish short still stands there, and which one it is.
import { useState, type ReactNode } from 'react'
import { Check, Rows3, LayoutGrid, Maximize2, Plus, Send, X } from 'lucide-react'
import { Button, SearchInput, DateRangeField, Live, formatNumber } from '@siso-blocks/bos/ui'
import { useRoster } from './use-roster.ts'
import { RowMenu, usePhone } from '@siso-blocks/bos/desk'
import { dayAt, dayKey } from '../fields/values.ts'
import { dayAfter } from '../base/clock.ts'
import { useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { newTalent } from './acts.ts'
import { Holding } from './holding.tsx'
import { RosterRecords } from './roster-records.tsx'
import './roster.css'
import { MakeList } from './lists.tsx'
import { Act, Line, parted, Portrait } from './parts.tsx'
import { dayWords, put, useT } from './say.ts'

export function Roster({ nav }: { nav: ReactNode }) {
  const { t, w, box, today, lang, line, search, chosen, setChosen, days, valid, only, filter, holding, done, actions, select, selecting, view, setView, choose, free, wishes, say, shown, near, count, empty } = useRoster()
  const [adding, setAdding] = useState(false), [making, setMaking] = useState(false)
  const phone = usePhone(), current = days.from === today && days.until === today
  const single = (day: string) => ({ start: new Date(dayAt(day)), end: new Date(dayAt(day)) })
  const add = adding ? <AddTalent onDone={() => setAdding(false)} /> : null
  if (empty) return <div className="ws-sheet tal">{add}<Nothing scene="stage-before-show" title={t.empty} line={t.emptyLine}><Button onClick={() => setAdding(true)}>{t.add}</Button></Nothing></div>
  return (
    <div className="ws-sheet tal">
      <Head title={t.title}>{nav}<Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => setAdding(true)} /></Head>
      <div className="tal-when-free">
        <div className="tal-count">
          <button type="button" aria-pressed={only} title={only ? w.everyone : w.only} onClick={() => filter(!only)}><Live>{formatNumber(free.length)}</Live> {t.free.toLocaleLowerCase(lang)}</button>
          <DateRangeField label={w.dates} minDate={single(today).start} value={current ? null : { start: new Date(dayAt(days.from)), end: new Date(dayAt(days.until)) }}
            placeholder={t.today.toLocaleLowerCase(lang)} presets={[{ label: t.today, range: () => single(today) }, { label: w.tomorrow, range: () => single(dayAfter(today)) }]}
            onChange={({ start, end }) => choose(dayKey(start.getTime()), dayKey(end.getTime()))} />
        </div>
        <div className="tal-wish">
          <SearchInput value={line} onValueChange={search} label={t.wishLabel} placeholder={phone ? w.search : t.wish} />
          <div className="tal-views">
            {([['row', w.rows, Rows3], ['card', w.cards, LayoutGrid], ['open', w.open, Maximize2]] as const).map(([size, label, Icon]) =>
              <Button key={size} size="icon" variant="ghost" aria-label={label} title={label} aria-pressed={view === size} onClick={() => setView(size)}><Icon aria-hidden="true" /></Button>)}
            <RowMenu label={w.more} items={[{ id: 'choose', label: selecting ? w.done : w.select, onSelect: () => { select(!selecting); if (selecting) setChosen([]) } }]} />
          </div>
          {wishes.length ? <ul aria-live="polite">{wishes.map((one, n) => <li key={n}><Check aria-hidden="true" />{say(one)}<small>{count(one)}</small></li>)}</ul> : null}
        </div>
      </div>
      {!valid ? <p role="status">{w.dates}</p> : shown.length ? <RosterRecords rows={shown} {...actions} /> : <p className="tal-none"><b>{t.none}</b>{t.noneLine}</p>}
      {valid && near.length ? <section className="tal-near"><h2>{t.near}<small>{t.nearLine}</small></h2><RosterRecords rows={near} {...actions} /></section> : null}
      {holding ? <Holding onlyFree talent={holding} {...days} onDone={done} /> : null}
      {chosen.length ? <div className="tal-chosen" role="region" aria-label={put(t.picked, chosen.length)}><span className="tal-stack">{chosen.slice(0, 5).map((id) => { const one = box.one('talent', id); return one ? <Portrait key={id} one={one} /> : null })}</span><b>{put(t.picked, chosen.length)}</b><Button variant="ghost" size="icon" aria-label={t.clear} onClick={() => setChosen([])}><X aria-hidden="true" /></Button><Button onClick={() => setMaking(true)}><Send aria-hidden="true" />{t.toClient}</Button></div> : null}
      {making ? <MakeList talents={chosen} days={valid ? days : undefined} onDone={(made) => { setMaking(false); if (made) { setChosen([]); go('talent', 'lists', made.id) } }} /> : null}
      {add}
    </div>
  )
}
function AddTalent({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), [stage, setStage] = useState(''), [craft, setCraft] = useState('')
  return <Act open onOpen={(open) => { if (!open) onDone() }} title={t.add} does={t.add} off={!stage.trim()} onDo={() => { const one = newTalent(box, stage, { craft: parted(craft) }); onDone(); go('talent', one.id) }}><Line wide autoFocus label={t.name} hint={t.nameHelp} value={stage} onChange={setStage} /><Line wide label={t.craft} placeholder={t.craftHelp} value={craft} onChange={setCraft} /></Act>
}
export const until = (day: string, lang: 'en' | 'vi') => dayWords(day, lang, { day: 'numeric', month: 'long' })
