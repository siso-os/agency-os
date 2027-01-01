// origin: siso build. How customers reach us: the wires, the answers that are kept, the messages WhatsApp has agreed to, and the hours.
import { useContext, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Camera, Check, ClipboardCopy, Clock, Globe, Mail, MessageCircle, MessageSquare, Plus, QrCode, RefreshCw, Smartphone, Sparkles, Trash2, Unplug } from 'lucide-react'
import { Button, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Hours, type Saying, type Wire } from '../base/model.ts'
import { Tag } from '../base/parts.tsx'
import { go, to, words } from '../base/words.ts'
import { EveryModule } from '../modules.tsx'
import { isOn, turned } from '../own/block.ts'
import { isOwner } from '../base/line.ts'
import { shown } from '../base/phones.ts'
import { hoursOf, isOpen, isReady } from './threads.ts'
import { useWires } from './use-wires.ts'
import { errorSays } from '../wires/errors.ts'
import { newCustomer } from '../wires/pretend.ts'

const useT = words(
  { back: 'Customers', title: 'How customers reach us', on: 'Connected', off: 'Not connected', here: 'Needs the server', wa: 'WhatsApp', waOfficial: 'Official WhatsApp service', waOfficialGood: 'Best for a verified business number, ready-made templates and high volume.', waPhone: 'Your own phone with a code', waPhoneGood: 'Best for keeping your existing number and chat history. Scan a code once, no business approval.', waPhoneOn: 'Ready in your workspace', waPhoneOff: 'Switched off right now', waPhoneOpen: 'Open WhatsApp', waPhoneTurnOn: 'Turn on and open', mail: 'Customer email', mailLine: 'Forward your address (hello@…) via Resend Inbound or Cloudflare Email Routing. Replies go out through Sending.', mailResend: 'Resend webhook URL', mailCf: 'Cloudflare worker URL', mailAddr: 'Your address (e.g. hello@…)', mailResendKey: 'Resend signing secret (whsec_…)', mailCfKey: 'Cloudflare shared secret', mailNeed: 'Paste at least one signing secret.', mailSendingOnly: 'Your Resend key can only send right now, so incoming mail text stays at Resend. Give it full access under Outside services.', mailOpenServices: 'Open Outside services', messenger: 'Facebook Messenger', messengerLine: 'Uses the shop’s own Facebook Page through Meta. Replies work within 24 hours of a customer message.', ig: 'Instagram Direct', igLine: 'Uses the shop’s own Instagram Professional account through Meta. Replies work within 24 hours of a customer message.', pageId: 'Page or Instagram ID', metaShort: 'Fill in the numeric ID, access token, and app secret.', aiTitle: 'Reply helper privacy', aiLine: 'When switched on, customer text has names, phone numbers, addresses, and bank numbers removed before it is sent out to polish a draft reply. Replies are never sent automatically.', aiOff: 'Off (stays inside this shop only)', aiOn: 'On (removes personal info first)', web: 'Chat on your website', phone: 'A phone to try it on', open: 'Open the phone', connect: 'Connect', again: 'Change the keys', end: 'Disconnect', number: 'Phone number ID', account: 'Business account ID', key: 'Access token', secret: 'App secret', address: 'Address for Meta', check: 'Word for Meta', copy: 'Copy', line: 'One line for your website', put: 'Switch it on', answers: 'Kept answers', add: 'New answer', name: 'Called', words: 'Write {Name} where the name goes', bin: 'Take away', ready: 'Ready messages', fetch: 'Fetch from WhatsApp', yes: 'May go out', asked: 'WhatsApp is reading it', no: 'Not agreed', none: 'WhatsApp has none yet', hours: 'When we answer', from: 'From', until: 'Until', soon: 'Nobody waits longer than', min: 'minutes', now: 'Open now', shut: 'Closed now', short: 'Every line is needed: the two IDs are numbers.', owner: 'An owner sets this' },
  { back: 'Khách', title: 'Khách liên hệ mình thế nào', on: 'Đã kết nối', off: 'Chưa kết nối', here: 'Cần có máy chủ', wa: 'WhatsApp', waOfficial: 'Dịch vụ WhatsApp chính thức', waOfficialGood: 'Phù hợp cho số doanh nghiệp đã xác minh, tin nhắn mẫu và lượng tin lớn.', waPhone: 'Điện thoại của bạn bằng mã quét', waPhoneGood: 'Phù hợp để giữ nguyên số và lịch sử trò chuyện. Quét mã một lần, không cần duyệt doanh nghiệp.', waPhoneOn: 'Đang bật trong không gian làm việc', waPhoneOff: 'Hiện đang tắt', waPhoneOpen: 'Mở WhatsApp', waPhoneTurnOn: 'Bật lên và mở', mail: 'Email khách hàng', mailLine: 'Chuyển tiếp địa chỉ (hello@…) qua Resend Inbound hoặc Cloudflare Email Routing. Thư trả lời đi qua mục Gửi ra ngoài.', mailResend: 'Địa chỉ webhook Resend', mailCf: 'Địa chỉ Cloudflare Worker', mailAddr: 'Địa chỉ email (ví dụ hello@…)', mailResendKey: 'Khoá ký Resend (whsec_…)', mailCfKey: 'Khoá bí mật Cloudflare', mailNeed: 'Hãy dán ít nhất một khoá bí mật.', mailSendingOnly: 'Khoá Resend hiện chỉ có quyền gửi nên nội dung thư đến vẫn ở Resend. Hãy cấp toàn quyền trong mục Dịch vụ bên ngoài.', mailOpenServices: 'Mở Dịch vụ bên ngoài', messenger: 'Facebook Messenger', messengerLine: 'Dùng Trang Facebook của cửa hàng qua Meta. Chỉ trả lời trong vòng 24 giờ từ tin cuối của khách.', ig: 'Instagram Direct', igLine: 'Dùng tài khoản Instagram chuyên nghiệp của cửa hàng qua Meta. Chỉ trả lời trong vòng 24 giờ từ tin cuối của khách.', pageId: 'ID Trang hoặc Instagram', metaShort: 'Cần nhập ID dạng số, mã truy cập và khoá bí mật ứng dụng.', aiTitle: 'Quyền riêng tư khi soạn nháp', aiLine: 'Khi bật, tên khách, số điện thoại, địa chỉ và số tài khoản sẽ được che trước khi gửi đi để viết lại câu trả lời nháp mượt hơn. Không bao giờ tự gửi cho khách.', aiOff: 'Đang tắt (chỉ xử lý trong cửa hàng)', aiOn: 'Đang bật (đã che thông tin riêng trước)', web: 'Chat trên trang web', phone: 'Điện thoại để thử', open: 'Mở điện thoại', connect: 'Kết nối', again: 'Đổi khoá', end: 'Ngắt kết nối', number: 'ID số điện thoại', account: 'ID tài khoản doanh nghiệp', key: 'Mã truy cập', secret: 'Khoá bí mật của ứng dụng', address: 'Địa chỉ cho Meta', check: 'Từ xác nhận cho Meta', copy: 'Chép', line: 'Một dòng cho trang web', put: 'Bật lên', answers: 'Câu trả lời có sẵn', add: 'Câu trả lời mới', name: 'Tên gọi', words: 'Viết {Tên} ở chỗ gọi tên khách', bin: 'Bỏ', ready: 'Tin nhắn mẫu', fetch: 'Lấy từ WhatsApp', yes: 'Được gửi', asked: 'WhatsApp đang duyệt', no: 'Chưa được duyệt', none: 'WhatsApp chưa có tin nào', hours: 'Giờ trả lời khách', from: 'Từ', until: 'Đến', soon: 'Không ai phải chờ quá', min: 'phút', now: 'Đang mở', shut: 'Đang ngoài giờ', short: 'Cần điền đủ các dòng: hai ID là dãy số.', owner: 'Chủ là người đặt mục này' },
)
function Copy({ text, label }: { text: string; label: string }) { const t = useT(), [done, setDone] = useState(false); return <div className="ws-copy"><small>{label}</small><code>{text}</code><button type="button" aria-label={`${t.copy}: ${label}`} title={t.copy} onClick={() => void navigator.clipboard.writeText(text).then(() => setDone(true), () => {})}>{done ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}</button></div> }
function Way({ icon, name, line, on, children }: { icon: ReactNode; name: string; line: string; on?: boolean; children?: ReactNode }) { return <li data-on={on || undefined}><i aria-hidden="true">{icon}</i><div><h3>{name}</h3><p>{line}</p>{children}</div></li> }
export function InboxSettings() {
  const box = useBox(), t = useT(), house = useHouse(), every = useContext(EveryModule), { toast } = useToast(), { wires, load } = useWires(box), owner = isOwner(box.one('person', box.me)), able = !!box.source.wires && owner, [form, setForm] = useState(false), [mailForm, setMailForm] = useState(false), [metaForm, setMetaForm] = useState<'messenger' | 'instagram' | null>(null), [busy, setBusy] = useState(false), sayings = [...useAll('saying')].sort((a, z) => a.name.localeCompare(z.name)), hours = hoursOf(house)
  const of = (wire: Wire) => wires?.find((one) => one.wire === wire), wa = of('whatsapp'), ms = of('messenger'), ig = of('instagram'), mail = of('email'), web = of('web'), here = typeof location === 'undefined' ? '' : location.origin
  const waBlock = every.find((one) => one.id === 'whatsapp'), waPhoneOn = !!waBlock && isOn(house, 'whatsapp'), aiOn = house.inboxAi?.outsideAi === true
  const turnOnPhone = () => { if (!owner || !waBlock) return; box.patch('house', 'house', { places: turned(every, house, 'whatsapp', true) }); go('whatsapp') }
  const run = async (job: () => Promise<unknown>) => { setBusy(true); try { await job(); await load() } catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } setBusy(false) }
  const join = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const given = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)])); void run(async () => { const { why } = await box.source.wires!.join('whatsapp', given); if (why) toast({ type: 'error', title: why === 'short' ? t.short : errorSays(why, house.lang) }); else { setForm(false); await box.source.wires!.fetch() } }) }
  const joinMeta = (channel: 'messenger' | 'instagram') => (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const given = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)])); void run(async () => { const { why } = await box.source.wires!.join(channel, given); if (why) toast({ type: 'error', title: why === 'short' ? t.metaShort : errorSays(why, house.lang) }); else setMetaForm(null) }) }
  const joinMail = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const given = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)])); void run(async () => { const { why } = await box.source.wires!.join('email', given); if (why) toast({ type: 'error', title: t.mailNeed }); else setMailForm(false) }) }
  const none = !box.source.wires ? t.here : owner ? t.off : t.owner, set = (part: Partial<Hours>) => box.patch('house', 'house', { hours: { ...hours, ...part } })
  const day = (n: number) => new Intl.DateTimeFormat(house.lang, { weekday: 'short' }).format(new Date(2024, 0, n))
  return (
    <div className="ws-sheet ws-inbox-set">
      <header><a data-up="" className="ws-quiet" href={to('inbox')}><ArrowLeft aria-hidden="true" />{t.back}</a><h1>{t.title}</h1></header>
      <div className="ws-wa-pair">
        <div className="ws-wa-option" data-on={wa?.on || undefined}>
          <span className="ws-wa-icon" aria-hidden="true"><MessageCircle /></span>
          <div className="ws-wa-copy">
            <h3>{t.waOfficial}</h3>
            <p className="ws-wa-good">{t.waOfficialGood}</p>
            <p className="ws-wa-status">{wa?.on ? shown(wa.line) || t.on : none}</p>
            {wa?.on ? <><Copy label={t.address} text={here + wa.path} />{wa.check ? <Copy label={t.check} text={wa.check} /> : null}</> : null}
            {able ? form ? <form className="ws-wa-form" onSubmit={join}>{(['number', 'account'] as const).map((one) => <label key={one}>{t[one]}<input name={one} className="ws-box" required inputMode="numeric" autoComplete="off" /></label>)}{(['key', 'secret'] as const).map((one) => <label key={one}>{t[one]}<input name={one} className="ws-box" type="password" required={!wa?.on} autoComplete="off" /></label>)}<Button type="submit" size="sm" disabled={busy}>{t.connect}</Button></form> : <footer className="ws-wa-foot"><button type="button" className="ws-do" data-quiet={wa?.on || undefined} onClick={() => setForm(true)}>{wa?.on ? t.again : t.connect}</button>{wa?.on ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => void run(() => box.source.wires!.end('whatsapp'))}><Unplug aria-hidden="true" />{t.end}</button> : null}</footer> : null}
          </div>
        </div>
        {waBlock ? (
          <div className="ws-wa-option" data-on={waPhoneOn || undefined}>
            <span className="ws-wa-icon" aria-hidden="true"><QrCode /></span>
            <div className="ws-wa-copy">
              <h3>{t.waPhone}</h3>
              <p className="ws-wa-good">{t.waPhoneGood}</p>
              <p className="ws-wa-status">{waPhoneOn ? t.waPhoneOn : owner ? t.waPhoneOff : t.owner}</p>
              <footer className="ws-wa-foot">
                {waPhoneOn ? (
                  <a className="ws-do" data-quiet="" href={to('whatsapp')}>{t.waPhoneOpen}</a>
                ) : owner ? (
                  <button type="button" className="ws-do" onClick={turnOnPhone}>{t.waPhoneTurnOn}</button>
                ) : null}
              </footer>
            </div>
          </div>
        ) : null}
      </div>
      <ul className="ws-ways">
        <Way icon={<MessageSquare />} name={t.messenger} on={ms?.on} line={ms?.on ? ms.line || t.on : t.messengerLine}>
          {ms?.on ? <><Copy label={t.address} text={here + ms.path} />{ms.check ? <Copy label={t.check} text={ms.check} /> : null}</> : null}
          {able ? metaForm === 'messenger' ? <form onSubmit={joinMeta('messenger')}><label>{t.pageId}<input name="pageId" className="ws-box" required inputMode="numeric" autoComplete="off" /></label><label>{t.key}<input name="key" type="password" className="ws-box" required={!ms?.on} autoComplete="off" /></label><label>{t.secret}<input name="secret" type="password" className="ws-box" required={!ms?.on} autoComplete="off" /></label><Button type="submit" size="sm" disabled={busy}>{t.connect}</Button></form> : <footer><button type="button" className="ws-do" data-quiet={ms?.on || undefined} onClick={() => setMetaForm('messenger')}>{ms?.on ? t.again : t.connect}</button>{ms?.on ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => void run(() => box.source.wires!.end('messenger'))}><Unplug aria-hidden="true" />{t.end}</button> : null}</footer> : null}
        </Way>
        <Way icon={<Camera />} name={t.ig} on={ig?.on} line={ig?.on ? ig.line || t.on : t.igLine}>
          {ig?.on ? <><Copy label={t.address} text={here + ig.path} />{ig.check ? <Copy label={t.check} text={ig.check} /> : null}</> : null}
          {able ? metaForm === 'instagram' ? <form onSubmit={joinMeta('instagram')}><label>{t.pageId}<input name="pageId" className="ws-box" required inputMode="numeric" autoComplete="off" /></label><label>{t.key}<input name="key" type="password" className="ws-box" required={!ig?.on} autoComplete="off" /></label><label>{t.secret}<input name="secret" type="password" className="ws-box" required={!ig?.on} autoComplete="off" /></label><Button type="submit" size="sm" disabled={busy}>{t.connect}</Button></form> : <footer><button type="button" className="ws-do" data-quiet={ig?.on || undefined} onClick={() => setMetaForm('instagram')}>{ig?.on ? t.again : t.connect}</button>{ig?.on ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => void run(() => box.source.wires!.end('instagram'))}><Unplug aria-hidden="true" />{t.end}</button> : null}</footer> : null}
        </Way>
        <Way icon={<Sparkles />} name={t.aiTitle} on={aiOn} line={t.aiLine}>
          <footer><button type="button" className="ws-do" data-quiet={!aiOn || undefined} disabled={!owner} aria-pressed={aiOn} onClick={() => box.patch('house', 'house', { inboxAi: { outsideAi: !aiOn } })}>{aiOn ? t.aiOn : t.aiOff}</button></footer>
        </Way>
        <Way icon={<Mail />} name={t.mail} on={mail?.on} line={mail?.on ? mail.line || t.on : t.mailLine}>
          {mail?.why === 'sending_only' ? <p className="ws-mail-warn" role="status">{t.mailSendingOnly} <a href={to('settings', 'services')}>{t.mailOpenServices}</a></p> : null}
          {mail?.on || mailForm ? <><Copy label={t.mailResend} text={`${here}/in/email/resend`} /><Copy label={t.mailCf} text={`${here}/in/email/cloudflare`} /></> : null}
          {able ? mailForm ? <form onSubmit={joinMail}><label>{t.mailAddr}<input name="address" type="email" className="ws-box" defaultValue={mail?.line ?? ''} autoComplete="off" /></label><label>{t.mailResendKey}<input name="resendSecret" type="password" className="ws-box" autoComplete="off" /></label><label>{t.mailCfKey}<input name="cloudflareSecret" type="password" className="ws-box" autoComplete="off" /></label><Button type="submit" size="sm" disabled={busy}>{t.connect}</Button></form> : <footer><button type="button" className="ws-do" data-quiet={mail?.on || undefined} onClick={() => setMailForm(true)}>{mail?.on ? t.again : t.connect}</button>{mail?.on ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => void run(() => box.source.wires!.end('email'))}><Unplug aria-hidden="true" />{t.end}</button> : null}</footer> : null}
        </Way>
        <Way icon={<Globe />} name={t.web} on={web?.on} line={web?.on ? t.on : none}>
          {web?.on ? <Copy label={t.line} text={`<script src="${here}${web.path}" async></script>`} /> : null}
          {able ? <footer>{web?.on ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => void run(() => box.source.wires!.end('web'))}><Unplug aria-hidden="true" />{t.end}</button> : <button type="button" className="ws-do" disabled={busy} onClick={() => void run(() => box.source.wires!.join('web', {}))}>{t.put}</button>}</footer> : null}
        </Way>
        <Way icon={<Smartphone />} name={t.phone} on line={t.on}><footer><button type="button" className="ws-do" data-quiet="" onClick={() => go('inbox', (box.all('thread').find((one) => one.wire === 'pretend' && one.state !== 'done') ?? newCustomer(box, house.lang === 'vi' ? 'Khách mới' : 'New customer')).id, 'phone')}>{t.open}</button></footer></Way>
      </ul>
      <section className="ws-opening"><h2>{t.hours}<span data-open={isOpen(house) || undefined}><Clock aria-hidden="true" />{isOpen(house) ? t.now : t.shut}</span></h2>
        <fieldset disabled={!owner}><div role="group" aria-label={t.hours}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <button key={n} type="button" aria-pressed={hours.days.includes(n)} onClick={() => set({ days: hours.days.includes(n) ? hours.days.filter((one) => one !== n) : [...hours.days, n].sort() })}>{day(n)}</button>)}</div>
          <p><TimeBox aria-label={t.from} required value={hours.from} onChange={(event) => { if (event.target.value) set({ from: event.target.value }) }} /><b aria-hidden="true" /><TimeBox aria-label={t.until} required value={hours.until} onChange={(event) => { if (event.target.value) set({ until: event.target.value }) }} /></p>
          <label>{t.soon}<input type="number" min={1} max={2880} value={hours.soon} onChange={(event) => { const n = Number(event.target.value); if (n >= 1) set({ soon: Math.min(2880, Math.round(n)) }) }} />{t.min}</label></fieldset></section>
      <section><h2>{t.answers}<button type="button" className="ws-quiet" onClick={() => box.put('saying', { id: newId(), name: '', words: '', by: box.me, at: Date.now() })}><Plus aria-hidden="true" />{t.add}</button></h2>
        <ul className="ws-sayings">{sayings.filter((one) => !isReady(one)).map((one) => <Kept key={one.id} one={one} />)}</ul></section>
      <section><h2>{t.ready}{able && wa?.on ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => void run(() => box.source.wires!.fetch())}><RefreshCw aria-hidden="true" />{t.fetch}</button> : null}</h2>
        <ul className="ws-sayings" data-ready="">{sayings.filter(isReady).map((one) => <li key={one.id}><header><b>{one.name}</b><small>{one.ready!.lang}</small><Tag choice={{ id: one.ready!.state, label: t[one.ready!.state], tone: ({ yes: 'ok', asked: 'info', no: 'crit' } as const)[one.ready!.state] }} dot /></header><p>{one.words.split(/(\{\{\s*\w+\s*\}\})/).map((part, n) => (part.startsWith('{{') ? <i key={n}>{part.replace(/[{}\s]/g, '')}</i> : part))}</p></li>)}{sayings.some(isReady) ? null : <li className="ws-none">{t.none}</li>}</ul></section>
    </div>
  )
}
function Kept({ one }: { one: Saying }) {
  const box = useBox(), t = useT(), set = (part: Partial<Saying>) => box.patch('saying', one.id, { ...part, at: Date.now() })
  return <li><header><input value={one.name} placeholder={t.name} aria-label={t.name} autoFocus={!one.name && !one.words} onChange={(event) => set({ name: event.target.value })} /><button type="button" aria-label={`${t.bin}: ${one.name}`} title={t.bin} onClick={() => box.drop('saying', one.id)}><Trash2 aria-hidden="true" /></button></header><span className="ws-name ws-long" data-words={`${one.words || t.words}\u200b`}><textarea rows={2} value={one.words} placeholder={t.words} aria-label={`${one.name}`} onChange={(event) => set({ words: event.target.value })} /></span></li>
}
