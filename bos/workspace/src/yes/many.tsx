// origin: siso build. Several answers in one go: a row for each question with its yes or no and its reason, and afterwards what became of each.
import { useState } from 'react'
import { Button, Input, SegmentedControl } from '@siso-blocks/bos/ui'
import { Check } from 'lucide-react'
import { useBox, usePeople } from '../base/box.ts'
import { fill } from '../profit/say.ts'
import { isGone } from './gate.ts'
import { useMany } from './many-say.ts'
import type { Fate, Say } from './many.ts'
import type { Item } from './queue.ts'
import './many.css'

const useSays = () => { const w = useMany(), people = usePeople(); return (fate: Fate) => (fate.is === 'before' ? (fate.yes === undefined || !fate.by ? w.before : fill(fate.yes ? w.beforeYes : w.beforeNo, { who: people.get(fate.by)?.name ?? '?' })) : w[`f_${fate.is}`]) }
export function Many({ items, start, onSend, onClose }: { items: Item[]; start: 'yes' | 'no'; onSend: (all: Say[]) => Promise<Map<string, Fate>>; onClose: () => void }) {
  const box = useBox(), w = useMany(), says = useSays(), [all, setAll] = useState(() => items.map((item): Say => ({ item, say: start, why: '' }))), [fates, setFates] = useState<Map<string, Fate>>(), [sends, setSends] = useState(false)
  const set = (id: string, part: Partial<Say>) => setAll(all.map((one) => (one.item.id === id ? { ...one, ...part } : one))), gone = (one: Say) => !!one.item.deed && isGone(box, one.item.deed), wants = all.filter((one) => one.say === 'no' && !gone(one) && (one.item.deed || one.item.refuse)), first = wants.find((one) => one.why?.trim())?.why ?? ''
  const send = async () => { setSends(true); const out = await onSend(all); setFates(out); setSends(false) }
  return (
    <form className="ym-form" onSubmit={(event) => { event.preventDefault(); if (fates) onClose(); else void send() }}>
      <ul aria-live="polite">{all.map((one) => { const { item, say, why } = one, fate = fates?.get(item.id), takes = !!item.deed || (say === 'no' && !!item.refuse); return <li key={item.id}>
        <span><b>{item.words}</b>{item.line ? <small>{item.line}</small> : null}</span>
        {fate ? <p data-is={fate.is}>{fate.is === 'went' || fate.is === 'closed' ? <Check aria-hidden="true" /> : null}{says(fate)}</p>
          : gone(one) ? <p>{w.goneLine}</p>
            : <><SegmentedControl label={item.words} value={say} onValueChange={(to) => set(item.id, { say: to as Say['say'] })} options={[{ value: 'yes', label: w.yes }, { value: 'no', label: w.no }]} />{takes ? <Input value={why} required={say === 'no'} maxLength={300} aria-label={`${say === 'no' ? w.why : w.word}: ${item.words}`} placeholder={say === 'no' ? w.why : w.word} onChange={(event) => set(item.id, { why: event.target.value })} /> : null}</>}
      </li> })}</ul>
      {!fates && wants.length > 1 && first ? <button type="button" className="ws-quiet" onClick={() => setAll(all.map((one) => (wants.includes(one) ? { ...one, why: first } : one)))}>{w.same}</button> : null}
      <footer className="ds-foot" data-stick="">{fates ? <Button type="submit">{w.done}</Button> : <Button type="submit" disabled={sends || wants.some((one) => !one.why?.trim())}>{all.length === 1 ? w.send1 : fill(w.send, { n: all.length })}</Button>}</footer>
    </form>
  )
}
