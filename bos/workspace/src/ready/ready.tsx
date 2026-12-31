// origin: siso build. Where a business starts: a wall of them that stand ready, each in its own colours. One opens whole, to walk around in,
// and with one press it is yours.
import { Suspense, use, useState, type FormEvent } from 'react'
import { worn } from '@siso-blocks/bos'
import { ArrowLeft, ArrowRight, Globe, Search } from 'lucide-react'
import { Button, StateNotice, Switch, useToast } from '@siso-blocks/bos/ui'
import { giveJob } from '../agents/jobs.ts'
import { AgentFace } from '../agents/face.tsx'
import { SetUp } from '../agents/setup.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { late } from '../base/late.ts'
import { go, to, words } from '../base/words.ts'
import { leashOf } from '../hands/may.ts'
import { ReadyCard } from './card.tsx'
import { nearest } from './find.ts'
import { READY } from './list.ts'
import { begin, standing } from './open.ts'
import './ready.css'

const Website = late(() => import('../website/website.tsx'))
const useT = words(
  { ask: 'What is your business?', say: 'Hair salon, builders, online shop', own: 'Say it in your own words', set: 'sets it up for you', none: 'None of these is quite yours', noneLine: 'Take the nearest one and change it, or start with an empty page.', every: 'All businesses', name: 'What yours is called', rows: 'With the examples', take: 'Start with this', in: 'It is yours now', undo: 'Take it back', all: 'See all of them', site: 'Start from your website' },
  { ask: 'Bạn kinh doanh gì?', say: 'Tiệm tóc, thợ xây, cửa hàng trực tuyến', own: 'Nói theo cách của bạn', set: 'sẽ thiết lập cho bạn', none: 'Chưa có mẫu nào đúng ý bạn', noneLine: 'Chọn mẫu gần nhất rồi sửa, hoặc bắt đầu từ trang trống.', every: 'Tất cả', name: 'Tên doanh nghiệp của bạn', rows: 'Kèm ví dụ', take: 'Bắt đầu với mẫu này', in: 'Đã là của bạn', undo: 'Hoàn tác', all: 'Xem tất cả', site: 'Bắt đầu từ trang web của bạn' },
)
function Wall() {
  const box = useBox(), t = useT(), [asked, setAsked] = useState(''), people = useAll('person'), agent = people.find((one) => one.agent && !one.off && leashOf(one, 'setup') !== 'never'), found = nearest(asked)
  const give = (event: FormEvent) => { event.preventDefault(); if (agent && asked.trim()) go('agents', giveJob(box, agent.id, asked.trim()).id); else if (found.length === 1) go('begin', found[0]!.id) }
  return (
    <div className="ws-sheet ws-trade">
      <header><h1>{t.ask}</h1>
        <form onSubmit={give}><Search aria-hidden="true" /><input value={asked} onChange={(event) => setAsked(event.target.value)} placeholder={agent ? t.own : t.say} aria-label={t.ask} autoComplete="off" enterKeyHint="go" />{agent ? <Button type="submit" disabled={!asked.trim()}><AgentFace person={agent} size={22} />{agent.name} {t.set}<ArrowRight aria-hidden="true" /></Button> : null}</form>
        <a className="ws-quiet" href={to('begin', 'website')}><Globe aria-hidden="true" />{t.site}<ArrowRight aria-hidden="true" /></a></header>
      {found.length ? <div className="ws-trade-wall">{found.map((one) => <ReadyCard key={one.id} one={one} />)}</div> : <StateNotice kind="empty" title={t.none} why={t.noneLine} />}
    </div>
  )
}
/** The bar under it, wherever you are in it: your name for it, with the examples or without, and yes. */
export function ReadyBar({ id, back, home }: { id: string; back: string; home?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), one = READY.find((each) => each.id === id)!, [name, setName] = useState(''), [rows, setRows] = useState(true), [busy, setBusy] = useState(false)
  const take = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true)
    const laid = await begin(box, id, { name: name.trim() || one.name, rows }); go('home')
    toast({ type: 'success', title: `${name.trim() || one.name}: ${t.in}`, action: { label: t.undo, onClick: () => { box.takeBack(laid); go('begin', id) } } })
  }
  return (
    <form className="ws-trade-bar" {...worn(house.look)} data-home={home || undefined} onSubmit={(event) => void take(event)}>
      <a data-up="" href={back} aria-label={t.every} title={t.every}><ArrowLeft aria-hidden="true" /></a>
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t.name} aria-label={t.name} autoComplete="organization" />
      <Switch label={t.rows} checked={rows} onCheckedChange={setRows} /><Button type="submit" disabled={busy}>{t.take}</Button>
    </form>
  )
}
function One({ id }: { id: string }) {
  const box = useBox(), { lang } = useHouse(), t = useT(), deed = use(standing(box, id)), one = READY.find((each) => each.id === id)!
  return <div className="ws-sheet ws-trade-one"><header><a data-up="" className="ws-quiet" href={to('begin')}><ArrowLeft aria-hidden="true" />{t.every}</a><h1>{one.trade[lang === 'vi' ? 1 : 0]}</h1></header><SetUp deed={deed} /><ReadyBar id={id} back={to('begin')} home /></div>
}
export default function Begin({ path }: { path: string[] }) { if (path[0] === 'website') return <Website address={path[1]} />; const id = READY.some((one) => one.id === path[0]) ? path[0] : undefined; return id ? <Suspense key={id} fallback={null}><One id={id} /></Suspense> : <Wall /> }
