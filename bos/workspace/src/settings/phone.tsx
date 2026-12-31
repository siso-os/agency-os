// origin: siso build. The business on your phone: an icon of its own, a code that signs the phone in, and what it is told while it lies
// in a pocket. Beside it the phone itself, with something that really waits for you: press Yes on it, that is all there is to it.
import { useMemo, useState } from 'react'
import { BellRing, Check, QrCode, Smartphone, SquarePlus, Upload, X } from 'lucide-react'
import { Button, Switch, getLocale, intlLocale, useToast } from '@siso-blocks/bos/ui'
import { frameOf } from '@siso-blocks/bos'
import { asksOf } from '../asks.ts'
import { putHere, showOne, tellHere, untellHere, useDevice, wantHere } from '../base/app.ts'
import { useBox, useHouse } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Ground } from '../base/parts.tsx'
import { Marked } from '../base/marked.tsx'
import { when, words } from '../base/words.ts'
import { code, codePath } from '../doors/qr.ts'
import { Chats } from '../chat/chats.tsx'
import { useIcon, usePhones, useSteps, useWay } from './use-phone.ts'
import './phone.css'

const useT = words(
  { title: '{name} on your phone', line: 'With its own icon. It tells you what waits for you, and you answer without opening it.', scan: 'Point your phone\'s camera here', scanIn: 'It opens {name} there, and you are signed in.', scanDemo: 'It opens this workspace there.', show: 'Show the code', hold: 'It signs in as you, so show it to nobody else.', once: 'It works once, until {day}.', another: 'Another code', came: '{phone} is in', cameLine: 'Go on there: this page is open on it.', bad: 'The code could not be made. Try again.',
    put: 'Put it on your home screen', putHere: 'Put it on this phone', putPc: 'Make it a program on this computer', onIt: 'It has its own icon here', share: 'Press Share, below the page', add: 'Choose Add to Home Screen', open: 'Open it from there', menu: 'Open the menu of your browser', addMenu: 'Choose Add to home screen',
    tell: 'Tell me on this phone', tellPc: 'Tell me on this computer', tellWhy: 'When something waits and you are not looking.', turns: 'One moment…', first: 'Put it on your home screen first, then turn this on there.', refused: 'Your browser was told to show no notices from here. Allow them in its settings for this site.', never: 'This browser cannot show notices.', asks: 'What waits for you', words: 'What is said to you', night: 'No sound at night', nightWhy: 'From 22:00 to 07:00.', one: 'Show me one', sent: 'Sent. Look at your notices.', others: 'Also told', drop: 'Stop', failed: 'That did not work. Try again.',
    now: 'now', yes: 'Yes', no: 'No', done: 'Answered', sample: 'Hana: Days off', sampleLine: 'Friday, for a wedding' },
  { title: '{name} trên điện thoại', line: 'Có biểu tượng riêng. Nó báo việc đang chờ bạn, và bạn trả lời mà không cần mở ra.', scan: 'Hướng máy ảnh điện thoại vào đây', scanIn: '{name} sẽ mở trên đó và bạn đã đăng nhập sẵn.', scanDemo: 'Không gian này sẽ mở trên đó.', show: 'Hiện mã', hold: 'Mã này đăng nhập bằng tên bạn, đừng cho ai khác xem.', once: 'Dùng được một lần, đến {day}.', another: 'Mã khác', came: '{phone} đã vào', cameLine: 'Tiếp tục trên đó: trang này đang mở sẵn.', bad: 'Chưa tạo được mã. Hãy thử lại.',
    put: 'Đưa ra màn hình chính', putHere: 'Đưa vào điện thoại này', putPc: 'Cài thành ứng dụng trên máy này', onIt: 'Đã có biểu tượng riêng ở đây', share: 'Bấm Chia sẻ, bên dưới trang', add: 'Chọn Thêm vào MH chính', open: 'Mở từ đó', menu: 'Mở menu của trình duyệt', addMenu: 'Chọn Thêm vào màn hình chính',
    tell: 'Báo trên điện thoại này', tellPc: 'Báo trên máy này', tellWhy: 'Khi có việc chờ mà bạn không nhìn vào.', turns: 'Chờ một chút…', first: 'Hãy đưa ra màn hình chính trước, rồi bật ở đó.', refused: 'Trình duyệt đang chặn thông báo của trang này. Hãy cho phép trong cài đặt của trang.', never: 'Trình duyệt này không hiện được thông báo.', asks: 'Việc đang chờ bạn', words: 'Ai nhắn cho bạn', night: 'Ban đêm không kêu', nightWhy: 'Từ 22:00 đến 07:00.', one: 'Cho xem một cái', sent: 'Đã gửi. Hãy xem thông báo.', others: 'Cũng được báo', drop: 'Dừng', failed: 'Chưa được. Hãy thử lại.',
    now: 'bây giờ', yes: 'Đồng ý', no: 'Không', done: 'Đã trả lời', sample: 'Hana: Xin nghỉ', sampleLine: 'Thứ Sáu, đi đám cưới' },
)
const Code = ({ of }: { of: string }) => { const grid = code(of), n = grid.length + 8; return <svg viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label="QR"><rect width={n} height={n} fill="#fff" /><path d={codePath(grid)} fill="#0c1220" /></svg> }

export default function OnPhone() {
  const box = useBox(), house = useHouse(), t = useT(), device = useDevice(), { toast } = useToast(), { way, came, wrong, make } = useWay(), { list, drop } = usePhones(device.phone), small = device.kind !== 'computer', served = !!box.source.phones
  const named = (text: string) => text.replace('{name}', house.name), wants = device.phone?.wants
  // The phone's maker takes some seconds over it the first time: the switch goes over at once and says so.
  const [turns, setTurns] = useState<boolean | null>(null)
  const tell = async (on: boolean) => { setTurns(on); try { if (on) await tellHere(box); else await untellHere(box) } catch { toast({ type: 'error', title: t.failed }) } finally { setTurns(null) } }
  const one = async () => { try { if (await tellHere(box) !== 'yes') return; await showOne(box); toast({ type: 'success', title: t.sent }) } catch { toast({ type: 'error', title: t.failed }) } }
  const why = device.told === 'no' ? t.refused : device.told === 'never' ? t.never : device.told === 'app' ? t.first : null, can = !why
  return (<>
    <div className="ws-pocket">
      <div className="ws-pocket-do">
        <header><h3>{named(t.title)}</h3><p>{t.line}</p></header>
        {small ? null : <section className="ws-pocket-scan">
          {came ? <span className="ws-pocket-came"><Marked id="emptyDone" icon={<Check aria-hidden="true" />} size={56} /></span> : way ? <Code of={way.link} /> : <button type="button" className="ws-pocket-hidden" onClick={make}><Marked id="phoneDevice" icon={<QrCode aria-hidden="true" />} size={56} />{t.show}</button>}
          <div><b>{came ? t.came.replace('{phone}', came.where || t.tell) : t.scan}</b><p>{came ? t.cameLine : make ? (way?.until ? t.once.replace('{day}', when(way.until)) : named(t.scanIn)) : t.scanDemo}</p>{make && !came ? <p>{t.hold}</p> : null}{make && (way || came) ? <button type="button" className="ws-quiet" onClick={make}>{t.another}</button> : null}{wrong ? <p role="alert">{t.bad}</p> : null}</div>
        </section>}
        {device.app ? <p className="ws-pocket-on"><Check aria-hidden="true" />{t.onIt}</p>
          : device.offers ? <Button variant={small ? undefined : 'outline'} size={small ? undefined : 'sm'} className="ws-pocket-put" onClick={() => void putHere()}><Smartphone aria-hidden="true" />{small ? t.putHere : t.putPc}</Button>
          : small ? <section className="ws-pocket-steps"><h4>{t.put}</h4><ol>{(device.kind === 'iphone' ? [[<Upload key="i" />, t.share], [<SquarePlus key="i" />, t.add], [<Smartphone key="i" />, t.open]] : [[<i key="i">⋮</i>, t.menu], [<SquarePlus key="i" />, t.addMenu], [<Smartphone key="i" />, t.open]] as const).map(([icon, said], n) => <li key={n}><span aria-hidden="true">{icon}</span>{said}</li>)}</ol></section> : null}
        <section className="ws-pocket-tell">
          {served ? <Switch label={small ? t.tell : t.tellPc} why={why ?? (turns ? t.turns : t.tellWhy)} checked={turns ?? !!device.phone} disabled={!can || turns !== null} onCheckedChange={(on) => void tell(on)} /> : why ? <p>{why}</p> : null}
          {wants ? <div>{([['asks', t.asks], ['words', t.words], ['night', t.night, t.nightWhy]] as const).map(([id, label, line]) => <Switch key={id} label={label} why={line} checked={wants[id]} onCheckedChange={(on) => void wantHere(box, { [id]: on })} />)}</div> : null}
          {can && (!served || device.phone) ? <Button variant="outline" size="sm" onClick={() => void one()}><BellRing aria-hidden="true" />{t.one}</Button> : null}
        </section>
        {list.length ? <section className="ws-pocket-list"><h4>{t.others}</h4><ul>{list.map((each) => <li key={each.id}><span>{each.where}<small>{when(each.at)}</small></span><button type="button" className="ws-quiet" aria-label={`${t.drop}: ${each.where}`} onClick={() => drop(each.id)}>{t.drop}</button></li>)}</ul></section> : null}
      </div>
      <Pocket />
    </div>
    <Chats />
    </>
  )
}

/** Comes in, waits to be pressed, is pressed when nobody does, says so, and lets the icon be seen. */
const LASTS = [900, 3_600, 620, 1_700]
/** The phone, drawn: its lock screen with what waits for you, then your home screen with the business on it. */
function Pocket() {
  const box = useBox(), house = useHouse(), t = useT(), icon = useIcon(), { step, again, at } = useSteps(LASTS), now = new Date()
  const waits = asksOf(box, house.lang), ask = useMemo(() => { const one = waits.find((each) => each.yes && !each.yes.opens && each.no && each.by) ?? waits.find((each) => each.yes && !each.yes.opens), by = called(box.one('person', one?.by)); return one ? { title: by ? `${by}: ${one.title}` : one.title, line: one.line, yes: one.yes!.label, no: one.no?.label } : { title: t.sample, line: t.sampleLine, yes: t.yes, no: t.no } }, [house.lang])
  const [no, setNo] = useState(false), said = no && ask.no ? ask.no : ask.yes, press = (no: boolean) => { setNo(no); at(3) }
  const say = (how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlLocale(getLocale()), { ...how, timeZone: house.zone }).format(now), many = Math.max(1, waits.length)
  return (
    <div className="ws-pocket-scene" aria-hidden="true" style={{ backgroundColor: frameOf(house.look, house.frame) }}>
      <div className="ws-pocket-phone" data-step={step} onClick={step > 3 ? () => { setNo(false); again() } : undefined}>
        <Ground cover={house.ground} deep />
        <div className="ws-pocket-lock">
          <p>{say({ weekday: 'long', day: 'numeric', month: 'long' })}</p><strong>{say({ hour: '2-digit', minute: '2-digit', hour12: false })}</strong>
          <div className="ws-pocket-notice">{icon ? <img src={icon} alt="" /> : <i />}<div><b>{step >= 3 ? `${t.done}: ${said}` : ask.title}</b><p>{step >= 3 ? ask.title : ask.line}</p></div><small>{t.now}</small>
            {step < 3 ? <footer>{ask.no ? <button type="button" tabIndex={-1} onClick={() => press(true)}><X />{ask.no}</button> : null}<button type="button" tabIndex={-1} data-yes="" onClick={() => press(false)}><Check />{ask.yes}</button></footer> : null}</div>
        </div>
        <div className="ws-pocket-home"><ul>{Array.from({ length: 16 }, (_, n) => <li key={n}>{n === 5 ? <span data-own=""><i style={icon ? { backgroundImage: `url(${icon})` } : undefined} /><em>{many}</em></span> : <span><i /></span>}<b>{n === 5 ? house.name : ''}</b></li>)}</ul><ol>{Array.from({ length: 4 }, (_, n) => <li key={n}><i /></li>)}</ol></div>
      </div>
    </div>
  )
}
