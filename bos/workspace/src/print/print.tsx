// origin: siso build. A paper, as it will come out: print it, keep it as a PDF, or send it as a link that can be read and signed.
import { useMemo, useState } from 'react'
import { ArrowLeft, Ban, Download, ExternalLink, Link2, Mail, Printer, RotateCcw, SendHorizontal, TriangleAlert } from 'lucide-react'
import { Button, DateBox, useToast } from '@siso-blocks/bos/ui'
import { TurnIcon } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Letter } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Do } from '../base/do.tsx'
import { Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { late } from '../base/late.ts'
import { isOver } from '../doors/keys.ts'
import { addressFor, useCopied } from '../doors/use-window.ts'
import { billSum } from '../money/sums.ts'
import { emailOf } from '../buying/mail.ts'
import { place } from '../buying/acts.ts'
import { dayKey } from '../fields/values.ts'
import { asSent, changed, lettersOf, proofOf, send, SIGNED } from './letters.ts'
import { ONLY_PRINTS, kindSays, kindsOf, paperOf, type PaperOf } from './papers.ts'
import { canonical, type PaperKind, type Sheet, type Size } from './sheet.ts'
import { Pages } from './sheet.tsx'
import { useShown } from './use-print.ts'
import { Went } from './went.tsx'
import './print.css'

const LabelsPage = late(() => import('./labels.tsx'))
const useT = words(
  { back: 'Back', noPaper: 'Pick a paper to print', noPaperLine: 'Open an order, invoice, quote, or purchase to print or send it.', openOrders: 'Go to Orders', print: 'Print', save: 'Save PDF', send: 'Send as link', link: 'Link', anew: 'Send anew', what: 'Which paper', size: 'Paper size', roll: '80mm', who: 'For whom', email: 'Email, if you have it', until: 'It holds until', sign: 'They sign it', signLine: 'Their name, the time and what they saw are kept with it.', make: 'Make the link', made: 'The link is ready', copy: 'Copy link', copied: 'Copied', mail: 'Write an email', open: 'See what they see', shut: 'Shut the link', again: 'Open it again', gone: 'This is not here any more.', none: 'There is nothing on this page yet.', heavy: 'This is too long to send as a link. Save it as a PDF.', lost: 'The letters {letters} are not in the font of the paper. A question mark stands in their place.', changed: 'It was changed after it was sent. They still see what you sent.', over: 'Its last day went by without a signature.', draft: 'It is a draft. With the link it counts as sent and stays as it is.', orders: 'With the link it counts as ordered, and is awaited from now on.', twin: 'It cannot be ordered like this. Open the purchase: something is missing on it, or the same is ordered already.', mailWords: 'Hello,\n\nhere is {title}:\n{link}\n\n{house}', drawing: 'Drawing the paper', settings: 'Letterhead' },
  { back: 'Quay lại', noPaper: 'Chọn một giấy tờ để in', noPaperLine: 'Mở một đơn hàng, hoá đơn, báo giá hoặc phiếu mua để in hoặc gửi.', openOrders: 'Mở Đơn hàng', print: 'In', save: 'Lưu PDF', send: 'Gửi liên kết', link: 'Liên kết', anew: 'Gửi bản mới', what: 'Loại giấy', size: 'Khổ giấy', roll: 'Bill 80mm', who: 'Gửi cho ai', email: 'Email, nếu có', until: 'Có hiệu lực đến', sign: 'Cần họ ký', signLine: 'Tên họ, thời điểm và nội dung họ đã xem được lưu cùng.', make: 'Tạo liên kết', made: 'Liên kết đã sẵn sàng', copy: 'Chép liên kết', copied: 'Đã chép', mail: 'Viết email', open: 'Xem như họ thấy', shut: 'Đóng liên kết', again: 'Mở lại', gone: 'Mục này không còn nữa.', none: 'Trang này chưa có nội dung.', heavy: 'Nội dung quá dài để gửi liên kết. Hãy lưu thành PDF.', lost: 'Phông chữ của giấy không có các chữ {letters}. Dấu hỏi được in thay vào đó.', changed: 'Nội dung đã sửa sau khi gửi. Họ vẫn thấy bản bạn đã gửi.', over: 'Đã quá hạn mà chưa ký.', draft: 'Đây là bản nháp. Khi có liên kết, nó được tính là đã gửi và không đổi nữa.', orders: 'Khi có liên kết, phiếu được tính là đã đặt và bắt đầu chờ hàng.', twin: 'Chưa đặt được. Hãy mở phiếu: còn thiếu thông tin, hoặc đã có phiếu đặt đúng số hàng này.', mailWords: 'Xin chào,\n\nđây là {title}:\n{link}\n\n{house}', drawing: 'Đang vẽ trang giấy', settings: 'Tiêu đề thư' },
)
const HOME = { bill: 'money', order: 'orders', buy: 'buying', doc: 'docs', table: 'tables', payrun: 'pay', week: 'time' } as const
const month = (days: number) => dayKey(Date.now() + days * 86_400_000)

export default function PrintPage({ path: [of = '', id = '', kind] }: { path: string[] }) {
  const t = useT()
  if (of === 'labels') return <LabelsPage table={id} {...(kind ? { picked: kind } : {})} />
  if (!of) return <div data-asks-first style={{ display: 'contents' }}><NotHere title={t.noPaper} line={t.noPaperLine} back={['orders']} backLabel={t.openOrders} /></div>
  return of in HOME ? <PaperPage key={`${of}/${id}`} of={of as PaperOf} id={id} asked={kind} /> : <NotHere title={t.gone} back={['home']} backLabel={t.back} />
}
function PaperPage({ of, id, asked }: { of: PaperOf; id: string; /** Which paper of it. Of a table: which view; of a month's pay: whose. */ asked?: string }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), all = [useAll('letter'), useAll('bill'), useAll('order'), useAll('payment'), useAll('doc'), useAll('row'), useAll('table'), useAll('payrun'), useAll('week'), useAll('person'), useAll('buy'), useAll('pair')], alone = ONLY_PRINTS.has(of), kinds = kindsOf(box, of, id), sent = alone ? [] : lettersOf(box, of, id), kind = kinds.find((one) => one === asked) ?? kinds[0] ?? sent[0]?.sheet.kind
  const letter = sent.find((one) => one.sheet.kind === kind), [until, setUntil] = useState(() => (kind === 'quote' ? month(30) : '')), [size, setSize] = useState<Size>(() => house.paper?.size ?? 'A4'), [making, setMaking] = useState<'save' | 'print'>(), live = letter && !letter.off ? letter : undefined
  const now = useMemo(() => paperOf(box, { of, id, size, ...(kind ? { kind } : {}), ...(alone && asked ? { view: asked } : {}), ...(kind === 'quote' && (live?.until ?? until) ? { until: live?.until ?? until } : {}) }), [box, of, id, asked, kind, until, size, live, house, ...all]), moved = !!live && !live.signed && changed(box, live), baseSheet = live && !moved ? live.sheet : now, sheet = baseSheet && baseSheet.size !== size ? { ...baseSheet, size } : baseSheet, proof = live?.signed ? proofOf(box, live) : undefined
  const shown = useShown(sheet ? `${canonical(sheet)}${proof ? live!.id : ''}` : '', async () => { const { preview } = await import('./here.ts'); return Promise.all([sheet, proof].filter((one): one is Sheet => !!one).map((one) => preview(box, one))) })
  if (!sheet) return <NotHere title={t.gone} back={[HOME[of]]} backLabel={t.back} />
  const signed = !!live?.signed && !moved
  // A file takes a moment to make. The button that was pressed says so, and a second press does not make it twice.
  const file = async (how: 'save' | 'print') => {
    if (making) return
    setMaking(how)
    try {
      const here = await import('./here.ts')
      if (signed) await (how === 'save' ? here.saveLetter(box, live!) : here.printLetter(box, live!))
      else await (how === 'save' ? here.savePaper(box, sheet) : here.printPaper(box, sheet))
    } finally { setMaking(undefined) }
  }
  const goBack = of === 'table' ? to('tables', id, asked) : of === 'week' ? to('time', 'week', ...id.split(' ')) : of === 'payrun' ? (asked && asked !== box.me ? to('pay', id.slice(0, 7), asked) : to('pay', id)) : to(HOME[of], id)
  return (
    <div className="ws-print">
      <header>
        <a data-up="" className="ws-quiet" href={goBack}><ArrowLeft aria-hidden="true" />{t.back}</a>
        {kinds.length > 1 ? <nav className="ws-two ws-print-kinds" aria-label={t.what}>{kinds.map((one) => <a key={one} href={to('print', of, id, one)} aria-current={one === kind ? 'true' : undefined}>{kindSays(one, house.lang)}</a>)}</nav> : null}
        {of === 'bill' || of === 'order' ? <div className="ws-two ws-print-sizes" role="group" aria-label={t.size}>{(['A4', 'A5', '80mm'] as const).map((one) => <button key={one} type="button" aria-pressed={size === one} onClick={() => setSize(one)}>{one === '80mm' ? t.roll : one}</button>)}</div> : null}
        <div>
          <button type="button" className="ws-quiet" aria-busy={making === 'print'} onClick={() => void file('print')}><Printer aria-hidden="true" /><span>{t.print}</span></button>
          {of === 'table' || of === 'payrun' || of === 'week' || signed ? <Do icon={<Download aria-hidden="true" />} label={t.save} aria-busy={making === 'save'} onClick={() => void file('save')} /> : <><button type="button" className="ws-quiet" aria-busy={making === 'save'} onClick={() => void file('save')}><Download aria-hidden="true" /><span>{t.save}</span></button>
            {live && !moved ? <LinkPop letter={live} /> : <SendPop of={of} id={id} kind={kind!} sheet={now!} until={until} onUntil={setUntil} instead={live} onNo={(why) => toast({ type: 'error', title: why === 'twin' ? t.twin : why === 'heavy' ? t.heavy : t.none })} />}</>}
        </div>
      </header>
      {of !== 'table' && of !== 'payrun' && of !== 'week' ? <Went of={of} id={id} {...(letter ? { letter } : {})} all /> : null}
      {moved ? <p className="ws-print-note">{t.changed} {live ? <LinkPop letter={live} quiet /> : null}</p> : null}
      {live && !moved && isOver(live, dayKey(Date.now())) ? <p className="ws-print-note" data-bad="">{t.over}</p> : null}
      {letter?.off && !letter.signed ? <p className="ws-print-note">{letter.who ? `${letter.who}. ` : ''}<button type="button" className="ws-quiet" onClick={() => box.patch('letter', letter.id, { off: undefined })}><RotateCcw aria-hidden="true" />{t.again}</button></p> : null}
      {shown?.lost.length ? <p className="ws-print-note" data-bad=""><TriangleAlert aria-hidden="true" />{t.lost.replace('{letters}', shown.lost.slice(0, 12).join(' '))}</p> : null}
      {shown ? <Pages pages={shown.pages} urls={shown.urls} name={sheet.title} /> : <div className="ws-print-pages" aria-busy="true" aria-label={t.drawing}><i /></div>}
    </div>
  )
}
function SendPop({ of, id, kind, sheet, until, onUntil, instead, onNo }: { of: Exclude<PaperOf, 'table' | 'payrun' | 'week'>; id: string; kind: PaperKind; sheet: Sheet; until: string; onUntil: (day: string) => void; instead?: Letter; onNo: (why: 'none' | 'heavy' | 'twin') => void }) {
  const box = useBox(), t = useT(), house = useHouse(), bill = of === 'bill' ? box.one('bill', id) : undefined, order = of === 'order' ? box.one('order', id) : undefined, buy = of === 'buy' ? box.one('buy', id) : undefined, theirs = bill ?? (order && box.all('bill').find((one) => one.order === order.id)), draft = bill?.state === 'draft', can = SIGNED.has(kind)
  const [who, setWho] = useState(instead?.who ?? bill?.who ?? order?.who ?? buy?.who ?? ''), [email, setEmail] = useState(instead?.email ?? theirs?.email ?? emailOf(box, buy?.from) ?? ''), [sign, setSign] = useState(instead ? !!instead.sign : kind === 'quote' || kind === 'doc'), [busy, setBusy] = useState(false), ready = !!who.trim() && (!bill || billSum(bill).all > 0)
  const make = async () => {
    setBusy(true)
    try {
      if (draft) box.patch('bill', id, asSent(house))
      // With the link it is ordered: what they already owe us is not ordered twice.
      if (buy && place(box, id)) { onNo('twin'); return }
      const { settled } = await import('./here.ts'), wish = { of, id, kind, ...(kind === 'quote' && until ? { until } : {}) }, now = Date.now(), fresh = draft ? paperOf(box, { ...wish, now }) ?? sheet : paperOf(box, { ...wish, now }) ?? sheet, row = bill?.row ?? order?.row ?? buy?.from ?? instead?.row
      const made = send(box, { ...wish, who, ...(email ? { email } : {}), ...(row ? { row } : {}), ...(instead?.thread ? { thread: instead.thread } : {}), sign: can && sign, ...(instead ? { instead: instead.id } : {}) }, now, await settled(box, fresh)); if (typeof made === 'string') onNo(made)
    } finally { setBusy(false) }
  }
  return (
    <Pop label={instead ? t.anew : t.send} align="end" className="ws-print-pop" trigger={<Do icon={<SendHorizontal aria-hidden="true" />} label={instead ? t.anew : t.send} />}>
      <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); if (ready && !busy) void make() }}>
        <label htmlFor="ws-print-who">{t.who}</label><input id="ws-print-who" className="ws-box" value={who} required autoComplete="off" onChange={(event) => setWho(event.target.value)} />
        <label htmlFor="ws-print-email">{t.email}</label><input id="ws-print-email" className="ws-box" type="email" value={email} autoComplete="off" onChange={(event) => setEmail(event.target.value)} />
        {kind === 'quote' ? <><label htmlFor="ws-print-until">{t.until}</label><DateBox id="ws-print-until" className="ws-box" min={month(0)} value={until} onChange={(event) => onUntil(event.target.value)} /></> : null}
        {can ? <label className="ws-print-sign"><input type="checkbox" checked={sign} onChange={(event) => setSign(event.target.checked)} /><span><b>{t.sign}</b><small>{t.signLine}</small></span></label> : null}
        {draft ? <p>{t.draft}</p> : buy ? <p>{t.orders}</p> : null}
        <footer><Button type="submit" size="sm" disabled={!ready || busy}>{t.make}</Button></footer>
      </form>
    </Pop>
  )
}
function LinkPop({ letter, quiet }: { letter: Letter; quiet?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), link = addressFor(box, letter.key), [copied, copy] = useCopied(link), [open, setOpen] = useState(() => Date.now() - letter.at < 4_000)
  const mail = `mailto:${encodeURIComponent(letter.email ?? '')}?subject=${encodeURIComponent(`${letter.sheet.title}, ${house.name}`)}&body=${encodeURIComponent(t.mailWords.replace('{title}', letter.sheet.title).replace('{link}', link).replace('{house}', house.name))}`
  return (
    <Pop label={t.link} align="end" className="ws-print-pop" open={open} onOpen={setOpen} trigger={quiet ? <button type="button" className="ws-quiet"><Link2 aria-hidden="true" />{t.link}</button> : <Do icon={<Link2 aria-hidden="true" />} label={t.link} />}>{(close) => <div className="ws-print-link">
      <p><b>{letter.who}</b><small>{link}</small></p>
      <Button size="sm" onClick={copy}><TurnIcon from="copy" to="done" on={copied} size={16} tone="plain" />{copied ? t.copied : t.copy}</Button>
      <a className="ws-quiet" href={mail}><Mail aria-hidden="true" />{t.mail}</a>
      <a className="ws-quiet" href={link} target={box.source.rules ? '_blank' : undefined} rel="noreferrer"><ExternalLink aria-hidden="true" />{t.open}</a>
      {letter.signed ? null : <button type="button" className="ws-quiet" data-danger="" onClick={() => { box.patch('letter', letter.id, { off: Date.now() }); close() }}><Ban aria-hidden="true" />{t.shut}</button>}
    </div>}</Pop>
  )
}
