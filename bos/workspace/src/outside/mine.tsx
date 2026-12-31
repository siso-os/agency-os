// origin: siso build. A customer's own page, from our side: whose are open, what of our rows they see, the papers they are to sign.
import { useRef, useState } from 'react'
import { Face } from '@siso-blocks/bos'
import { ChevronLeft, FileText, Search, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useOne } from '../base/box.ts'
import type { Site, Thread } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { fold, to, words } from '../base/words.ts'
import { shown } from '../base/phones.ts'
import { mayShow } from './draw.ts'
import { mine as draw } from './pages.ts'
import { canOpen } from './asks.ts'
import { papersOf } from '../doors/keys.ts'
import { change, followable, openPage, siteFor } from './sites.ts'
import { Line, OnOff, Ways } from './ways.tsx'
import { Small } from './window.tsx'

const useT = words(
  { days: 'Days to return after delivery (0 turns returns off)', pause: 'Pause and resume', skip: 'Skip next time', amount: 'Request a new amount', stop: 'Stop future orders', back: 'Outside', name: 'Their own page', follow: 'They follow', steps: 'Steps', see: 'They see', bills: 'Bills', papers: 'Papers', add: 'A page to sign', find: 'Find a customer', nothing: 'Nothing', agreed: 'agreed', signed: 'signed', sent: 'sent', waits: 'not signed yet', heavy: 'This is too long to send as a link.', empty: 'There is nothing on this page yet.', out: 'Take away', all: 'Customers' },
  { days: 'Số ngày được trả hàng sau khi nhận (0 để tắt)', pause: 'Tạm dừng và tiếp tục', skip: 'Bỏ qua kỳ tới', amount: 'Đề nghị đổi số tiền', stop: 'Dừng các kỳ sau', back: 'Trang khách', name: 'Trang riêng của khách', follow: 'Khách theo dõi', steps: 'Các bước', see: 'Khách thấy', bills: 'Hoá đơn', papers: 'Giấy tờ', add: 'Trang cần khách ký', find: 'Tìm khách', nothing: 'Không có', agreed: 'đã đồng ý', signed: 'đã ký', sent: 'đã gửi', waits: 'chưa ký', heavy: 'Nội dung quá dài để gửi liên kết.', empty: 'Trang này chưa có nội dung.', out: 'Bỏ đi', all: 'Khách' },
)
export function Mine({ id }: { id?: string }) {
  const t = useT(), box = useBox(), held = useRef(new Map<string, Site>()), [asked, setAsked] = useState('')
  useAll('site'); useAll('row'); useAll('repeat'); useAll('deal'); useAll('order')
  const threads = useAll('thread').filter(canOpen).sort((a, z) => Number(!!z.page?.on) - Number(!!a.page?.on) || z.at - a.at), site = siteFor(box, 'mine', held.current), set = (part: Partial<Site>) => change(box, site, part), tables = followable(box), table = tables.find((one) => one.id === site.table), picked = threads.find((one) => one.id === id) ?? threads[0]
  const some = threads.filter((one) => fold(`${one.who.name} ${one.who.phone ?? ''} ${one.row ? rowName(box, one.row) : ''}`).includes(fold(asked.trim())))
  return (
    <div className="ws-sheet ws-out">
      <div className="ws-out-with"><div>
        <header className="ws-out-name"><a data-up="" className="ws-quiet" href={to('outside')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><h1>{t.name}</h1><OnOff name={t.name} on={site.on} onChange={(on) => set({ on })} /></header>
        <div className="ws-out-form">
          <Line label={t.follow}><div className="ws-out-chips"><button type="button" aria-pressed={!table} onClick={() => set({ table: undefined, steps: undefined, fields: undefined })}>{t.nothing}</button>{tables.map((one) => <button key={one.id} type="button" aria-pressed={one.id === site.table} onClick={() => { const steps = one.fields.find((field) => field.type === 'choice'); set({ table: one.id, steps: steps?.id, fields: [] }) }}>{one.name}</button>)}</div></Line>
          {table ? <Line label={t.steps}><div className="ws-out-chips">{table.fields.filter((one) => one.type === 'choice').map((one) => <button key={one.id} type="button" aria-pressed={one.id === site.steps} onClick={() => set({ steps: one.id })}>{one.name}</button>)}</div></Line> : null}
          {table ? <Line label={t.see}><div className="ws-out-chips">{table.fields.slice(1).filter((one) => mayShow(one) && one.id !== site.steps).map((one) => <button key={one.id} type="button" aria-pressed={!!site.fields?.includes(one.id)} onClick={() => set({ fields: site.fields?.includes(one.id) ? site.fields.filter((each) => each !== one.id) : [...(site.fields ?? []), one.id] })}>{one.name}</button>)}</div></Line> : null}
          <Line label={t.bills}><OnOff name={t.bills} on={site.bills !== false} onChange={(bills) => set({ bills })} /></Line>
          {isOwner(box.one('person', box.me)) ? <>
            <Line label={t.days}><input aria-label={t.days} type="number" min={0} max={365} defaultValue={site.returnDays ?? 30} onBlur={({ currentTarget: field }) => {
              if (!field.value || !field.validity.valid) field.value = String(site.returnDays ?? 30)
              else if (field.valueAsNumber !== (site.returnDays ?? 30)) set({ returnDays: field.valueAsNumber })
            }} /></Line>
            {(['pause', 'skip', 'amount', 'stop'] as const).map((key) => <Line key={key} label={t[key]}><OnOff name={t[key]} on={site.manage?.[key] === true} onChange={(on) => set({ manage: { ...site.manage, [key]: on } })} /></Line>)}
          </> : null}
        </div>
        <section className="ws-out-people"><h2>{t.all}</h2>{threads.length > 7 ? <label className="ws-out-find"><Search aria-hidden="true" /><input value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} /></label> : null}<ul>{some.slice(0, 40).map((one) => <Customer key={one.id} thread={one} open={one.id === picked?.id} live={site.on} />)}</ul></section>
      </div><aside className="ws-out-beside">{picked ? <Small wide={390} tall={860} to={picked.page?.key ?? 'x'} draw={(on) => draw(on, picked, 'x')} /> : null}</aside></div>
    </div>
  )
}
function Customer({ thread, open, live }: { thread: Thread; open: boolean; live: boolean }) {
  const t = useT(), box = useBox(), { toast } = useToast(), docs = useAll('doc').filter((one) => !one.bin), row = useOne('row', thread.row), older = Object.entries(thread.papers ?? {}); useAll('letter')
  const letters = open ? papersOf(box, thread) : []
  const ask = async (id: string) => {
    const doc = box.one('doc', id), { handle, name } = thread.who; if (!doc) return
    const [{ settled }, { send }, { pageAs }] = await Promise.all([import('../print/here.ts'), import('../print/letters.ts'), import('../print/papers.ts')])
    const made = send(box, { of: 'doc', id, who: name, ...(handle?.includes('@') ? { email: handle } : {}), ...(thread.row ? { row: thread.row } : {}), thread: thread.id, sign: true }, Date.now(), await settled(box, pageAs(box, doc.title, doc.body)))
    if (typeof made === 'string') toast({ type: 'error', title: made === 'heavy' ? t.heavy : t.empty })
  }
  return (
    <li data-open={open || undefined} data-on={!!thread.page?.on}>
      <div><a href={to('outside', 'mine', thread.id)}><Face name={thread.who.name} src={thread.who.photo} size={40} /><span><b>{thread.who.name}</b><small>{row ? rowName(box, row.id) : thread.who.phone ? shown(thread.who.phone) : thread.who.handle}</small></span></a>{thread.page?.on && live ? <Ways to={thread.page.key} name={thread.who.name} bare /> : null}<OnOff name={thread.who.name} on={!!thread.page?.on} onChange={(on) => openPage(box, thread, on)} /></div>
      {open ? <div className="ws-out-papers">
        {letters.map((one) => <PaperLine key={one.id} title={one.sheet.title} href={to('print', one.on.of, one.on.id, one.sheet.kind)} yes={!!one.signed} state={one.signed ? `${t.signed}: ${one.signed.name}` : one.sign ? t.waits : t.sent} {...(one.signed ? {} : { out: t.out, onOut: () => box.patch('letter', one.id, { off: Date.now() }) })} />)}
        {older.map(([id, one]) => <PaperLine key={id} title={one.title} yes={!!one.yes} state={one.yes ? `${t.agreed}: ${one.yes.name}` : t.waits} {...(one.yes ? {} : { out: t.out, onOut: () => { const { [id]: _, ...rest } = thread.papers!; box.patch('thread', thread.id, { papers: rest }) } })} />)}
        <Pop label={t.add} trigger={<button type="button" className="ws-quiet"><FileText aria-hidden="true" />{t.add}</button>}>{(close) => <PickList label={t.add} items={docs.map((one) => ({ id: one.id, label: one.title }))} onPick={(id) => { void ask(id); close() }} />}</Pop>
      </div> : null}
    </li>
  )
}
function PaperLine({ title, href, yes, state, out, onOut }: { title: string; href?: string; yes: boolean; state: string; out?: string; onOut?: () => void }) {
  return <span><FileText aria-hidden="true" />{href ? <a href={href}><b>{title}</b></a> : <b>{title}</b>}<small data-yes={yes || undefined}>{state}</small>{onOut ? <button type="button" aria-label={`${out}: ${title}`} onClick={onOut}><X aria-hidden="true" /></button> : null}</span>
}
