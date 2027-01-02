// origin: a partner's supplier page, taken over as code and set on the box. A list comes in: whose it is, a file or an address, and what was understood of it
// before anything is kept: how many lines, how many say what is there, which column was taken for what. A new file of a list one has needs one press.
import { useMemo, useRef, useState } from 'react'
import { FileSpreadsheet, Link2, Upload } from 'lucide-react'
import { Button, Field, formatNumber, Input, SearchSelect, SegmentedControl, Select, StateNotice, Switch, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, Fold } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { newId } from '../base/model.ts'
import type { Supply, SupplyLine, SupplyMap, SupplyPart } from '../base/model.ts'
import { go } from '../base/words.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { openSheets } from '../sheets-in/xlsx.ts'
import { Jumps, PRICES, strangeWords, useHeldT } from './held.tsx'
import { strange } from './hold.ts'
import { addList, renewList } from './lists.ts'
import { Amount } from './parts.tsx'
import { MAX_FILE, transfer } from './archive.ts'
import { Coverage } from './review-list.tsx'
import { Reading, useReadWords } from './preview.tsx'
import type { Scales } from './units.ts'
import { readList } from './read.ts'
import { fill, leftWords, useT, type T } from './say.ts'
import { SheetEmailNotice } from './sheet-email.tsx'
import { addLink, addSeller, calledBy, whoSells, withStock } from './sellers.ts'
import { whyWrong } from './state.ts'

const MONEY = ['USD', 'EUR', 'GBP', 'VND', 'SGD', 'JPY', 'AUD'], ASKED: SupplyPart[] = ['code', 'name', 'left', 'state', 'price', 'sell', 'bars', 'model', 'brand', 'group', 'colour', 'size', 'unit', 'pack', 'due', 'note', 'picture', 'video', 'link', 'warranty', 'origin'], FIRST = 3
export const partWords = (t: T, more: ReturnType<typeof useReadWords>): Record<SupplyPart, string> => ({ video: more.video, link: more.link, origin: more.origin, warranty: more.warranty, code: t.code, name: t.name, left: t.pLeft, state: t.pState, price: t.pPrice, sell: t.pSell, bars: t.barcode, model: t.model, brand: t.brand, group: t.group, colour: t.colour, size: t.length, unit: t.unit, pack: t.pack, due: t.pDue, note: t.pNote, picture: t.pPicture })
const isAddress = (said: string) => { try { const url = new URL(said.trim()); return /^https?:$/.test(url.protocol) && url.hostname.includes('.') } catch { return false } }
const Few = ({ lines, currency, money }: { lines: readonly SupplyLine[]; currency: string; money: boolean }) => { const t = useT(); return <ul className="ws-sup-few">{lines.slice(0, FIRST).map((one) => <li key={one.code}><span className="min-w-0"><b>{one.name || one.code}</b><small>{one.code}</small></span><span>{leftWords(t, one)}</span>{money ? <span><Amount cents={one.price} currency={currency} /></span> : null}</li>)}</ul> }

/** `one`: the list a new file is for. `seller`: whose it is, when that is settled already. */
export function Bring({ one, seller, money, onClose }: { one?: Supply; seller?: string; money: boolean; onClose: (seller?: string) => void }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), people = useMemo(() => whoSells(box), [box]), [who, setWho] = useState(one?.seller ?? seller ?? ''), [fresh, setFresh] = useState(!one && !seller && !people.length), [named, setNamed] = useState(''), [way, setWay] = useState<Supply['way']>('file'), [url, setUrl] = useState(''), [daily, setDaily] = useState(false), [name, setName] = useState(''), [currency, setCurrency] = useState('')
  const [file, setFile] = useState<{ name: string; raw: File; sheets: Sheet[] } | null>(null), [map, setMap] = useState<SupplyMap | undefined>(one?.map), [broken, setBroken] = useState(false), [over, setOver] = useState(false), [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false), [large, setLarge] = useState(false), [failed, setFailed] = useState(false)
  const [replace, choose] = useState<boolean | undefined>()
  const more = useReadWords(), seq = useRef(0), [scales, setScales] = useState<Scales>({}), [tab, setTab] = useState('')
  const brands = useMemo(() => [...new Set(box.all('supply').flatMap(source => source.lines.flatMap(line => line.brand ? [line.brand] : [])))], [box, file])
  const read = useMemo(() => (file ? readList(file.sheets, { scales, tab, brands, ...(map ? { map } : {}), currency: currency || one?.currency || house.currency, fixed: !!currency || !!one }) : undefined), [file, map, currency, one, house.currency, scales, tab, brands]), list = read && !('wrong' in read) ? read : undefined, asWritten = partWords(t, more), h = useHeldT(), odd = one && list ? strange(one.lines, list.lines).filter((each) => each.what !== 'jump' && (money || !PRICES.has(each.what))) : []
  const open = async (chosen?: File) => {
    if (!chosen || saving) return
    const token = ++seq.current
    choose(undefined); setFile(null); setBroken(false); setMap(one?.map); setTab(''); setScales({})
    setLarge(chosen.size > MAX_FILE); setFailed(false)
    if (chosen.size > MAX_FILE) return
    try {
      const sheets = await openSheets(chosen, cellsOf, { supplier: true })
      if (seq.current === token) setFile({ name: chosen.name, raw: chosen, sheets })
    } catch { if (seq.current === token) setBroken(true) }
  }
  const needsWho = !one && (fresh ? !named.trim() : !who), badUrl = way === 'link' && !isAddress(url), ready = !needsWho && (way === 'link' ? !badUrl : !!list && !list.needsUnit?.length), called = name.trim() || (file ? calledBy(file.name) : '') || t.stockList
  const save = async () => {
    setTried(true); if (!ready || saving) return
    const send = box.source.supplierFiles
    if (send && file && list && way === 'file') {
      setSaving(true); setFailed(false)
      let created: Supply | undefined
      try {
        const token = await transfer(send,file.raw)
        const seller = one?.seller ?? (fresh ? addSeller(box, named, { table: t.tableSellers, one: t.supplier, name: t.name, phone: t.phone, from: t.boughtFrom, all: t.all }).id : who)
        if (!one) created = box.put('supply',{ id:newId(), name:called, currency:list.currency, seller, way:'file', days:7, lines:[], reads:[], changes:[], by:box.me, at:Date.now() })
        await box.settled()
        const answer = await send({action:'commit',source:one?.id ?? created!.id, token, previous:one?.reads.at(-1)?.id, map:list.map, scales:list.scales, tab:list.tab, replace})
        if (!answer.ok) {
          if (created && !box.one('supply',created.id)?.reads.length) box.drop('supply',created.id)
          throw Error('commit')
        }
        toast({type:'success',title:one ? fill(t.renewed,{n:formatNumber(list.lines.length)}) : fill(t.listAdded,{name:called})})
        onClose(seller)
      } catch { setFailed(true) } finally { setSaving(false) }
      return
    }
    if (one) { renewList(box, one.id, list!, file!.name, replace); toast({ type: 'success', title: fill(t.renewed, { n: formatNumber(list!.lines.length) }) }); return onClose(one.seller) }
    const from = box.together(() => {
      const id = fresh ? addSeller(box, named, { table: t.tableSellers, one: t.supplier, name: t.name, phone: t.phone, from: t.boughtFrom, all: t.all }).id : who
      if (way === 'link') addLink(box, { name: called, seller: id, url: url.trim(), currency: currency || house.currency, daily }); else addList(box, { name: called, seller: id, way, days: 7 }, list!, file!.name)
      return id
    })
    toast({ type: 'success', title: fill(way === 'link' ? t.linkAdded : t.listAdded, { name: called }) }); onClose(from)
  }
  const pick = (part: SupplyPart, to: string) => {
    const next = { ...(list?.map ?? map) }
    for (const key of ASKED) if (next[key] === to && !(['code', 'bars'].includes(key) && ['code', 'bars'].includes(part))) delete next[key]
    if (to) next[part] = to; else delete next[part]
    choose(undefined); setScales({}); setMap(next)
  }
  const badColours = list ? [...new Set(list.odd.filter((each) => each.part === 'colour').map((each) => each.said))].slice(0, 4) : []
  const notes = list ? [list.prices ? t.pricesOnly : fill(t.withStock, { n: formatNumber(withStock(list)) }), list.odd.length ? fill(t.oddCells, { n: formatNumber(list.odd.length) }) : '', list.twice.length ? fill(t.twiceN, { n: formatNumber(list.twice.length) }) : ''].filter(Boolean) : []
  const wants = <SearchSelect label={t.supplier} hideLabel placeholder={t.supplier} value={who || null} onValueChange={(to) => setWho(to ?? '')} options={people.map((each) => ({ value: each.id, label: each.name }))} />
  return (
    <div className="ws-sup-form">
      {one ? <p className="m-0 text-sm text-muted-foreground">{rowName(box, one.seller)} · {one.name}</p> : (
        <fieldset><legend>{t.whose}</legend>
          {people.length ? <SegmentedControl label={t.whose} value={fresh ? 'new' : 'had'} onValueChange={(to) => setFresh(to === 'new')} options={[{ value: 'had', label: t.oldSeller }, { value: 'new', label: t.newSeller }]} /> : null}
          {fresh ? <Field label={t.sellerName} error={tried && needsWho ? t.needName : undefined}>{(props) => <Input {...props} value={named} maxLength={200} autoComplete="off" onChange={(event) => setNamed(event.target.value)} />}</Field> : <>{wants}{tried && needsWho ? <p className="text-sm text-crit" role="alert">{t.needSeller}</p> : null}</>}
        </fieldset>
      )}
      {one ? null : <fieldset><legend>{t.how}</legend><SegmentedControl label={t.how} value={way} onValueChange={(to) => setWay(to as Supply['way'])} options={[{ value: 'file', label: t.byFile }, { value: 'link', label: t.byLink }]} /></fieldset>}
      {way === 'link' ? <Field label={t.address} help={t.addressWhy} error={(tried || url.trim().length > 12) && badUrl ? t.addressBad : undefined}>{(props) => <Input {...props} type="url" inputMode="url" value={url} placeholder={t.addressHint} maxLength={2000} autoComplete="off" onChange={(event) => setUrl(event.target.value)} />}</Field> : (
        <label className="ws-sup-drop" data-over={over || undefined} data-has={file ? '' : undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void open(event.dataTransfer.files[0]) }}>
          <FileSpreadsheet aria-hidden="true" /><span className="min-w-0"><b>{file ? file.name : t.drop}</b><small>{list ? fill(t.foundLines, { n: formatNumber(list.lines.length) }) : t.dropWhy}</small></span><i><Upload aria-hidden="true" />{file ? t.another : t.choose}</i>
          <input type="file" accept=".xlsx,.csv,.tsv,.txt,text/csv" className="sr-only" onChange={(event) => { void open(event.target.files?.[0]); event.target.value = '' }} />
        </label>
      )}
      {way === 'link' ? <div className="ws-sup-alone"><Switch label={h.alone} checked={daily} onCheckedChange={(to: boolean) => setDaily(to)} /><p>{h.aloneWhy}</p></div> : null}
      {way === 'link' ? <SheetEmailNotice compact /> : null}
      {file && file.sheets.length > 1 && way === 'file' ? <label>{more.tab}<Select className="ws-box" value={tab || list?.tab} onChange={event => { choose(undefined); setTab(event.target.value); setMap(undefined); setScales({}) }}>{file.sheets.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}</Select></label> : null}
      {large || failed ? <StateNotice kind="error" title={large ? more.large : more.failed} /> : null}
      {broken ? <StateNotice kind="error" title={t.broken} /> : read && 'wrong' in read ? <StateNotice kind="error" title={[whyWrong(t, read.wrong), ...(read.tabs ?? []).map(name => "'" + name + "'")].join(' ')} /> : null}
      {tried && way === 'file' && !file && !broken ? <p className="text-sm text-crit" role="alert">{t.needFile}</p> : null}
      {list && way === 'file' ? <>
        <p className="m-0 text-sm">{notes.join(' · ')}</p>
        {badColours.length ? <StateNotice kind="stale" title={`${asWritten.colour}: ${badColours.join(', ')}`} /> : null}
        {odd.length ? <><StateNotice kind="stale" title={odd.map((each) => strangeWords(h, each)).join(' ')} />{money ? <Jumps all={odd} currency={list.currency} /> : null}</> : null}
        {list.made ? <p className="m-0 text-sm text-muted-foreground">{t.madeCodes}</p> : null}
        {one && <Coverage one={one} list={list} replace={replace} choose={choose} />}
        <Reading list={list} onScale={choice => setScales({ ...scales, ...choice })} />
        <Few lines={list.lines} currency={list.currency} money={money} />
        <Fold title={t.columns} says={list.sure.length < Object.keys(list.map).length ? t.haveLook : undefined} open={list.sure.length < Object.keys(list.map).length}>
          <div className="ws-sup-map">{ASKED.map((part) => <label key={part}><span>{asWritten[part]}</span><Select className="ws-box" value={list.headings.find((each) => each.toLowerCase() === list.map[part]?.toLowerCase()) ?? ''} onChange={(event) => pick(part, event.target.value)}><option value="">{t.notThere}</option>{list.headings.map((each) => <option key={each} value={each}>{each}</option>)}</Select></label>)}</div>
        </Fold>
      </> : null}
      {one ? null : <div className="grid grid-cols-2 items-start gap-3 max-md:grid-cols-1">
        <Field label={t.nameList} optional>{(props) => <Input {...props} value={name} placeholder={file ? calledBy(file.name) : t.stockList} maxLength={200} onChange={(event) => setName(event.target.value)} />}</Field>
        <div className="grid gap-1"><p className="m-0 mb-1 text-sm font-medium">{t.money}</p><Chips label={t.money} value={list?.currency ?? (currency || house.currency)} onValueChange={(to) => { if (to) { setScales({}); setCurrency(to) } }} options={[...new Set([house.currency, ...(list ? [list.currency] : []), ...MONEY])].slice(0, 5).map((value) => ({ value, label: value }))} /></div>
      </div>}
      {way === 'file' && file && box.source.supplierFiles && <p className="text-sm text-muted-foreground">{more.kept}</p>}
      <ActionFoot stick><Button variant="outline" onClick={() => onClose(one?.seller ?? seller)}>{t.cancel}</Button><Button disabled={saving || (way === 'file' && !!list?.needsUnit?.length)} onClick={save}>{way === 'link' ? <Link2 aria-hidden="true" /> : null}{way === 'link' ? t.saveLink : list ? fill(t.bringIn, { n: formatNumber(list.lines.length) }) : t.addSource}</Button></ActionFoot>
    </div>
  )
}
/** The way out of the drawer: back to the supplier it was for, or to all of them. */
export const leaveBring = (seller?: string) => (seller ? go('supply', 'sources', seller) : go('supply', 'sources'))
