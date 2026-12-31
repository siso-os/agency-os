// origin: siso build. Other shops that sell our goods: which, what each gets, and what it sees of them right now.
import { useMemo, useState } from 'react'
import { Copy, Eye, FileSpreadsheet, Pencil, Plus, RotateCcw, Store, Trash2 } from 'lucide-react'
import { Button, Field, Input, StateNotice, Switch, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { MoreMenu, PickOne, Sheet } from '@siso-blocks/bos/desk'
import { Channel } from '../shop-desk/channel.tsx'
import { isOwner } from '../base/line.ts'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { newId, type Stall } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { readNumber } from '../base/number.ts'
import { since } from '../calls/say.ts'
import { minor } from '../money/sums.ts'
import { newKey } from '../doors/keys.ts'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { shopTables } from '../goods/list.ts'
import { BUFFER, MOST_BUFFER, offersFor } from './stalls.ts'
import { useStallsT } from './stalls-words.ts'
import { useMayShape } from '../goods/use.ts'
import { useOutways } from '../goods/use-outways.ts'
import './stalls.css'

export default function Stalls() {
  const owner = isOwner(useMe())
  const box = useBox(), t = useStallsT(), { lang } = useHouse(), all = [...useAll('stall')].sort((a, z) => a.at - z.at), shape = useMayShape(), may = shopTables(box).some(shape), now = useNow(60_000), { toast } = useToast(), [open, setOpen] = useState<Stall | 'new'>(), [seen, setSeen] = useState<string>(), rows = useAll('row'), trips = useAll('trip')
  const offers = useMemo(() => new Map(all.map((one) => [one.id, offersFor(box, one)])), [box, rows, trips, all.map((one) => `${one.id} ${one.price} ${one.keep}`).join()]), out = new Set(all.filter((one) => one.on).flatMap((one) => offers.get(one.id)!.map((each) => each.id))), see = all.find((one) => one.id === seen), sees = see ? [...offers.get(see.id)!].sort((a, z) => (z.n ?? Infinity) === (a.n ?? Infinity) ? 0 : (z.n ?? Infinity) - (a.n ?? Infinity)) : [], ways = useOutways()
  const copy = async (one: Stall, kind: 'json' | 'csv') => { try { await navigator.clipboard.writeText(`${location.origin}/out/${one.key}.${kind}`); toast({ type: 'success', title: t.copied }) } catch { toast({ type: 'error', title: t.notCopied }) } }
  const back = { label: t.undo, onClick: () => { box.undo() } }
  return (
    <div className="ws-sheet gd-page">
      <Bar title={t.title} say={t.more} back={{ at: ['goods'], label: t.back }} act={may ? { label: t.add, icon: <Plus aria-hidden="true" />, run: () => setOpen('new') } : undefined} />
      {all.length ? <>
        <Top figure={formatNumber(out.size)} says={out.size ? t.says : t.off} />
        <ul className="gk-list">{all.map((one) => <li key={one.id}>
          <button type="button" onClick={() => setSeen(one.id)}><b>{one.name}</b><small>{[one.way === 'feed' ? t.feed : ways.find((way) => way.id === one.way)?.name[lang === 'vi' ? 1 : 0] ?? one.way, fill(t.held, { n: formatNumber(one.keep) }), one.way === 'feed' ? (one.read ? fill(t.read, { day: since(one.read, now, lang) }) : t.never) : one.went ? fill(t.went, { n: formatNumber(one.went.n), day: since(one.went.at, now, lang) }) : ''].filter(Boolean).join(' · ')}{one.went?.wrong ? <> · <em>{fill(t.wrong, { n: formatNumber(one.went.wrong) })}</em></> : null}</small></button>
          <Switch label={<span className="sr-only">{`${t.on}: ${one.name}`}</span>} checked={one.on} disabled={!may || (one.way !== 'feed' && !owner)} onCheckedChange={(on: boolean) => one.way !== 'feed' && on ? setSeen(one.id) : box.patch('stall', one.id, { on })} />
          <MoreMenu label={`${t.more}: ${one.name}`} items={[{ id: 'see', label: t.see, icon: <Eye aria-hidden="true" />, onSelect: () => setSeen(one.id) }, ...(one.way === 'feed' ? [{ id: 'json', label: t.json, icon: <Copy aria-hidden="true" />, onSelect: () => void copy(one, 'json') }, { id: 'csv', label: t.csv, icon: <FileSpreadsheet aria-hidden="true" />, onSelect: () => void copy(one, 'csv') }] : []), ...(may && (one.way === 'feed' || owner) && (one.way === 'feed' || !one.on) ? [{ id: 'edit', label: t.edit, icon: <Pencil aria-hidden="true" />, onSelect: () => setOpen(one), separated: true }, ...(one.way === 'feed' ? [{ id: 'renew', label: t.renew, icon: <RotateCcw aria-hidden="true" />, onSelect: () => { box.patch('stall', one.id, { key: newKey() }); toast({ type: 'success', title: t.renewed, action: back }) } }] : []), { id: 'drop', label: t.drop, icon: <Trash2 aria-hidden="true" />, onSelect: () => { box.drop('stall', one.id); toast({ type: 'success', title: t.dropped, action: back }) } }] : [])]} />
        </li>)}</ul>
      </> : <Nothing scene="market-stall" title={t.none} line={t.noneLine}>{may ? <Button onClick={() => setOpen('new')}><Store aria-hidden="true" />{t.add}</Button> : null}</Nothing>}
      <Sheet open={!!open} onClose={() => setOpen(undefined)} title={open === 'new' ? t.add : t.edit}>{open ? <Form key={open === 'new' ? 'new' : open.id} was={open === 'new' ? undefined : open} ways={owner ? ways : []} onDone={() => setOpen(undefined)} /> : null}</Sheet>
      <Sheet open={!!see} onClose={() => setSeen(undefined)} title={see?.name ?? ''} description={t.see}>{see && <Channel key={see.id} stall={see} />}{see ? sees.length ? <><ul className="gk-see">{sees.slice(0, 40).map((one) => <li key={one.id}><span>{one.name}</span><b>{minor(one.cents, one.currency, undefined, true)}</b><small>{one.n === null ? t.uncounted : one.n === 0 ? t.sold_out : `${formatNumber(one.n)} ${t.left}`}</small></li>)}</ul>{sees.length > 40 ? <p>{fill(t.and, { n: formatNumber(sees.length - 40) })}</p> : null}</> : <StateNotice kind="empty" title={t.empty} /> : null}</Sheet>
    </div>
  )
}
function Form({ was, ways, onDone }: { was?: Stall; ways: { id: string; name: [string, string] }[]; onDone: () => void }) {
  const box = useBox(), t = useStallsT(), { lang } = useHouse(), prices = [...new Map(shopTables(box).flatMap((one) => one.sell!.channels ?? []).map((one) => [one.id, one.name])).entries()], [name, setName] = useState(was?.name ?? ''), [way, setWay] = useState(was?.way ?? 'feed'), [keep, setKeep] = useState(String(was?.keep ?? BUFFER)), [price, setPrice] = useState(was?.price ?? ''), [tried, setTried] = useState(false)
  const n = keep.trim() ? readNumber(keep) : NaN, badKeep = !Number.isInteger(n) || n < 0 || n > MOST_BUFFER, wrong = !name.trim() ? t.no_name : badKeep ? fill(t.no_keep, { n: formatNumber(MOST_BUFFER) }) : ''
  const save = () => {
    if (wrong) { setTried(true); return }
    const part = { name: name.trim().slice(0, 80), way, keep: n, price: price || undefined }
    if (was) box.patch('stall', was.id, part); else box.put('stall', { id: newId(), key: newKey(), on: way === 'feed', by: box.me, at: Date.now(), ...part }); onDone()
  }
  return (
    <form className="gk-form" noValidate onSubmit={(event) => { event.preventDefault(); save() }}>
      <Field label={t.name}>{(own) => <Input {...own} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
      {!was && ways.length ? <PickOne label={t.way} showLabel value={way} onChange={setWay} options={[{ value: 'feed', label: t.feed }, ...ways.map((one) => ({ value: one.id, label: one.name[lang === 'vi' ? 1 : 0] }))]} /> : null}
      {prices.length ? <PickOne label={t.price} showLabel value={price} onChange={setPrice} empty={t.counter} options={prices.map(([value, label]) => ({ value, label }))} /> : null}
      <Field label={t.keep} help={t.keepLine}>{(own) => <Input {...own} inputMode="numeric" value={keep} onChange={(event) => setKeep(event.target.value)} />}</Field>
      {tried && wrong ? <p role="alert">{wrong}</p> : null}
      <Button type="submit">{t.save}</Button>
    </form>
  )
}
