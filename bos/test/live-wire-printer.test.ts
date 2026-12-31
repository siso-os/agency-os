// @vitest-environment jsdom
// The switch of the customer's screen and the receipt printer, as a cashier meets them: what leaves the till, what opens the drawer, and what stands on the paper.
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Taken, type Change, type Drawer, type Payment, type TillId } from '../workspace/src/base/model.ts'
import { pickPort, type Hardware } from '../workspace/src/pos-hardware/index.ts'
import { openDrawer, sell } from '../workspace/src/till/acts.ts'
import { checkout, tillStorage, type Sale } from '../workspace/src/till/kept.ts'
import { Receipt } from '../workspace/src/till/receipt.tsx'
import { drawRoll, readRoll, rollLines, textJob, type RollHow } from '../workspace/src/till/roll.ts'
import { RollButton } from '../workspace/src/till/roll.tsx'
import { Screen } from '../workspace/src/till/screen.tsx'
import { useShown } from '../workspace/src/till/show.ts'
import { shownOf, type Showing } from '../workspace/src/till/shown.ts'
import type { Slip } from '../workspace/src/till/slip.ts'
import { setCounter } from '../workspace/src/till/use.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const lines = [{ id: 'a', words: 'Đèn gốm', count: 1, price: 1_200_000, tax: '0' }, { id: 'b', words: 'Bình hoa', count: 2, price: 650_000, tax: '0' }]
const roots: Root[] = [], KICK = [0x1b, 0x70], holds = (bytes: Uint8Array, seek = KICK) => bytes.some((_, at) => seek.every((one, n) => bytes[at + n] === one))
const wait = (ms = 0) => act(async () => { await new Promise<void>((done) => { setTimeout(done, ms) }) })
async function draw(box: Box, what: ReactNode) {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at); roots.push(root)
  await act(async () => { root.render(createElement(ToastProvider, null, createElement(BoxContext.Provider, { value: box }, what))) })
  return at
}
const button = (words: string) => [...document.querySelectorAll('button')].find((one) => one.textContent!.trim() === words && !one.disabled)
const press = async (words: string) => { const one = button(words); expect(one, `${words} in ${document.body.textContent}`).toBeDefined(); await act(async () => { one!.click() }); await wait(20) }
const boxOf = (source = memorySource()) => { const held = bare({ name: 'Cửa Hàng Mẫu', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'ann', name: 'Ann' }); Object.assign(held.house![0]!, { till: { names: ['Quầy 1'] } }); return new Box(source, held) }
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setLocale('vi'); location.hash = '' })
afterEach(async () => { for (const root of roots.splice(0)) await act(async () => { root.unmount() }); document.body.innerHTML = ''; vi.restoreAllMocks(); for (const one of ['serial', 'usb', 'bluetooth']) Reflect.deleteProperty(navigator, one) })

describe('the page of the customer’s screen', () => {
  it('sends nothing of the sale while the switch is off, and still shows the address and what they would see', async () => {
    const said: Showing[] = [], source = Object.assign(memorySource(), { screen: async (_till: string, one: Showing) => { said.push(one); return { shown: shownOf(one, 'VND'), path: '/display/x', url: 'http://team.test/display/x' } } })
    const box = boxOf(source); await draw(box, createElement(Screen)); await act(async () => { setCounter({ basket: { id: 's1', lines, taxIn: true }, parts: [] }) }); await wait(400)
    expect(said.length).toBeGreaterThan(0); expect(JSON.stringify(said)).not.toMatch(/Đèn|Bình|1200000|650000/); expect(said.every((one) => one.stage === 'idle' && !one.basket.lines.length && one.aside === true)).toBe(true)
    expect(document.querySelector('[data-till-screen]')).not.toBeNull(); expect(document.querySelector('.ws-till-small')!.textContent).toContain('Bình hoa'); expect(document.querySelector('.ws-till-small figcaption')!.textContent).not.toBe('Khách đang thấy')
    // On: now it goes out. Off again: the sale is taken off the screen, not left standing there.
    const turn = async () => { await act(async () => { (document.querySelector('[role=switch]') as HTMLElement).click() }); await wait(400) }
    await turn(); expect(said.at(-1)).not.toHaveProperty('aside'); expect(said.at(-1)).toMatchObject({ stage: 'cart', basket: { lines: [{ words: 'Đèn gốm' }, { words: 'Bình hoa' }] } }); expect(document.querySelector('.ws-till-small figcaption')!.textContent).toBe('Khách đang thấy')
    const before = said.length; await turn(); expect(said.slice(before).filter((one) => !one.aside)).toEqual([{ stage: 'idle', basket: { lines: [] } }]); expect(said.slice(before).every((one) => one.stage === 'idle')).toBe(true)
  })
  it('asks for the code beside the cashier without telling the screen, while the switch is off', async () => {
    const said: Showing[] = [], source = Object.assign(memorySource(), { screen: async (_till: string, one: Showing) => { said.push(one); return { shown: shownOf(one, 'VND'), path: '/display/x', url: 'http://team.test/display/x' } } })
    const pay: Showing = { stage: 'pay', basket: { lines }, way: 'transfer', transfer: 2_500_000, number: '1-0042' }, Pays = () => { const told = useShown(pay, true); return createElement('b', null, told.shown?.stage) }
    const at = await draw(boxOf(source), createElement(Pays)); await wait(400); expect(at.querySelector('b')!.textContent).toBe('pay'); expect(said).toEqual([{ ...pay, aside: true }])
  })
})

const slip: Slip = { name: 'Cửa Hàng Mẫu Ánh Dương Bên Bờ Sông Hồng Hà Nội', head: ['12 Đường Mẫu, Phường Ấp Bắc'], title: 'Hoá đơn bán lẻ 1-0042', when: '02:42 30 thg 12, 2026', by: 'Linh', foot: 'Cảm ơn quý khách, hẹn gặp lại', rows: [{ kind: 'line', left: '2 × Bình hoa sứ trắng rất là dài để phải xuống dòng', right: '1.300.000 ₫' }, { kind: 'more', left: '650.000 ₫ mỗi cái' }, { kind: 'more', left: 'gói quà… “đỏ” 🎁' }, { kind: 'rule', left: '' }, { kind: 'total', left: 'Tổng cộng', right: '1.300.000 ₫' }, { kind: 'sum', left: 'Tiền thối', right: '−200.000 ₫' }] }
/** The letters on the paper, read back from the bytes: commands left out, each other byte one letter. */
function onPaper(bytes: Uint8Array): number[][] {
  const out: number[][] = [[]]
  for (let at = 0; at < bytes.length; at += 1) {
    const one = bytes[at]!, next = bytes[at + 1]
    if (one === 0x1b) { at += next === 0x40 ? 1 : next === 0x70 ? 4 : 2; continue }
    if (one === 0x1d) { at += next === 0x56 && bytes[at + 2]! > 48 ? 3 : 2; continue }
    if (one === 0x0a) out.push([]); else out.at(-1)!.push(one)
  }
  return out.slice(0, -1)
}
describe('the letters of the printer itself', () => {
  const set = (how: RollHow, paper: '58mm' | '80mm') => ({ paper, how, cut: false, drawer: false })
  it('come out as they stand beside it, line for line, with the sums under each other', () => {
    for (const [paper, wide] of [['58mm', 32], ['80mm', 48]] as const) for (const how of ['tcvn3', 'cp1258', 'ascii-folded'] as const) {
      const paperLines = onPaper(textJob(slip, { set: set(how, paper), cash: 0 })), shown = rollLines(slip, paper, how), said = `${how} ${paper}`
      expect(paperLines.length, said).toBe(shown.length)
      // No sign of ours becomes a question mark or a word of three letters on the way.
      const flat = paperLines.map((one) => String.fromCharCode(...one)); expect(flat.some((one) => one.includes('VND')), said).toBe(false); expect(flat.find((one) => /B.*nh hoa/.test(one)), said).toMatch(/^2 x B/)
      // In CP1258 a tone is a byte of its own, printed over the letter before it: it takes no room.
      const room = paperLines.map((one) => one.filter((byte) => how !== 'cp1258' || ![0xcc, 0xd2, 0xde, 0xec, 0xf2].includes(byte)).length); expect(Math.max(...room), said).toBeLessThanOrEqual(wide); expect(room, said).toEqual(shown.map((one) => [...one.text].length))
      // The sums stand at the right edge.
      const sums = shown.filter((one) => /\d\.\d{3}\.000 \S$/.test(one.text)); expect(sums.length, said).toBeGreaterThanOrEqual(2); for (const one of sums) expect([...one.text].length, `${said} ${one.text}`).toBe(wide)
      if (how === 'ascii-folded') expect(flat).toEqual(shown.map((one) => one.text))
      if (how === 'tcvn3') { expect(shown.some((one) => one.text.includes('Âp Băc') || one.text.includes('Âp Bắc'))).toBe(true); expect(paperLines.flat()).toContain(0xae) }
      if (how === 'cp1258') expect(paperLines.flat()).toContain(0xfe)
    }
  })
  it('put the time under the number when the paper is too narrow for both, on the picture too', () => {
    const put: { text: string; y: number }[] = []; let size = 0
    const pen = { set font(text: string) { size = Number(/(\d+)px/.exec(text)![1]) }, measureText: (text: string) => ({ width: text.length * size * 0.52 }), fillRect() {}, fillText(text: string, _x: number, y: number) { put.push({ text, y }) } }
    drawRoll(slip, '58mm', 'x', { width: 0, height: 0, getContext: () => pen } as never)
    const title = put.filter((one) => one.text && slip.title.includes(one.text)), when = put.find((one) => one.text === slip.when)!; expect(title.map((one) => one.text)).toEqual([slip.title]); expect(when.y).toBeGreaterThan(title[0]!.y)
  })
})

describe('a serial printer at the counter', () => {
  /** A cable that writes down what it carried, how fast, and what it was told. */
  let chosen = false
  function cable(fails?: string) {
    chosen = false; const sent: { speed: number; bytes: Uint8Array }[] = [], did: string[] = []
    const port = { readable: null, writable: { getWriter: () => ({ write: async (bytes: Uint8Array) => { sent.at(-1)!.bytes = bytes; did.push('write') }, close: async () => { did.push('flush') }, releaseLock() { did.push('free') } }) }, open: async ({ baudRate }: { baudRate: number }) => { if (fails) throw new DOMException(fails, 'NetworkError'); did.push('open'); sent.push({ speed: baudRate, bytes: new Uint8Array() }) }, close: async () => { did.push('close') } }
    Object.defineProperty(navigator, 'serial', { configurable: true, value: { getPorts: async () => [], requestPort: async () => port } }); return { sent, did, port }
  }
  /** A till with a sale on it that was paid in cash, at the time that is said. */
  function sold(id: string, at: number) {
    const box = boxOf(), drawer = openDrawer(box, 'Quầy 1', 0) as Drawer; box.put('payment', { id: `p-${id}`, dir: 'in', way: 'cash', for: 'rest', amount: 2_500_000, currency: 'VND', order: id, drawer: drawer.id, at, by: 'ann' } as Payment); location.hash = `#/till/done/${id}`; return box
  }
  const letters = () => localStorage.setItem('ws-till-roll', JSON.stringify({ how: 'tcvn3' })), show = async (box: Box) => { await draw(box, createElement(RollButton, { slip, cash: 2_500_000 })); await press('Máy in hoá đơn') }
  /** Which printer it is stays with the page, so each cable is chosen anew. A serial one waits for its speed then. */
  const print = async () => { if (chosen) return press('In bằng Serial'); if (button('Máy in khác')) await press('Máy in khác'); await press('Cáp serial'); chosen = true; if (button('In bằng Serial')) await press('In bằng Serial') }

  it('opens the drawer once for cash that just came in, and not for a second copy', async () => {
    letters(); const { sent } = cable(), box = sold('new', Date.now()); await show(box); await print(); expect(sent.map((one) => holds(one.bytes))).toEqual([true])
    await press('Máy in hoá đơn'); await print(); expect(sent.map((one) => holds(one.bytes))).toEqual([true, false])
    // Away and back again to the same address.
    await act(async () => { roots.pop()!.unmount() }); await show(box); await print(); expect(sent.map((one) => holds(one.bytes))).toEqual([true, false, false])
  })
  it('opens no drawer after the page was loaded again, or at the address of an old sale', async () => {
    letters(); const { sent } = cable(); await show(sold('old', Date.now() - 3_600_000)); expect(document.body.textContent).toContain('Két chỉ mở một lần'); await print(); expect(sent.map((one) => holds(one.bytes))).toEqual([false])
  })
  it('saves a file that never opens the drawer', async () => {
    letters(); const files: Blob[] = []; Object.assign(URL, { createObjectURL: (one: Blob) => { files.push(one); return 'blob:x' }, revokeObjectURL() {} }); vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await show(sold('file', Date.now())); await press('Lưu tệp cho máy in'); expect(files.length).toBe(1)
    const bytes = await new Promise<Uint8Array>((done) => { const read = new FileReader(); read.onload = () => done(new Uint8Array(read.result as ArrayBuffer)); read.readAsArrayBuffer(files[0]!) }); expect(bytes.length).toBeGreaterThan(100); expect(holds(bytes)).toBe(false)
  })
  it('is sent at the speed that was chosen, 9600 before that, and the whole of it is out before the cable is let go', async () => {
    letters(); const { sent, did } = cable(); await show(sold('fast', Date.now())); await print(); expect(sent[0]!.speed).toBe(9600); expect(did).toEqual(['open', 'write', 'flush', 'free', 'close'])
    await press('Máy in hoá đơn'); const pick = document.querySelector<HTMLSelectElement>('[data-speed]')!; expect(pick).not.toBeNull(); expect([...pick.options].map((one) => one.value)).toEqual(['9600', '19200', '38400', '115200']); expect(document.body.textContent).toContain('Phải đúng với tốc độ đã đặt trên máy in.')
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(pick, '115200'); pick.dispatchEvent(new Event('change', { bubbles: true })) }); await print(); expect(sent[1]!.speed).toBe(115_200)
    expect(readRoll(localStorage.getItem('ws-till-roll'))).toMatchObject({ how: 'tcvn3', speed: 115_200 }); expect(readRoll('{"speed":300}').speed).toBeUndefined()
  })
  it('says in the words of the cashier why nothing came out, and never in the browser’s own', async () => {
    letters(); cable('Failed to open serial port.'); await show(sold('stuck', Date.now())); await print(); expect(document.body.textContent).toContain('Máy in đang bận'); expect(document.body.textContent).not.toContain('Failed to open')
  })
  it('knows which it was: no printer, taken, stopped halfway, or gone', async () => {
    const print_ = async (device: object) => { const usb = { getDevices: async () => [device], requestDevice: async () => device }; return (await pickPort('usb', { usb } as unknown as Hardware)).write(new Uint8Array(10)).then(() => 'done', (error: { why?: string }) => error.why) }
    const good = { opened: true, configuration: { interfaces: [{ interfaceNumber: 0, claimed: false, alternates: [{ interfaceClass: 7, endpoints: [{ endpointNumber: 1, direction: 'out', type: 'bulk' }] }] }] }, open: async () => {}, close: async () => {}, claimInterface: async () => {}, releaseInterface: async () => {}, transferOut: async () => ({ status: 'ok' }) }
    expect(await print_(good)).toBe('done'); expect(await print_({ ...good, configuration: { interfaces: [] } })).toBe('unfit'); expect(await print_({ ...good, claimInterface: async () => { throw new DOMException('Unable to claim interface.', 'NetworkError') } })).toBe('busy')
    expect(await print_({ ...good, transferOut: async () => ({ status: 'stall' }) })).toBe('stopped'); expect(await print_({ ...good, opened: false, open: async () => { throw new DOMException('The device was disconnected.', 'NotFoundError') } })).toBe('lost')
  })
})
describe('the page of a sale that is made', () => {
  it('says so when somebody else had its number, and the paper printed from then on has the new one', async () => {
    const rows = new Map<string, Sale>(), went: (string | undefined)[] = []; let answer = () => {}; const first = new Promise<void>((done) => { answer = done })
    vi.spyOn(tillStorage, 'append').mockImplementation(async (one) => { rows.set(one.idempotencyKey, one); return true }); vi.spyOn(tillStorage, 'amend').mockImplementation(async (one) => { rows.set(one.idempotencyKey, one) })
    vi.spyOn(tillStorage, 'pending').mockImplementation(async () => structuredClone([...rows.values()])); vi.spyOn(tillStorage, 'ack').mockImplementation(async (key) => { rows.delete(key) })
    const box = boxOf(Object.assign(memorySource(), { installationId: 'shop', rules: {}, writeTill: async (till: TillId, step: Change[]) => {
      went.push(step.flatMap((one) => (one.of === 'order' ? [(one.now as { number: string }).number] : []))[0]); if (went.length === 1) { await first; throw new Taken('', [{ of: 'order', item: 'b1', number: '1-0002' }]) }
      return { id: till.id, at: 1, fingerprint: 'b'.repeat(64) }
    } }) as never)
    // The day is opened on the book's own side: only the sale goes through the till's queue.
    const drawer: Drawer = { id: 'd1', till: 'Quầy 1', currency: 'VND', by: 'ann', at: Date.now(), float: 0, moves: [] }; box.hear([{ id: 'c1', of: 'drawer', item: 'd1', was: null, now: drawer, by: 'ann', at: 1 } as Change])
    await act(async () => { await checkout(box, (draft) => sell(draft, { id: 'b1', lines, taxIn: true, number: '1-0001' }, [{ way: 'cash', amount: 2_500_000 }], drawer)) })
    const at = await draw(box, createElement(Receipt, { id: 'b1', just: true })); await wait(20)
    expect(at.textContent).toContain('1-0001'); expect(at.querySelector('[role=status]')).toBeNull()
    await act(async () => { answer() })
    // The till sends it a second time by itself. How soon that comes is up to the machine, so it is waited for and not timed.
    for (let n = 0; n < 150 && (rows.size || !at.querySelector('small[role=status]')); n++) await wait(20)
    expect(went).toEqual(['1-0001', '1-0002']); expect(rows.size).toBe(0); expect(at.querySelector('small[role=status]')!.textContent).toBe('Số đơn này nay là 1-0002. Phiếu đã in có thể còn ghi 1-0001: hãy in lại.')
    at.querySelector('small[role=status]')!.remove(); expect(at.textContent).toContain('1-0002'); expect(at.textContent).not.toContain('1-0001')
  })
})
