// origin: siso build. Why something may not be done to an order or a payment, in the house's words, and the check every source asks before
// it writes one (`refused` in people/line.ts).
import { same } from '../base/merge.ts'
import type { Bill, Change, Drawer, Kind, Kinds, Lang, Order, Payment } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { ASKS } from '../people/watched.ts'
import { wrongDrawer } from '../till/drawer.ts'
import { balancedSale, draftFigures, editsSales, issued, papersOf } from './sold.ts'
import { wrongOrder, type Stop } from './order.ts'
import { onlyPapers } from '../proof/papers.ts'
import { tillOf, wrongPay } from './pay.ts'
import { stockStop } from './selling.ts'
import { secondStop } from './acts.ts'

const SAYS: Record<Stop, [en: string, vi: string]> = {
  issued: ['Tax invoice issued. Use a correction or return.', 'Đã phát hành hoá đơn điện tử. Hãy điều chỉnh hoặc trả hàng.'],
  pendingTransfer: ['Wait for the bank transfer to clear before returning goods.', 'Hãy chờ xác nhận chuyển khoản trước khi trả hàng.'],
  expired: ['This quote has expired. Send a new version.', 'Báo giá đã hết hạn. Hãy gửi phiên bản mới.'],
  review: ['This version needs approval before it can become an order.', 'Phiên bản này cần được duyệt trước khi tạo đơn.'],
  empty: ['Write down what they want and how many first.', 'Hãy ghi khách đặt gì và số lượng trước.'],
  road: ['An order goes one step at a time: confirmed, ready, handed over.', 'Đơn đi từng bước: xác nhận, làm xong, giao.'],
  twice: ['Somebody did that a moment ago.', 'Có người vừa làm việc này rồi.'],
  kept: ['This order stays in the book. Cancel it instead.', 'Đơn này được giữ lại. Hãy huỷ đơn thay vì xoá.'],
  closed: ['It is fixed now. Only a draft can be changed, and only an order that stands can be paid.', 'Đã chốt. Chỉ đơn nháp mới sửa được, và chỉ đơn còn hiệu lực mới nhận tiền.'],
  billed: ['There is an invoice for it. Cancel that first.', 'Đơn đã có hoá đơn. Hãy huỷ hoá đơn trước.'],
  count: ['No more can come back than they got.', 'Không thể trả lại nhiều hơn số đã giao.'],
  steps: ['What happened stays as it was written down.', 'Việc đã xảy ra thì giữ nguyên.'],
  amount: ['That is not an amount.', 'Số tiền không đúng.'],
  money: ['It has to be paid in the money it is priced in.', 'Phải trả bằng đúng loại tiền của đơn.'],
  nothing: ['Nothing was paid, so nothing can go back.', 'Chưa nhận tiền nên không có gì để trả lại.'],
  more: ['No more can go back than came in.', 'Không thể trả lại nhiều hơn số đã nhận.'],
  entry: ['What is in the book stays there. Turn it back instead.', 'Khoản đã ghi thì giữ nguyên. Hãy ghi một khoản ngược lại.'],
  turned: ['That one was turned back already, or is not the same.', 'Khoản này đã được ghi ngược, hoặc không khớp.'],
  why: ['Enter a reason.', 'Hãy ghi lý do.'],
  shelf: ['By the count there are not that many on the shelf. Count them first, then hand it over.', 'Theo sổ, trên kệ không còn đủ. Hãy đếm lại rồi giao.'],
  unseen: ['Some of it lies on a shelf your role does not show you. Somebody who sees it hands it over.', 'Bạn không có quyền xem một số kệ chứa hàng trong đơn. Hãy nhờ người có quyền xem các kệ đó giao hàng.'],
  creditLimit: ['Over the credit limit. Take payment or ask the owner to approve with a reason.', 'Vượt hạn mức. Hãy nhận thanh toán hoặc yêu cầu chủ duyệt kèm lý do.'],
  float: ['Count again. The cash differs from the last closing count.', 'Hãy đếm lại. Tiền mặt khác với số đếm cuối ca trước.'],
  open: ['That till is open already.', 'Quầy này đang mở rồi.'],
  counted: ['It is counted and closed. A closed day does not change.', 'Két đã đếm và đóng. Ngày đã đóng thì không đổi nữa.'],
  drawer: ['The drawer it was for is counted and closed. Put it in the one that is open now.', 'Két của khoản này đã đếm và đóng. Hãy ghi vào két đang mở.'],
  cash: ['Cash is rounded to the nearest coin and no further, and what was handed over has to be enough.', 'Tiền mặt chỉ làm tròn đến đồng gần nhất, và số khách đưa phải đủ.'],
  nobody: ['Say who it is first: money is only kept for somebody we know.', 'Hãy chọn khách trước: chỉ giữ tiền cho khách đã lưu.'],
  over: ['That is more than is still owed. Look again: somebody may have taken it a moment ago.', 'Số này nhiều hơn số còn nợ. Hãy xem lại: có thể vừa có người nhận tiền rồi.'],
  ahead: ['A part of it has to be paid before it is packed. The order says how much is missing.', 'Cần trả trước một phần rồi mới đóng hàng. Trên đơn có ghi số còn thiếu.'],
  few: ['There are not that many free to sell. Some may be kept for other orders. Sell fewer, count again, or bring more in first.', 'Không đủ hàng để bán. Có thể một số món đã được giữ cho đơn khác. Hãy giảm số lượng, kiểm lại kho hoặc nhập thêm hàng.'],
  second: ['Money or goods going back need a yes from a second person, who neither wrote this sale nor took money for it. Being the owner is not enough. If you work alone, add somebody under People first.', 'Hoàn tiền, trả hàng hoặc huỷ đơn đã thu tiền cần một người khác duyệt, không phải người lập đơn hay người thu tiền. Chủ cũng không tự duyệt được. Nếu bạn làm một mình, hãy thêm một người trong mục Mọi người trước.'],
  gone: ['The order or invoice it is for is not here.', 'Không thấy đơn hoặc hoá đơn của khoản này.'],
}
export const stopSays = (stop: Stop, lang: Lang) => SAYS[stop][lang === 'vi' ? 1 : 0]

/** A product somebody asked for while selling gets its place among the goods once an owner says yes. The line it was sold on may then lead there; nothing else about the sale moves. */
function named(held: World, changes: Pick<Change, 'of' | 'now'>[], was: Order, now: Order | null): Order {
  if (!now || !was.lines.some((line, n) => !line.stock && now.lines[n]?.stock)) return was
  const asked = [...held.all('productProposal'), ...changes.flatMap((one) => (one.of === 'productProposal' && one.now ? [one.now as Kinds['productProposal']] : []))]
  const leads = (line: Order['lines'][number], stock?: string) => !line.stock && !!stock && asked.some((one) => one.state === 'approved' && one.order === was.id && one.createdRow === stock && one.name === line.words)
  return { ...was, lines: was.lines.map((line, n) => (leads(line, now.lines[n]?.stock) ? { ...line, stock: now.lines[n]!.stock! } : line)) }
}
type Edit = Pick<Change, 'of' | 'item' | 'was' | 'now'>
type Thing = { id: string }
interface Standing { /** What this edit is judged by: how things stand after the ones before it. */ near: (change: Edit) => World; lay: (change: Edit) => void }
function standing(held: World): Standing {
  const laid = new Map(ASKS.map((of) => [of, new Map(held.all(of).map((one) => [one.id, one as Thing]))]))
  const world: World = { all: ((of: Kind) => (laid.has(of) ? [...laid.get(of)!.values()] : held.all(of))) as World['all'], one: ((of: Kind, id: string) => (laid.has(of) ? laid.get(of)!.get(id) : held.one(of, id))) as World['one'] }
  return { near: () => world, lay: ({ of, item, now }) => { if (now) laid.get(of)!.set(item, now as Thing); else laid.get(of)!.delete(item) } }
}
/** So many edits at once are judged faster by reading everything one time. */
const FEW = 200
/** The same for papers that are kept on the disk: an order or a payment is judged by its own invoices and payments, and only those are read.
 *  Nothing when that cannot be said without reading all of them. A drawer that is counted takes every payment of its day, so that is read whole. */
function around(held: World & Partial<Pick<Box, 'linked'>>, changes: readonly Edit[]): Standing | undefined {
  if (changes.length > FEW || changes.some(({ of, now }) => of === 'drawer' && !!(now as Drawer | null)?.closed)) return
  if (!held.linked?.('payment', 'order', '') || !held.linked('bill', 'order', '')) return
  const edits: Edit[] = [], last = new Map<string, Edit>()
  const one = (of: Kind, id: string | undefined) => { const edit = id ? last.get(`${of}/${id}`) : undefined; return (edit ? edit.now ?? undefined : held.one(of, id)) as Thing | undefined }
  /** These, and all that was edited so far, in the order the whole list has them. */
  const after = (of: Kind, some: Iterable<Thing>) => {
    const mine = edits.filter((edit) => edit.of === of), all = new Map([...some].map((each) => [each.id, each]))
    for (const { item } of mine) { const had = held.one(of, item) as Thing | undefined; if (had) all.set(item, had) }
    const out = new Map(of === 'bill' || of === 'payment' ? [...all].sort(([a], [z]) => (a < z ? -1 : 1)) : all)
    for (const { item, now } of mine) { if (now) out.set(item, now as Thing); else out.delete(item) }
    return [...out.values()]
  }
  const linked = (of: 'bill' | 'payment', field: 'order' | 'bill', ids: Iterable<string | undefined>) => [...new Set(ids)].flatMap((id) => (id ? held.linked!(of, field, id)! : []))
  return {
    near: ({ of, item, now }) => {
      const pay = of === 'payment' ? now as Payment | null : null, bill = one('bill', pay?.bill) as Bill | undefined, orders = of === 'order' ? [item] : [pay?.order, bill?.order]
      let bills: Thing[] | undefined, payments: Thing[] | undefined
      const ofBills = () => bills ??= after('bill', [...linked('bill', 'order', orders), ...(bill ? [bill] : [])]), ofPayments = () => payments ??= after('payment', [...linked('payment', 'order', orders), ...linked('payment', 'bill', [pay?.bill, ...ofBills().map((each) => each.id)])])
      return { all: ((kind: Kind) => (kind === 'bill' ? ofBills() : kind === 'payment' ? ofPayments() : ASKS.includes(kind) ? after(kind, held.all(kind)) : held.all(kind))) as World['all'], one: one as World['one'] }
    },
    lay: (edit) => { edits.push(edit); last.set(`${edit.of}/${edit.item}`, edit) },
  }
}
/** Why these edits may not be written; nothing when they may. Each is judged as things stand after the ones before it. */
export function wrongStep(held: World, changes: (Edit & Partial<Pick<Change, 'by'>>)[]): Stop | undefined {
  if (!changes.some((one) => one.of === 'order' || one.of === 'payment' || one.of === 'drawer')) return undefined
  const { near, lay } = around(held, changes) ?? standing(held)
  for (const change of changes) {
    const { of, was, now } = change
    if (!ASKS.includes(of)) continue
    const world = near(change)
    if (of === 'order') {
      const had = was as Order | null, next = now as Order | null
      const before = had && named(held, changes, had, next)
      const bills = had ? papersOf(world, had.id) : []
      const sold = had?.state === 'over' && editsSales(held.one('house', 'house'))
      const locked = sold && (bills.some(issued) || papersOf(held, had.id).some(issued))
      const stop = wrongOrder(before, next, {
        money: !!had && !!tillOf(world).order(had).entries.length,
        billed: bills.some(b => b.state !== 'void'), sold, locked,
      })
      if (stop) return stop
      if (sold && before && next && (!same(before.lines, next.lines) || !same(draftFigures(before), draftFigures(next))) &&
        !balancedSale(held, before, next, bills, changes)) return 'entry'
    }
    if (of === 'payment') { const stop = !now || (was && !same(was, now) && !onlyPapers(was, now)) ? 'entry' : was ? undefined : wrongPay(world, now as Payment); if (stop) return stop }
    if (of === 'drawer') { const stop = wrongDrawer(world, was as Drawer | null, now as Drawer | null); if (stop) return stop }
    lay(change)
  }
  return stockStop(held, changes) ?? secondStop(held, changes)
}
