// origin: siso build. The customer's side of the counter: the code they pay with beside the cashier, the phone turned round to them, and the sheet
// that gives a tablet its address.
import { useState } from 'react'
import { ExternalLink, MonitorSmartphone, RefreshCw, X } from 'lucide-react'
import { Button, buttonVariants, Dialog, DialogContent, DialogTitle, Switch, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { CopyAddress, QrPicture } from './qr.tsx'
import { useCounter, useHere } from './use.ts'
import { exact, fill } from './said.ts'
import { shownHtml, shownOf, type Showing, type Shown, type ShownQr } from './shown.ts'
import { NOTHING, useScreenOn, useShown, type Told } from './show.ts'
import './shown.css'

export const useScreenWords = words(
  { screen: 'Customer screen', why: 'The customer sees the products, the total and the code to pay with. Never whose sale it is, notes or costs.', on: 'Tell a screen from this till', open: 'Open this on a tablet that faces the customer and leave it open. It follows {till} by itself.', here: 'Open on this computer', copy: 'Copy the address', copied: 'Copied', wait: 'Getting the address…', none: 'The address did not come. Check the connection and try again.', demo: 'This sample has no server, so a second device has no address here. Below is what they see.', preview: 'What they see now', later: 'What they will see once it is on', off: 'It is off: the screen does not follow this till until you switch it on.', show: 'Show the customer', back: 'Back to the till', pays: '{sum} by transfer', look: 'Take the payment once the money is in your account.', noCode: 'The code could not be made. Check the bank account in Settings, or take the transfer without it.', drawing: 'Making the code…', ref: 'Message', anew: 'Give it a new address', anewWhy: 'The address it has now stops at once, also on a tablet that has it open.', anewDone: 'Open the new address on the tablet.' },
  { screen: 'Màn hình khách', why: 'Khách thấy sản phẩm, tổng tiền và mã để thanh toán. Không bao giờ thấy tên khách, ghi chú hay giá vốn.', on: 'Gửi lên màn hình từ quầy này', open: 'Mở địa chỉ này trên máy tính bảng quay về phía khách và cứ để mở. Màn hình tự theo {till}.', here: 'Mở trên máy này', copy: 'Sao chép địa chỉ', copied: 'Đã sao chép', wait: 'Đang lấy địa chỉ…', none: 'Chưa lấy được địa chỉ. Hãy kiểm tra kết nối rồi thử lại.', demo: 'Bản mẫu này không có máy chủ nên chưa có địa chỉ cho thiết bị thứ hai. Bên dưới là những gì khách thấy.', preview: 'Khách đang thấy', later: 'Khách sẽ thấy khi bật', off: 'Đang tắt: màn hình chưa theo quầy này cho tới khi bật lên.', show: 'Đưa khách xem', back: 'Về quầy', pays: '{sum} chuyển khoản', look: 'Hãy nhận thanh toán khi tiền đã về tài khoản.', noCode: 'Chưa tạo được mã. Hãy kiểm tra tài khoản ngân hàng trong Cài đặt, hoặc nhận chuyển khoản không cần mã.', drawing: 'Đang tạo mã…', ref: 'Nội dung', anew: 'Đổi địa chỉ mới', anewWhy: 'Địa chỉ đang dùng sẽ ngừng ngay, kể cả trên máy tính bảng đang mở.', anewDone: 'Hãy mở địa chỉ mới trên máy tính bảng.' },
)

/** What they see, exactly: the same markup the tablet draws. */
export function Seen({ shown }: { shown: Shown }) { const house = useHouse(); return <div className="ws-till-seen" dangerouslySetInnerHTML={{ __html: shownHtml(house, shown) }} /> }

/** The whole glass for the customer: for whoever sells with one phone and turns it round. */
export function FaceThem({ shown }: { shown: Shown }) {
  const t = useScreenWords(), [open, setOpen] = useState(false)
  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}><MonitorSmartphone aria-hidden="true" />{t.show}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="ws-till-face" showCloseButton={false}><DialogTitle className="sr-only">{t.show}</DialogTitle><Seen shown={shown} /><button type="button" className="ws-till-face-shut" onClick={() => setOpen(false)}><X aria-hidden="true" />{t.back}</button></DialogContent></Dialog>
  </>
}

/** Beside the cashier while they pay by transfer: the same code the customer has in front of them. */
export function PayCode({ told, currency, wanted }: { told: Told; currency: string; /** There should be one. */ wanted: boolean }) {
  const t = useScreenWords(), qr: ShownQr | undefined = told.shown?.qr
  if (!wanted) return null
  if (!qr) return <p className="ws-pos-note" role="status">{told.failed || told.shown ? t.noCode : t.drawing}</p>
  return <div className="ws-till-code" data-till-code={qr.ref}><QrPicture text={qr.payload} label={fill(t.pays, { sum: exact(qr.amount, currency) })} /><div><strong>{fill(t.pays, { sum: exact(qr.amount, currency) })}</strong><span>{qr.bank} · {qr.account}</span><span>{qr.holder}</span><span>{t.ref}: <b className="whitespace-nowrap">{qr.ref}</b></span></div><FaceThem shown={told.shown!} /><p className="ws-pos-note">{t.look}</p></div>
}

/** The sheet that gives a screen its address. While the switch is off nothing of the sale goes out for it: what they would see is worked out here. */
export function Screen() {
  const t = useScreenWords(), box = useBox(), house = useHouse(), me = useMe(), { toast } = useToast(), [here] = useHere(), [on, setOn] = useScreenOn(), [{ basket }] = useCounter()
  const said: Showing = { stage: basket.lines.length ? 'cart' : 'idle', basket: { lines: basket.lines, ...(basket.off ? { off: basket.off } : {}), ...(basket.taxIn ? { taxIn: true } : {}) } }
  const told = useShown(on ? said : NOTHING, on || 'once'), [last, setLast] = useState(''), [anew, setAnew] = useState<{ was: string; now: string }>(), [busy, setBusy] = useState(false)
  if (told.url && told.url !== last) setLast(told.url)
  // What the till heard last still says the old address, until it speaks again.
  const link = anew?.was === last ? anew.now : last, renew = box.source.screenAnew
  const change = async () => { setBusy(true); try { const { url } = await renew!(here); setAnew({ was: last, now: url }); toast({ type: 'success', title: t.anewDone }) } catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : t.none }) } finally { setBusy(false) } }
  const demo = !!told.shown && !link, shown = on ? told.shown : shownOf(said, house.currency, house.till?.round)
  return <div className="ws-pos-form">
    <p className="ws-pos-note">{t.why}</p>
    {demo ? <p className="ws-pos-note" role="status">{t.demo}</p> : <>
      <label className="ws-pos-check"><Switch checked={on} hideLabel label={t.on} onCheckedChange={setOn} />{t.on}</label>
      {on ? null : <p className="ws-pos-note" role="status">{t.off}</p>}
      {link ? <div className="ws-till-code" data-till-screen=""><QrPicture text={link} label={t.screen} /><div><p>{fill(t.open, { till: here })}</p><CopyAddress className={buttonVariants({ variant: 'outline' })} link={link} copy={t.copy} copied={t.copied} onCopy={() => setOn(true)} /><Button type="button" variant="outline" onClick={() => { setOn(true); window.open(link, 'ws-till-screen', 'noopener') }}><ExternalLink aria-hidden="true" />{t.here}</Button>{renew && isOwner(me) ? <><Button type="button" variant="outline" disabled={busy} onClick={() => void change()}><RefreshCw aria-hidden="true" />{t.anew}</Button><p className="ws-pos-note">{t.anewWhy}</p></> : null}</div></div> : <p className="ws-pos-note" role="status">{told.failed ? t.none : t.wait}</p>}
    </>}
    {shown ? <figure className="ws-till-small"><figcaption>{on || demo ? t.preview : t.later}</figcaption><div inert><Seen shown={shown} /></div></figure> : null}
  </div>
}
