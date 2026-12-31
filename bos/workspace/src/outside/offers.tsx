// origin: siso build. What can be booked, and one of them: how long, who, where, how soon, beside what the customer gets to see of it.
import { useRef, useState } from 'react'
import { CalendarClock, ChevronLeft, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Offer, Site } from '../base/model.ts'
import { EditName, PickGround } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { go, to, words } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { hoursOf } from '../inbox/threads.ts'
import { rowName } from '../base/links.ts'
import { minorDigits } from '@siso-blocks/bos'
import { readNumber } from '../base/number.ts'
import { art, price } from './draw.ts'
import { drawing, DRAWINGS } from './art.ts'
import { choose, list } from './pages.ts'
import { Typed } from './front.tsx'
import { change, newOffer, setOffer, siteFor } from './sites.ts'
import { ctxFor } from '../doors/use-window.ts'
import { Line, OnOff, Usual, Ways } from './ways.tsx'
import { Wants } from './wants.tsx'
import { Small } from './window.tsx'

const useT = words(
  { back: 'Outside', book: 'Booking', add: 'New to book', name: 'What is it?', about: 'In a sentence', long: 'How long', price: 'Price', free: 'Free', none: 'Not said', who: 'Who does it', where: 'Which room or car', seats: 'At one time', gap: 'Time between', soon: 'At the latest', ahead: 'At the most', until: 'They may change it', asks: 'We say yes first', hours: 'Offered', house: 'While we are open', own: 'Own hours', min: 'min', h: 'h', before: 'h before', days: 'days ahead', any: 'any time', zero: 'no gap', people: 'people', one: '1 person', picture: 'Picture', bin: 'Take it away', off: 'Not offered', empty: 'What do people come to you for?', tone: 'Drawn', always: 'always', when: 'Who and when' },
  { back: 'Trang khách', book: 'Đặt lịch', add: 'Dịch vụ mới', name: 'Dịch vụ gì?', about: 'Mô tả ngắn', long: 'Bao lâu', price: 'Giá', free: 'Miễn phí', none: 'Không ghi', who: 'Ai làm', where: 'Phòng hoặc xe', seats: 'Cùng một lúc', gap: 'Nghỉ giữa', soon: 'Đặt trước ít nhất', ahead: 'Đặt trước nhiều nhất', until: 'Khách được đổi', asks: 'Chờ mình đồng ý', hours: 'Nhận khách', house: 'Theo giờ mở cửa', own: 'Giờ riêng', min: 'phút', h: 'giờ', before: 'giờ trước', days: 'ngày tới', any: 'lúc nào cũng được', zero: 'không nghỉ', people: 'người', one: '1 người', picture: 'Ảnh', bin: 'Bỏ đi', off: 'Chưa nhận đặt', empty: 'Khách đến với bạn để làm gì?', tone: 'Hình vẽ', always: 'luôn được', when: 'Ai và khi nào' },
)
const lengthOf = (minutes: number, min: string, h: string) => (minutes % 60 || !minutes ? (minutes > 60 ? `${Math.floor(minutes / 60)} ${h} ${minutes % 60}` : `${minutes} ${min}`) : `${minutes / 60} ${h}`)
export function Offers() {
  const t = useT(), box = useBox(), people = usePeople(), all = useAll('offer').filter((one) => !one.bin).sort((a, z) => a.order - z.order), held = useRef(new Map<string, Site>())
  useAll('site')
  const site = siteFor(box, 'book', held.current), on = ctxFor(box, site.key, { still: true }), add = () => { const one = newOffer(box); box.put('offer', one); go('outside', 'book', one.id) }
  return (
    <div className="ws-sheet ws-out">
      <div className="ws-out-with"><div>
        <header className="ws-out-name"><a data-up="" className="ws-quiet" href={to('outside')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><h1>{t.book}</h1><OnOff name={t.book} on={site.on} onChange={(yes) => change(box, site, { on: yes })} />{site.on ? <Ways to={site.key} name={t.book} /> : null}<a className="ws-quiet" href={to('outside', 'when')}><CalendarClock aria-hidden="true" />{t.when}</a><Do data-square="" icon={<Plus aria-hidden="true" />} label={t.add} onClick={add} /></header>
        {all.length ? null : <button type="button" className="ws-out-empty" onClick={add}><b>{t.empty}</b><Plus aria-hidden="true" /></button>}
        <ul className="ws-out-offers">{all.map((one) => <li key={one.id} data-on={one.on}><a href={to('outside', 'book', one.id)}><span className="ws-out-pic" dangerouslySetInnerHTML={{ __html: art(on, one.picture, 50, DRAWINGS[one.order % DRAWINGS.length]) }} /><span><b>{one.name || t.name}</b><small>{lengthOf(one.minutes, t.min, t.h)}{one.price === undefined ? '' : ` · ${plain(price(on, one.price))}`}{one.seats > 1 ? ` · ${one.seats} ${t.people}` : ''}</small></span><span className="ws-out-faces">{one.who.slice(0, 4).map((id) => <Who key={id} person={people.get(id)} size={30} />)}</span></a><OnOff name={one.name} on={one.on} onChange={(yes) => setOffer(box, one, { on: yes })} /></li>)}</ul>
      </div><aside className="ws-out-beside"><Small wide={390} tall={780} to={site.key} draw={(ctx) => list(ctx, site)} /></aside></div>
    </div>
  )
}
const plain = (html: string) => html.replace(/&#39;|&quot;|&amp;/g, (one) => ({ '&#39;': "'", '&quot;': '"' })[one] ?? '&')
export function OfferPage({ id }: { id: string }) {
  const t = useT(), box = useBox(), house = useHouse(), { toast } = useToast(), people = usePeople(), tables = useAll('table'), rows = useAll('row'), one = useAll('offer').find((each) => each.id === id && !each.bin), held = useRef(new Map<string, Site>()), [cost, setCost] = useState<string | null>(null)
  if (!one) return null
  const site = siteFor(box, 'book', held.current), set = (part: Partial<Offer>) => setOffer(box, one, part), things = rows.filter((row) => !row.bin && tables.some((table) => table.use === 'book' && table.id === row.table)), digits = 10 ** minorDigits(house.currency), swap = (all: string[], who: string) => (all.includes(who) ? all.filter((each) => each !== who) : [...all, who]), hours = one.hours ?? hoursOf(house)
  const keepCost = () => { if (cost !== null) { const n = readNumber(cost); set({ price: cost.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * digits) : undefined }) } setCost(null) }
  return (
    <div className="ws-sheet ws-out">
      <div className="ws-out-with"><div>
        <header className="ws-out-name"><a data-up="" className="ws-quiet" href={to('outside', 'book')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><OnOff name={one.name || t.name} on={one.on} onChange={(on) => { if (on && !one.name.trim()) toast({ title: t.name, type: 'info' }); else set({ on }) }} />{site.on && one.on ? <Ways to={`${site.key}/${one.id}`} name={one.name} say={one.name} /> : null}<span className="ws-out-gap" /><button type="button" className="ws-quiet" onClick={() => { set({ bin: Date.now(), on: false }); go('outside', 'book') }} aria-label={t.bin} title={t.bin}><Trash2 aria-hidden="true" /></button></header>
        <EditName className="ws-out-title" value={one.name} label={t.name} placeholder={t.name} onChange={(name) => set({ name })} />
        <Typed long label={t.about} or={t.about} value={one.about} onKeep={(about) => set({ about })} />
        <div className="ws-out-form">
          <Line label={t.long}><Usual label={t.long} value={one.minutes} all={[15, 30, 45, 60, 90, 120]} say={(n) => lengthOf(n, t.min, t.h)} unit={t.min} least={5} most={1440} onPick={(minutes) => set({ minutes })} /></Line>
          <Line label={t.price}><div className="ws-out-usual"><button type="button" aria-pressed={one.price === undefined} onClick={() => set({ price: undefined })}>{t.none}</button><button type="button" aria-pressed={one.price === 0} onClick={() => set({ price: 0 })}>{t.free}</button><label data-own={!!one.price || undefined}><input inputMode="decimal" aria-label={t.price} value={cost ?? (one.price ? String(one.price / digits) : '')} placeholder="…" onChange={(event) => setCost(event.target.value)} onBlur={keepCost} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />{house.currency}</label></div></Line>
          <Line label={t.who}><div className="ws-out-who">{[...people.values()].filter((each) => !each.agent && !each.left && each.access !== 'guest').map((each) => <button key={each.id} type="button" title={each.name} aria-label={each.name} aria-pressed={one.who.includes(each.id)} onClick={() => set({ who: swap(one.who, each.id) })}><Who person={each} size={44} /></button>)}</div></Line>
          {things.length ? <Line label={t.where}><div className="ws-out-chips">{things.map((each) => <button key={each.id} type="button" aria-pressed={one.books.includes(each.id)} onClick={() => set({ books: swap(one.books, each.id) })}>{rowName(box, each.id)}</button>)}</div></Line> : null}
          <Line label={t.seats}><Usual label={t.seats} value={one.seats} all={[1, 4, 8, 12]} say={(n) => (n === 1 ? t.one : `${n} ${t.people}`)} unit={t.people} least={1} most={500} onPick={(seats) => set({ seats })} /></Line>
          <Line label={t.gap}><Usual label={t.gap} value={one.gap} all={[0, 10, 15, 30]} say={(n) => (n ? `${n} ${t.min}` : t.zero)} unit={t.min} most={600} onPick={(gap) => set({ gap })} /></Line>
          <Line label={t.soon}><Usual label={t.soon} value={one.soon} all={[0, 2, 24, 48]} say={(n) => (n ? `${n} ${t.before}` : t.any)} unit={t.h} most={2000} onPick={(soon) => set({ soon })} /></Line>
          <Line label={t.ahead}><Usual label={t.ahead} value={one.ahead} all={[14, 30, 60, 90]} say={(n) => `${n} ${t.days}`} unit={t.days} least={1} most={365} onPick={(ahead) => set({ ahead })} /></Line>
          <Line label={t.until}><Usual label={t.until} value={one.until} all={[0, 2, 24, 48]} say={(n) => (n ? `${n} ${t.before}` : t.always)} unit={t.h} most={2000} onPick={(until) => set({ until })} /></Line>
          <Line label={t.asks}><OnOff name={t.asks} on={!!one.asks} onChange={(asks) => set({ asks })} /></Line>
          <Line label={t.hours}><div className="ws-out-chips"><button type="button" aria-pressed={!one.hours} onClick={() => set({ hours: undefined })}>{t.house}</button><button type="button" aria-pressed={!!one.hours} onClick={() => set({ hours: one.hours ?? { days: hours.days, from: hours.from, until: hours.until } })}>{t.own}</button></div>{one.hours ? <div className="ws-out-hours"><div className="ws-out-chips" data-small>{[1, 2, 3, 4, 5, 6, 7].map((day) => <button key={day} type="button" aria-pressed={hours.days.includes(day)} onClick={() => set({ hours: { ...one.hours!, days: hours.days.includes(day) ? hours.days.filter((each) => each !== day) : [...hours.days, day].sort() } })}>{new Intl.DateTimeFormat(house.lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, day))}</button>)}</div><TimeBox className="ws-out-typed" value={hours.from} aria-label={t.hours} onChange={(event) => { if (event.target.value) set({ hours: { ...one.hours!, from: event.target.value } }) }} /><TimeBox className="ws-out-typed" value={hours.until} aria-label={t.hours} onChange={(event) => { if (event.target.value) set({ hours: { ...one.hours!, until: event.target.value } }) }} /></div> : null}</Line>
          <Line label={t.picture}><Pop label={t.picture} className="ws-out-pop" trigger={<button type="button" className="ws-out-shot" aria-label={t.picture}><span className="ws-out-pic" dangerouslySetInnerHTML={{ __html: art(ctxFor(box, site.key, { still: true }), one.picture, 50, DRAWINGS[one.order % DRAWINGS.length]) }} /><ImagePlus aria-hidden="true" /></button>}><div className="ws-out-drawn" role="group" aria-label={t.tone}>{DRAWINGS.map((name) => <button key={name} type="button" aria-label={name} aria-pressed={one.picture === `drawn:${name}`} onClick={() => set({ picture: `drawn:${name}` })} dangerouslySetInnerHTML={{ __html: drawing(name) }} />)}</div><PickGround value={one.picture} onPick={(picture) => set({ picture })} /></Pop></Line>
        </div>
        <Wants one={one} set={set} />
      </div><aside className="ws-out-beside"><Small wide={390} tall={800} to={site.key} draw={(ctx) => choose(ctx, site, one, `${site.key}/${one.id}`, {})} /></aside></div>
    </div>
  )
}
