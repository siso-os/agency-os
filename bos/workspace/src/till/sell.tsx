// origin: siso build. The counter: what is for sale by its picture, two dozen in sight on a desk, and
// beside them the basket behind one line. On a phone the basket is one tap away, in the bar at the foot. A tap adds one, the same tap again another.
import { ROW, useTillAction } from './use.ts'
import { useDeferredValue, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { ArrowLeft, ArrowRight, BellRing, Check, FolderClock, LockKeyhole, KeyRound, Minus, MonitorSmartphone, Pause, PencilLine, Plus, Receipt, Settings, ShoppingBag, Trash2, UserRound, Wallet, X } from 'lucide-react'
import { ScanMany, scanSound, useScanAnywhere } from '@siso-blocks/bos'
import { Drawer, MoreMenu, Tabs, usePhone, type MoreItem } from '@siso-blocks/bos/desk'
import { Button, formatNumber, Input, SearchInput, SegmentedControl, Select, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, useSaving } from '../base/box.ts'
import type { Drawer as Till, OrderLine, Tone } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { Two } from '../base/list.tsx'
import { Marked } from '../base/marked.tsx'
import { Do } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { fold, go } from '../base/words.ts'
import { Picture } from '../base/picture.tsx'
import { WaitSheet } from '../goods/wait.tsx'
import { useWaitT } from '../goods/wait-words.ts'
import { cents, major } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { inBoxes, useBoxT } from '../stock/box-say.ts'
import { goBy, packOf } from '../stock/boxes.ts'
import { hold, letGo } from './acts.ts'
import { along, ruleOf, saidWith } from './along.ts'
import { Ask, type Asked } from './ask.tsx'
import { add, change, isHeld, manyIn, round3, totalOf, type Basket } from './basket.ts'
import { FEW, useMore } from '../goods/use.ts'
import { listed } from './cuts.ts'
import { priceFor } from '../trade/terms.ts'
import { tillsOf } from './drawer.ts'
import { whatIs } from '../base/code.ts'
import { useNotOne } from '../base/code-words.ts'
import { tilesOf, commitCount, findCode, goodOfPiece, groupsOf, lineFor, mostOf, ONE_ONLY, type Good } from './goods.ts'
import { Cut } from './fold.tsx'
import { putIn } from './kept.ts'
import { useTillKeys } from './keys.ts'
import { stopSays } from '../order-rules/say.ts'
import { defaults } from '../order-rules/selling.ts'
import { usePos } from './pos-words.ts'
import { exact, fill, numbered, useT } from './said.ts'
import { useScreenWords } from './screen.tsx'
import { gramsOf } from './sum.tsx'
import { shelfSays } from '../after/say.ts'
import { Unsent } from './unsent.tsx'
import { fresh, setCounter, useCounter, useGoods, useHere, useKept, useMayCut } from './use.ts'
import './pos.css'

const ALL = '__all'
/** What the search reads of a product, made ready once: folding every name again at every letter is what made typing slow. */
const ready = new WeakMap<Good, string>()
const saysOf = (one: Good): string => { let said = ready.get(one); if (said === undefined) ready.set(one, said = fold(`${one.name} ${one.group} ${one.codes.join(' ')}`)); return said }
const GROUP_TONES: Tone[] = ['action', 'info', 'ok', 'warn', 'neutral']
export const howMany = (n: number, p: ReturnType<typeof usePos>) => (n === 1 ? p.one : fill(p.many, { n: numbered(n) }))

export function Sell({ drawer, see, busy }: { /** Nothing: it is not open yet, and the button that takes the money opens it first. */ drawer?: Till; see: 'goods' | 'basket'; /** A sheet lies over it and hears the scanner itself. */ busy: boolean }) {
  const box = useBox(), t = useT(), p = usePos(), w = useWaitT(), sw = useScreenWords(), [waits, setWaits] = useState(false), house = useHouse(), me = useMe(), goods = useGoods(), mayCut = useMayCut(), phone = usePhone(), { toast } = useToast(), [here, setHere] = useHere(), tills = tillsOf(house)
  const [{ basket }, turn] = useCounter(), [group, setGroup] = useState(''), [typed, setTyped] = useState(''), [asked, setAsked] = useState<Asked>(), said = useDeferredValue(typed), asks = !!said.trim(), held = useAll('order').filter((one) => isHeld(one) && one.by === box.me && !one.claim && one.id !== basket.id).length
  const groups = useMemo(() => groupsOf(goods), [goods]), groupTone = useMemo(() => { const map = new Map<string, Tone>(); groups.forEach((one, index) => map.set(one.name, one.tone && one.tone !== 'neutral' ? one.tone : GROUP_TONES[index % GROUP_TONES.length]!)); return map }, [groups]), shown = useMemo(() => { const words = fold(said).split(/\s+/).filter(Boolean); return goods.filter((one) => { if (!words.length) return !group || one.group === group; const all = saysOf(one); return words.every((word) => all.includes(word)) }) }, [goods, group, said])
  const tiles = useMemo(() => tilesOf(shown), [shown]), { to: most, end } = useMore<HTMLButtonElement>(tiles.length, `${group}/${said}`, 0, phone ? FEW : undefined), [family, setFamily] = useState<string>()
  const choices = tiles.find(one => one.options && one.variantFamily?.key === family)
  const pictured = useMemo(() => goods.some((one) => one.picture), [goods])
  const inside = useMemo(() => { const many = new Map<string, number>(); for (const one of basket.lines) if (one.stock) many.set(one.stock, (many.get(one.stock) ?? 0) + (Number.isInteger(one.count) ? one.count : 1)); return many }, [basket])
  const put = (line: OrderLine) => turn((was) => ({ ...was, basket: add(was.basket, line) }))
  const take = (good: Good, count?: number) => {
    if (good.options) { setFamily(good.variantFamily?.key); return }
    setFamily(undefined)
    if (good.price === undefined || (good.weighed && count === undefined)) { setAsked({ good, price: good.price === undefined, weight: good.weighed && count === undefined }); return }
    put(lineFor(good, count, priceFor(box, basket.row, good.id)))
  }
  const heardOf = (code: string) => { const one = goodOfPiece(box, code); return one ? { good: one, count: undefined } : findCode(goods, code, house.till?.scale) }
  const notOne = useNotOne(), hear = (code: string): string => {
    const found = heardOf(code)
    if (!found) { const heard = whatIs(goods, code), why = notOne(heard, code); if ('many' in heard) setTyped(code); scanSound(false); toast({ type: 'error', title: why }); throw new Error(why) } // two with one code stand there to be picked
    scanSound(true); take(found.good, found.count); return found.good.name
  }
  const heard = (code: string) => { try { hear(code) } catch { /* it is said */ } }
  useScanAnywhere(heard, { enabled: !asked && !choices && !waits && !busy, minLength: 4 }); useTillKeys()
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    const code = typed.trim()
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !code) return
    const found = heardOf(code)
    if (found) { scanSound(true); take(found.good, found.count); setTyped('') } else if (/^\d{6,}$/.test(code)) { heard(code); setTyped('') } else if (shown.length === 1) { take(shown[0]!); setTyped('') }
  }
  const more = <MoreMenu label={held ? fill(p.heldMany, { n: numbered(held) }) : undefined} items={[
    { id: 'held', label: p.held, icon: <FolderClock />, count: held, onSelect: () => go('till', 'held') },
    { id: 'sales', label: p.sales, icon: <Receipt />, onSelect: () => go('till', 'sales') },
    { id: 'wait', label: w.sheet, icon: <BellRing />, onSelect: () => setWaits(true) },
    isOwner(me) && { id: 'other', label: p.other, icon: <Plus />, onSelect: () => setAsked({ price: true, weight: false }) },
    drawer && { id: 'drawer', label: p.drawer, icon: <Wallet />, onSelect: () => go('till', 'drawer'), separated: true },
    { id: 'screen', label: sw.screen, icon: <MonitorSmartphone />, onSelect: () => go('till', 'screen') },
    drawer && { id: 'close', label: p.count_, icon: <LockKeyhole />, onSelect: () => go('till', 'drawer', 'count') },
    ...(phone && tills.length > 1 ? tills.map((one, n) => ({ id: `at-${n}`, label: one, ...(one === here ? { icon: <Check /> } : {}), onSelect: () => setHere(one), separated: !n })) : []),
    isOwner(me) && { id: 'setup', label: p.setup, icon: <Settings />, onSelect: () => go('till', 'setup'), separated: !drawer },
  ] satisfies (MoreItem | false | undefined)[]} />
  const open = drawer ? null : phone ? <Do icon={<KeyRound aria-hidden="true" />} label={p.openTill} onClick={() => go('till', 'open')} /> : <Button variant={basket.lines.length ? 'outline' : 'default'} onClick={() => go('till', 'open')}>{p.openTill}</Button>
  const which = tills.length > 1 ? <Select className="ws-pos-select" aria-label={p.which} value={here} onChange={(event) => setHere(event.target.value)}>{tills.map((one) => <option key={one}>{one}</option>)}</Select> : null
  const total = totalOf(basket).all, many = manyIn(basket.lines)
  return (
    <div className="ws-pos" data-see={see} data-bar={(basket.lines.length > 0 && see === 'goods') || undefined}>
      <Head title={p.title} act={phone ? <>{basket.lines.length ? null : open}{more}</> : null}>{phone ? null : <>{open}{more}</>}</Head>
      <WaitSheet open={waits} onClose={() => setWaits(false)} from="till" />
      <Unsent drawer={drawer} />
      <Drawer open={!!choices} onClose={() => setFamily(undefined)} title={choices?.name ?? ''} closeLabel={p.close}>
        <ul className="ws-pos-list">{choices?.options?.map(one => <li key={one.id}><Button variant="ghost" className={ROW} onClick={() => take(one)}><span><strong>{one.name.startsWith(choices.name + ', ') ? one.name.slice(choices.name.length + 2) : one.name}</strong><small>{[one.codes[0], one.left === undefined ? '' : fill(p.left, { n: numbered(one.left) })].filter(Boolean).join(' · ')}</small></span><span>{one.price === undefined ? p.noPrice : exact(one.price, house.currency)}</span></Button></li>)}</ul>
      </Drawer>
      <div className="ws-pos-both">
        <section className="ws-pos-goods" aria-label={p.products}>
          <div className="dk-tools ws-pos-find" role="group" aria-label={p.products}>
            <SearchInput label={p.search} aria-keyshortcuts="/" placeholder={phone ? p.searchPhone : p.search} value={typed} data-scan="" onValueChange={(to) => { setTyped(to); setGroup('') }} onKeyDown={key} />
            <ScanMany label={p.scan} title={t.scanTitle} onScan={hear} />{phone ? null : which}
          </div>
          <div className="ws-pos-heaps">{groups.length > 1 ? <Tabs label={p.groups} value={group || ALL} onValueChange={(to) => { setGroup(to === ALL ? '' : to); setTyped('') }} items={[{ value: ALL, label: p.all }, ...groups.map((one) => ({ value: one.name, label: one.name }))]} /> : null}</div>
          {asked ? <Ask asked={asked} currency={house.currency} rate={house.till?.tax ?? '0'} onDone={(line) => { if (line) put(line); setAsked(undefined) }} />
            : shown.length ? <div className="ws-pos-grid" data-plain={pictured ? undefined : ''}>{tiles.slice(0, most).map((good, index) => <Tile key={good.id} {...(index === most - 1 ? { end } : {})} good={good} soon={index < (phone ? 6 : 24)} n={good.options ? good.options.reduce((sum, one) => sum + (inside.get(one.id) ?? 0), 0) : good.piece ? Number(basket.lines.some((one) => one.pieces?.includes(good.piece!))) : inside.get(good.id) ?? 0} currency={house.currency} pictured={pictured} tone={groups.length > 1 ? groupTone.get(good.group) : undefined} onTake={take} />)}</div>
              : asks ? <StateNotice kind="no-results" title={fill(p.noMatch, { q: said.trim() })} why={p.noMatchWhy} action={<Button variant="outline" onClick={() => setTyped('')}>{p.clearSearch}</Button>} /> : <StateNotice kind="empty" title={p.none} why={p.noneWhy} />}
        </section>
        <Counter drawer={drawer} mayCut={mayCut} goods={goods} onTake={take} />
      </div>
      {basket.lines.length && see === 'goods' ? <div className="ws-pos-bar"><Button variant="outline" onClick={() => go('till', 'basket')}><ShoppingBag aria-hidden="true" /><span className="ws-pos-bar-n">{howMany(many, p)}</span><strong>{exact(total, house.currency)}</strong><span className="ws-pos-bar-go">{p.see}<ArrowRight aria-hidden="true" /></span></Button></div> : null}
    </div>
  )
}

/** One thing for sale: the whole tile adds one. Without pictures it wears a crisp bordered tile and its group's soft monogram. */
function Tile({ good, end, soon, n, currency, pictured, tone, onTake }: { good: Good; /** The last one drawn: seen, it brings more. */ end?: RefObject<HTMLButtonElement | null>; soon?: boolean; n: number; currency: string; pictured: boolean; tone?: Tone | undefined; onTake: (good: Good) => void }) {
  const t = useT(), p = usePos(), price = good.price === undefined ? p.noPrice : `${exact(good.price, currency)}${good.weighed ? ` ${t.kilo}` : ''}`, out = good.left !== undefined && good.left <= 0, { lang } = useHouse(), { word } = good, initial = !pictured && tone && good.group ? ([...good.group.trim()][0]?.toLocaleUpperCase(lang) ?? '') : ''
  return (
    <button ref={end} type="button" className="ws-pos-tile" data-out={out || undefined} data-in={n > 0 || undefined} style={tone ? (TONE[tone] as CSSProperties) : undefined} title={[good.name, good.group, good.codes[0]].filter(Boolean).join('\n')} onClick={() => onTake(good)} aria-label={[good.name, price, out ? p.soldOut : '', n ? fill(t.inBasket, { n: numbered(n) }) : ''].filter(Boolean).join(' · ')}>
      {pictured ? <Picture className="ws-pos-pic" small soon={soon} {...(good.picture ? { src: good.picture } : {})} /> : initial ? <span className="ws-pos-tag" aria-hidden="true">{initial}</span> : null}
      {n ? <span className="ws-pos-n" aria-hidden="true">{numbered(n)}</span> : null}
      <span className="ws-pos-name">{good.name}</span>
      {good.codes[0] && !good.options ? <span className="ws-pos-code notranslate" translate="no">{good.codes[0]}</span> : null}
      <span className="ws-pos-foot-line"><span className="ws-pos-price">{price}</span>{good.left === undefined ? null : <span className="ws-pos-left">{good.piece ? ONE_ONLY(lang) : word && (out || word.is === 'few') ? shelfSays(lang, word) : out ? p.soldOut : fill(p.left, { n: numbered(good.left) })}</span>}</span>
    </button>
  )
}

/** What this customer takes, and what it comes to. On a desk it stays in sight beside the tiles and its lines scroll. */
function Counter({ drawer, mayCut, goods, onTake }: { drawer?: Till; mayCut: boolean; goods: Good[]; onTake: (good: Good) => void }) {
  const box = useBox(), t = useT(), p = usePos(), house = useHouse(), { currency } = house, [{ basket, parts }, turn] = useCounter(), { toast } = useToast(), all = totalOf(basket), many = manyIn(basket.lines), off = all.lines.reduce((n, one) => n + one.share + one.cut, 0), sum = (n: number) => exact(n, currency)
  const codes = useMemo(() => new Map(goods.map((one) => [one.id, one])), [goods]), set = (next: Basket) => turn((was) => ({ ...was, basket: next })), orders = useAll('order')
  const ids = basket.lines.flatMap((one) => one.stock ?? []).sort().join(' '), more = useMemo(() => { const taken = new Set(ids ? ids.split(' ') : []); return along(orders, taken, codes, { rule: ruleOf(house), said: saidWith([...taken].map((one) => box.one('row', one)), taken) }) }, [orders, ids, codes, house, box])
  const save = useTillAction(), saving = useSaving()
  const stuck = useKept().find(one => one.why && one.id === 'sale/' + basket.id)
  const cleared = () => { const was = { basket, parts }; fresh(box); go('till'); toast({ type: 'info', title: t.cleared, ...(basket.held ? {} : { action: { label: t.undo, onClick: () => setCounter(was) } }) }) }
  const clear = () => basket.held ? save(draft => letGo(draft, basket.id), cleared) : cleared()
  const aside = () => save(draft => drawer ? hold(draft, basket, drawer) : 'drawer' as const, stop => { if (stop) toast({ type: 'error', title: stopSays(stop, house.lang) }); else { fresh(box); go('till'); toast({ type: 'info', title: t.heldNow }) } })
  return (
    <aside className="ws-pos-basket" aria-label={p.basket}>
      <div className="ws-pos-head"><Button variant="ghost" className="ws-pos-back md:hidden" aria-label={p.back} onClick={() => go('till')}><ArrowLeft aria-hidden="true" /></Button><h2>{p.basket}</h2>{many ? <span className="ws-pos-soft">{howMany(many, p)}</span> : null}
        {many ? <MoreMenu label={p.also} items={[!!drawer && { id: 'hold', label: p.hold, icon: <Pause />, onSelect: aside }, { id: 'clear', label: p.clear, icon: <Trash2 />, onSelect: clear }] satisfies (MoreItem | false)[]} /> : null}</div>
      <div className="ws-pos-who">{basket.who ? <div className="ws-pos-member"><button type="button" data-till-who="" onClick={() => go('till', 'who')}><Two who={basket.who} top={basket.who} under={<Reach row={basket.row} />} /></button><Button className="ws-pos-icon" variant="ghost" aria-label={p.dropWho} onClick={() => { const { who: _, row: __, ...rest } = basket; set(rest) }}><X aria-hidden="true" /></Button></div>
        : <button type="button" className="ws-pos-pick" data-till-who="" aria-keyshortcuts="F2" onClick={() => go('till', 'who')}><span aria-hidden="true"><UserRound /></span>{p.pick}</button>}</div>
      <div className="ws-pos-lines">{basket.lines.length ? basket.lines.map((line, n) => <Line key={line.id} line={line} good={line.stock ? codes.get(line.stock) : undefined} full={all.lines[n]!.full} cut={all.lines[n]!.cut} currency={currency} mayCut={mayCut} onChange={(part) => set(change(basket, line.id, part))} />) : <div className="ws-pos-empty"><Marked id="emptyBasket" icon={null} size={64} /><strong>{p.empty}</strong><p>{p.emptyWhy}</p></div>}</div>
      {more.length ? <section className="ws-pos-along" aria-label={p.along}><h3>{p.along}</h3><div>{more.map((good) => <button key={good.id} type="button" aria-label={fill(p.addIt, { name: good.name })} onClick={() => onTake(good)}><Two top={good.name} under={sum(good.price!)} {...(good.picture ? { picture: good.picture } : {})} /><Plus aria-hidden="true" /></button>)}</div></section> : null}
      {off || (!basket.taxIn && all.tax) ? <div className="ws-pos-sums"><p><span>{p.subtotal}</span><span>{sum(all.full)}</span></p>{off ? <p><span>{p.off}{basket.off && 'percent' in basket.off ? ` ${basket.off.percent}%` : ''}</span><span>−{sum(off)}</span></p> : null}{!basket.taxIn && all.tax ? <p><span>{p.tax}</span><span>{sum(all.tax)}</span></p> : null}</div> : null}
      {many ? <div className="ws-pos-pay"><p className="ws-pos-total"><span>{p.due}</span><strong>{sum(all.all)}</strong></p>
        <Button className="ws-pos-main text-base" data-till-pay="" disabled={!!stuck} aria-keyshortcuts="F9" onClick={() => (drawer ? go('till', 'pay') : go('till', 'open', 'pay'))}>{drawer ? p.pay : p.openPay}</Button>
        {stuck ? <p className="ws-pos-note" role="status">{p.unresolved} <Button variant="ghost" onClick={() => void putIn(box, stuck.id, drawer)}>{p.retry}</Button></p> : saving.state === 'waiting' ? <p className="ws-pos-note" role="status">{p.offline}</p> : null}</div> : null}
    </aside>
  )
}
/** Under the customer's name: their phone, else their email. */
function Reach({ row: id }: { row?: string }) {
  const box = useBox(), row = box.one('row', id), table = row && box.one('table', row.table), said = (['phone', 'email'] as const).map((type) => { const field = table?.fields.find((one) => one.type === type); return field && row!.values[field.id] }).find(Boolean)
  return said ? <>{String(said)}</> : null
}

/** A number somebody may clear and type anew: it counts as soon as it is one, and an empty box keeps what it was. */
function Count({ value, max, label, onCount }: { value: number; max: number; label: string; onCount: (n: number) => void }) {
  const [draft, setDraft] = useState<string>()
  return <Input className="w-13 flex-none" type="number" inputMode="numeric" min="1" max={max} aria-label={label} value={draft ?? String(value)} onFocus={(event) => event.target.select()} onChange={(event) => { setDraft(event.target.value); const n = Number(event.target.value); if (Number.isSafeInteger(n) && n > 0 && n <= max) onCount(n) }} onBlur={(event) => { const n = commitCount(event.target.value, value, max); if (n !== value) onCount(n); setDraft(undefined) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }} />
}
function Line({ line, good, full, cut, currency, mayCut, onChange }: { line: OrderLine; good?: Good; full: number; cut: number; currency: string; mayCut: boolean; onChange: (part: Partial<OrderLine>) => void }) {
  const box = useBox(), t = useT(), p = usePos(), b = useBoxT(), [open, setOpen] = useState(false), whole = Number.isInteger(line.count), step = line.by ?? 1, was = listed(box, line.stock), sum = (n: number) => exact(n, currency), name = line.words, dear = was !== undefined && was !== line.price, left = good?.left, pastEmpty = (box.one('house', 'house')?.till?.selling ?? defaults).sellZero !== false
  const notes = [left !== undefined && line.count > left ? left > 0 ? fill(p.left, { n: numbered(left) }) : p.soldOut : '', inBoxes(b, line), `${sum(line.price)}${whole ? '' : ` ${t.kilo}`}`, dear ? fill(t.wasPrice, { sum: sum(was) }) : '', cut ? `${t.less} ${line.off && 'percent' in line.off ? `${line.off.percent}%` : sum(cut)}` : '', line.note].filter(Boolean).join(' · ')
  return (
    <div className="ws-pos-line">
      <div className="ws-pos-row"><Two top={name} under={notes} {...(good?.picture ? { picture: good.picture } : {})} /><Button variant="ghost" className="ws-pos-icon" aria-expanded={open} aria-label={fill(p.change, { name })} title={fill(p.change, { name })} onClick={() => setOpen(!open)}><PencilLine aria-hidden="true" /></Button></div>
      <div className="ws-pos-row ws-pos-step">{whole ? <div className="ws-pos-many"><Button variant="ghost" aria-label={fill(line.count > step ? p.less : p.remove, { name })} onClick={() => onChange({ count: line.count - step })}>{line.count > step ? <Minus aria-hidden="true" /> : <Trash2 aria-hidden="true" />}</Button><Count max={mostOf(good?.left, step, pastEmpty)} label={fill(p.count, { name })} value={line.count / step} onCount={(n) => onChange({ count: n * step })} /><Button variant="ghost" aria-label={fill(p.more, { name })} onClick={() => onChange({ count: line.count + step })}><Plus aria-hidden="true" /></Button></div> : <span className="ws-pos-many"><Button variant="ghost" aria-label={fill(p.remove, { name })} onClick={() => onChange({ count: 0 })}><Trash2 aria-hidden="true" /></Button><span className="ws-pos-soft">{numbered(line.count)} kg</span></span>}<span className="ws-pos-line-price">{sum(full - cut)}</span></div>
      {open ? <Change line={line} currency={currency} mayCut={mayCut} whole={whole} onChange={onChange} /> : null}
    </div>
  )
}
/** What is said of one line now and then: a note, and for whoever may, another price and something off. */
function Change({ line, currency, mayCut, whole, onChange }: { line: OrderLine; currency: string; mayCut: boolean; whole: boolean; onChange: (part: Partial<OrderLine>) => void }) {
  const owner = isOwner(useMe()), t = useT(), b = useBoxT(), pack = packOf(useBox(), line.stock), [price, setPrice] = useState(major(line.price, currency)), [kilos, setKilos] = useState(line.count.toFixed(3)), field = (label: string, input: ReactNode) => <label className="ws-pos-field"><span>{label}</span>{input}</label>
  return (
    <div className="ws-pos-change">
      {whole && pack ? <SegmentedControl label={b.how.replace('{n}', line.words)} value={line.by ? 'box' : 'one'} onValueChange={(to) => onChange(goBy(line, to === 'box' ? pack : undefined))} options={[{ value: 'one', label: b.piece }, { value: 'box', label: b.of.replace('{k}', formatNumber(pack)) }]} /> : null}
      {whole ? null : field(t.weight, <Input inputMode="decimal" value={kilos} onChange={(event) => setKilos(event.target.value)} onBlur={() => { const grams = gramsOf(kilos); if (grams && round3(line.count) !== grams / 1000) onChange({ count: grams / 1000 }); else setKilos(line.count.toFixed(3)) }} />)}
      {field(t.note, <Input defaultValue={line.note ?? ''} placeholder={t.noteHint} autoComplete="off" onBlur={(event) => { if (event.target.value.trim() !== (line.note ?? '')) onChange({ note: event.target.value }) }} />)}
      {mayCut ? <>{owner ? field(whole ? t.price : `${t.price}, ${t.kilo}`, <Input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} onBlur={() => { const n = cents(price, currency); if (n !== line.price && (n || /^\s*0/.test(price))) onChange({ price: n }); else setPrice(major(line.price, currency)) }} />) : null}<Cut off={line.off} currency={currency} label={t.less} onOff={(off) => onChange({ off })} /></> : null}
    </div>
  )
}
