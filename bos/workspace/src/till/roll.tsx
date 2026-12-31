// origin: siso build. The receipt printer on the counter, straight from the page: how wide the paper is, what comes out of it, and which printer.
import { useEffect, useRef, useState } from 'react'
import { Bluetooth, Cable, Download, Printer, ReceiptText, Usb } from 'lucide-react'
import { PickOne } from '@siso-blocks/bos/desk'
import { Button, Dialog, DialogContent, DialogTitle, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll } from '../base/box.ts'
import { to as at, words } from '../base/words.ts'
import { pickPort, portsHere, type Hardware, type PortKind, type PrinterPort } from '../pos-hardware/index.ts'
import { desk, drawRoll, kickOf, pictureJob, printerHere, readRoll, rollLines, SPEEDS, textJob, wentOut, type RollHow, type RollSet } from './roll.ts'
import type { Slip } from './slip.ts'
import { printSlip, useDrawer } from './use.ts'
import './roll.css'

const useT = words(
  { open: 'Receipt printer', paper: 'Paper', how: 'Letters', picture: 'As a picture, right on every printer', tcvn3: 'The printer’s own, TCVN3', cp1258: 'The printer’s own, CP1258', plain: 'Without accents', cut: 'Cut the paper', drawer: 'Open the cash drawer', noCash: 'No cash came in, so the drawer stays shut.', once: 'The drawer opens once, right after the cash came in. Now it takes its key.', speed: 'Speed of the cable', speedWhy: 'It has to be the speed the printer is set to.', comes: 'This comes out of the printer', print: 'Print on {name}', other: 'Another printer', usb: 'USB', bluetooth: 'Bluetooth', serial: 'Serial cable', pick: 'Where is the printer?', none: 'This browser cannot reach a receipt printer by itself. Chrome or Edge can. The ordinary print window works here.', long: 'This receipt is too long for one picture. Choose the printer’s own letters, or the ordinary print window.', usual: 'Ordinary print window', file: 'Save for the printer', done: 'Sent to the printer', failed: 'The printer did not take it. Is it on, with paper in it?', unfit: 'This device is no receipt printer. Choose another one.', stopped: 'The printer stopped halfway. Is there paper in it?', busy: 'The printer is taken. Another program on this computer may be using it.', lost: 'The printer is not there any more. Is it on, and connected?' },
  { open: 'Máy in hoá đơn', paper: 'Khổ giấy', how: 'Kiểu chữ', picture: 'In dạng ảnh, đúng dấu trên mọi máy', tcvn3: 'Chữ có sẵn của máy, TCVN3', cp1258: 'Chữ có sẵn của máy, CP1258', plain: 'Không dấu', cut: 'Cắt giấy', drawer: 'Mở két tiền', noCash: 'Không thu tiền mặt nên két vẫn đóng.', once: 'Két chỉ mở một lần, ngay sau khi thu tiền mặt. Bây giờ hãy mở bằng chìa.', speed: 'Tốc độ cáp', speedWhy: 'Phải đúng với tốc độ đã đặt trên máy in.', comes: 'Máy in sẽ ra như thế này', print: 'In bằng {name}', other: 'Máy in khác', usb: 'USB', bluetooth: 'Bluetooth', serial: 'Cáp serial', pick: 'Máy in nối bằng gì?', none: 'Trình duyệt này không tự kết nối được máy in hoá đơn. Chrome hoặc Edge thì được. Ở đây vẫn dùng được cửa sổ in thông thường.', long: 'Hoá đơn này quá dài để in thành một ảnh. Hãy chọn kiểu chữ có sẵn của máy, hoặc cửa sổ in thông thường.', usual: 'Cửa sổ in thông thường', file: 'Lưu tệp cho máy in', done: 'Đã gửi tới máy in', failed: 'Máy in chưa nhận. Máy đã bật và còn giấy chưa?', unfit: 'Thiết bị này không phải máy in hoá đơn. Hãy chọn máy khác.', stopped: 'Máy in dừng giữa chừng. Máy còn giấy không?', busy: 'Máy in đang bận. Có thể một chương trình khác trên máy này đang dùng.', lost: 'Không thấy máy in nữa. Máy đã bật và còn kết nối không?' },
)
const KEY = 'ws-till-roll', HOWS: RollHow[] = ['picture', 'tcvn3', 'cp1258', 'ascii-folded'], ICON = { usb: Usb, bluetooth: Bluetooth, serial: Cable }
const here = (): Hardware => navigator as unknown as Hardware

/** `cash`: what came in as cash just now, in the smallest coin. Left out for a slip that is only printed again: the drawer is nobody's business then. */
export function RollButton({ slip, cash, className = 'ws-till-act' }: { slip: Slip; cash?: number; className?: string }) {
  const t = useT(), [open, setOpen] = useState(false)
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)}><ReceiptText aria-hidden="true" /><span>{t.open}</span></button>
<Dialog open={open} onOpenChange={setOpen}><DialogContent className="ws-roll"><DialogTitle>{t.open}</DialogTitle><Roll slip={slip} {...(cash === undefined ? {} : { cash })} onDone={() => setOpen(false)} /></DialogContent></Dialog>
  </>
}

function Roll({ slip, cash: came, onDone }: { slip: Slip; cash?: number; onDone: () => void }) {
  const t = useT(), { toast } = useToast(), [set, setSet] = useState<RollSet>(() => { try { return readRoll(localStorage.getItem(KEY)) } catch { return readRoll(null) } }), [port, setPort] = useState(desk.printer), [picking, setPicking] = useState(false), [busy, setBusy] = useState(false), canvas = useRef<HTMLCanvasElement>(null), drawer = useDrawer()?.id, taken = useAll('payment'), ways = portsHere(here()), text = set.how !== 'picture', [tall, setTall] = useState(false), long = tall && !text, still = busy || long
  const { ids, cash } = kickOf(came, taken, { order: (id) => location.hash === at('till', 'done', id), drawer })
  const turn = (part: Partial<RollSet>) => { const next = { ...set, ...part }; setSet(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* it stands for now */ } }
  useEffect(() => { void printerHere(here()).then(setPort) }, [])
  // Drawn once the house's own letters are there: measured with others, the lines would break elsewhere.
  useEffect(() => { if (text) return; let on = true; const draw = () => { if (on && canvas.current) setTall(!drawRoll(slip, set.paper, getComputedStyle(document.body).fontFamily, canvas.current)) }; draw(); void document.fonts?.ready.then(draw); return () => { on = false } }, [slip, set.paper, text])
  const job = (cash: number) => (text ? textJob(slip, { set, cash }) : pictureJob(canvas.current!, { set, cash }))
  const failed = (error: unknown) => { const why = (error as { why?: string } | undefined)?.why; toast({ type: 'error', title: why === 'unfit' || why === 'stopped' || why === 'busy' || why === 'lost' ? t[why] : t.failed }) }
  const print = async (to: PrinterPort) => {
    setBusy(true)
    try { await to.write(job(cash), set.speed ? { speed: set.speed } : {}); wentOut(to, set, ids); setPort(to); setPicking(false); toast({ type: 'success', title: t.done }); onDone() }
    catch (error) { failed(error) }
    finally { setBusy(false) }
  }
  // The person shut the browser's list: nothing went wrong. A serial printer has a speed to be asked for before the first receipt goes out.
  const choose = async (kind: PortKind) => { let to: PrinterPort; try { to = await pickPort(kind, here()) } catch (error) { if ((error as { name?: string }).name !== 'NotFoundError') failed(error); return } if (to.kind === 'serial') { desk.printer = to; setPort(to); setPicking(false) } else await print(to) }
  // A file can be sent again and again, by anybody: it never holds what opens the drawer.
  const save = () => { const link = document.createElement('a'), file = URL.createObjectURL(new Blob([job(0).slice()], { type: 'application/octet-stream' })); link.href = file; link.download = `${slip.title.replace(/[^\p{L}\p{N}-]+/gu, '-')}.prn`; link.click(); setTimeout(() => URL.revokeObjectURL(file), 10_000) }
  return <div className="ws-roll-in">
    <figure><figcaption>{t.comes}</figcaption><div className="ws-roll-paper" data-paper={set.paper}>{set.how !== 'picture' ? <pre>{rollLines(slip, set.paper, set.how).map((one, n) => <span key={n} data-middle={one.middle} data-strong={one.strong}>{one.text}{'\n'}</span>)}</pre> : <canvas ref={canvas} hidden={long} role="img" aria-label={`${slip.name}, ${slip.title}`} />}{long ? <p className="ws-roll-note" role="status">{t.long}</p> : null}</div></figure>
    <section>
      <div className="ws-layers" role="group" aria-label={t.paper}>{(['58mm', '80mm'] as const).map((one) => <button key={one} type="button" aria-pressed={set.paper === one} onClick={() => turn({ paper: one })}>{one.replace('mm', ' mm')}</button>)}</div>
      <PickOne className="ws-roll-field" label={t.how} showLabel value={set.how}
        options={HOWS.map(one => ({ value: one, label: one === 'ascii-folded' ? t.plain : t[one] }))}
        onChange={how => turn({ how: how as RollHow })} />
      <label className="ws-roll-tick"><Switch checked={set.cut} hideLabel label={t.cut} onCheckedChange={(cut: boolean) => turn({ cut })} />{t.cut}</label>
      {cash > 0 ? <label className="ws-roll-tick"><Switch checked={set.drawer} hideLabel label={t.drawer} onCheckedChange={(drawer: boolean) => turn({ drawer })} />{t.drawer}</label> : came !== undefined ? <p className="ws-roll-note">{came ? t.once : t.noCash}</p> : null}
      {port?.kind === 'serial' && !picking ? <div className="ws-roll-field">
        <PickOne label={t.speed} showLabel mark={{ 'data-speed': '' }} value={String(set.speed ?? SPEEDS[0])}
          options={SPEEDS.map(one => ({ value: String(one), label: String(one) }))}
          onChange={speed => turn({ speed: Number(speed) })} />
        <small className="ws-roll-note">{t.speedWhy}</small>
      </div> : null}
      {port && !picking ? <><Button type="button" size="lg" disabled={still} onClick={() => void print(port)}><Printer aria-hidden="true" />{t.print.replace('{name}', port.name)}</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setPicking(true)}>{t.other}</Button></>
        : ways.length ? <div className="ws-roll-ways" role="group" aria-label={t.pick}><span>{t.pick}</span>{ways.map((one) => { const Mark = ICON[one]; return <Button key={one} type="button" variant="outline" disabled={still} onClick={() => void choose(one)}><Mark aria-hidden="true" />{t[one]}</Button> })}</div> : <p className="ws-roll-note">{t.none}</p>}
      <div className="ws-roll-ways"><Button type="button" variant="outline" onClick={() => { onDone(); setTimeout(printSlip, 0) }}><Printer aria-hidden="true" />{t.usual}</Button><Button type="button" variant="ghost" disabled={long} onClick={save}><Download aria-hidden="true" />{t.file}</Button></div>
    </section>
  </div>
}
