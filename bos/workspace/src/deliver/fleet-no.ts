// origin: siso build. Why the fleet's rules said no, in words that say what to do next. A page asks them before it sends, and the server says the same
// ones when it refuses (`server/sight.ts`). No React in here: the server reads it.
import type { World } from '../base/line.ts'
import { isOwner } from '../base/line.ts'
import type { Order, Parcel } from '../base/model.ts'
import { dayKey, siteCheckBlocks, tripPaperIssues, wrongFleetCost, wrongFleetTrip, wrongVehicle, type FleetNo, type FleetWhy, type PaperIssue } from './fleet.ts'
import type { FleetCost, FleetTrip, PaperKind, Vehicle } from './kinds.ts'
import { noSays } from './say.ts'

type Here = Pick<World, 'all' | 'one'>
type Pair = [en: string, vi: string]
const at = (lang: string, pair: Pair) => pair[lang === 'vi' ? 1 : 0]

export const PAPERS: Record<PaperKind, Pair> = {
  registration: ['Registration', 'Đăng ký xe'], inspection: ['Inspection', 'Đăng kiểm'], insurance: ['Insurance', 'Bảo hiểm'], licence: ['Driving licence', 'Giấy phép lái xe'], other: ['Other paper', 'Giấy tờ khác'],
}
export const paperSays = (lang: string, kind: PaperKind) => at(lang, PAPERS[kind])
/** "Insurance (ran out)": one paper a trip still needs. */
export const issueSays = (lang: string, one: Pick<PaperIssue, 'kind' | 'status'>) => `${paperSays(lang, one.kind)} (${at(lang, one.status === 'missing' ? ['not written down yet', 'chưa ghi'] : ['out of date', 'đã hết hạn'])})`

const NOS: Record<FleetWhy, Pair> = {
  stays: ['What was written down before cannot be changed. Take it back or call it off, and write a new one.', 'Phần đã ghi không sửa được. Hãy rút lại hoặc huỷ, rồi ghi mục mới.'],
  name: ['Only you can sign with your own name. Load the page again and try once more.', 'Bạn chỉ ký được bằng tên của mình. Hãy tải lại trang rồi thử lại.'],
  agent: ['A person has to answer this.', 'Việc này phải do người trả lời.'],
  plate: ['Write the plate number and a name for the vehicle.', 'Hãy ghi biển số và tên xe.'],
  twin: ['There is a vehicle with the plate {of} already. Open that one instead.', 'Đã có xe biển số {of}. Hãy mở xe đó.'],
  clock: ['Write the kilometres on the clock as a whole number, 0 or more.', 'Hãy ghi số km trên đồng hồ, số nguyên từ 0 trở lên.'],
  until: ['Say until what day the paper is good.', 'Hãy chọn ngày hết hạn của giấy tờ.'],
  issued: ['The paper runs out before the day it was given. Check both days.', 'Ngày hết hạn đang trước ngày cấp. Hãy xem lại hai ngày.'],
  holder: ['Say whose driving licence it is.', 'Hãy chọn người có giấy phép lái xe này.'],
  road: ['This vehicle is on the road. Finish its trip first.', 'Xe đang chạy. Hãy kết thúc chuyến trước.'],
  who: ['Choose the vehicle, the driver and the day.', 'Hãy chọn xe, người lái và ngày đi.'],
  place: ['Write the address of every stop.', 'Hãy ghi địa chỉ của từng điểm dừng.'],
  vehicle: ['Choose a vehicle. If yours is not there, add it first.', 'Hãy chọn xe. Nếu chưa có trong danh sách, hãy thêm xe trước.'],
  off: ['{of} was called off. Take it out of this trip.', '{of} đã huỷ. Hãy bỏ khỏi chuyến này.'],
  elsewhere: ['{of} is on another trip already. Take it off that trip first.', '{of} đã nằm trong chuyến khác. Hãy bỏ khỏi chuyến kia trước.'],
  twice: ['{of} is in this trip twice. Take one out.', '{of} có hai lần trong chuyến này. Hãy bỏ một.'],
  resting: ['{of} is in the workshop or no longer used. Choose another vehicle, or put this one back in use.', 'Xe {of} đang sửa hoặc đã ngừng dùng. Hãy chọn xe khác, hoặc cho xe này chạy lại.'],
  over: ['This trip is closed. Write a new one if something was forgotten.', 'Chuyến này đã đóng. Nếu còn thiếu, hãy ghi chuyến mới.'],
  start: ['Write what the clock says before you leave, in whole kilometres.', 'Hãy ghi số km trên đồng hồ trước khi đi, số nguyên.'],
  low: ['The clock of this vehicle stood at {n} km already. Look at it again.', 'Đồng hồ xe này đã ở mức {n} km. Hãy xem lại.'],
  busy: ['{of} is on another trip now. Finish that one first.', 'Xe {of} đang chạy chuyến khác. Hãy kết thúc chuyến đó trước.'],
  driving: ['This driver is on another trip now. Finish that one first.', 'Người lái này đang chạy chuyến khác. Hãy kết thúc chuyến đó trước.'],
  papers: ['This trip cannot start yet. Papers to put right: {of}.', 'Chưa đi được. Giấy tờ cần bổ sung: {of}.'],
  warn: ['Papers to put right: {of}. Say that you know before you start.', 'Giấy tờ cần bổ sung: {of}. Hãy xác nhận đã biết trước khi đi.'],
  site: ['{of} has to wait: the photos of the place are not approved yet. Its order shows what is missing.', '{of} phải đợi: ảnh mặt bằng chưa được duyệt. Xem trên đơn còn thiếu gì.'],
  end: ['Write what the clock says now, in whole kilometres.', 'Hãy ghi số km trên đồng hồ lúc này, số nguyên.'],
  back: ['The clock said {n} km when you left, so it cannot say less now.', 'Lúc đi đồng hồ ở mức {n} km nên giờ không thể ít hơn.'],
  far: ['That is more than {n} km in one trip. Look at the clock again. An owner can raise the limit in the fleet rules.', 'Hơn {n} km cho một chuyến. Hãy xem lại đồng hồ. Chủ có thể tăng mức này trong quy định đội xe.'],
  open: ['Stops with no answer yet: {n}. Say of each whether it was delivered.', 'Còn {n} điểm chưa trả lời. Hãy ghi từng điểm đã giao hay chưa.'],
  called: ['Say why the trip is called off.', 'Hãy ghi lý do huỷ chuyến.'],
  parcel: ['The parcel cannot go along.', 'Kiện hàng chưa đi được.'],
  purpose: ['Say what the trip is for, or add a stop.', 'Hãy ghi chuyến này để làm gì, hoặc thêm điểm dừng.'],
  day: ['Choose the day it was paid.', 'Hãy chọn ngày trả tiền.'],
  ahead: ['That day is still to come. Choose the day it was paid.', 'Ngày này chưa tới. Hãy chọn ngày đã trả tiền.'],
  sum: ['Write the amount that was paid.', 'Hãy ghi số tiền đã trả.'],
  trip: ['That trip was driven with another vehicle. Choose the trip again.', 'Chuyến đó đi bằng xe khác. Hãy chọn lại chuyến.'],
  litres: ['Write how many litres went in.', 'Hãy ghi số lít đã đổ.'],
  meter: ['Write what the clock said at the pump: {n} km or more.', 'Hãy ghi số km trên đồng hồ khi đổ: từ {n} km trở lên.'],
  owner: ['Only an owner can answer this.', 'Chỉ chủ mới trả lời được.'],
  own: ['You wrote this one down yourself, so another owner has to say yes. You can take it back.', 'Bạn tự ghi mục này nên phải do chủ khác duyệt. Bạn có thể rút lại.'],
  answered: ['This cost has its answer already.', 'Khoản này đã được trả lời.'],
  why: ['Say why, so that whoever paid it knows what to do.', 'Hãy ghi lý do để người đã trả tiền biết phải làm gì.'],
  picture: ['The picture did not come through. Add it again.', 'Ảnh chưa gửi được. Hãy thêm lại.'],
}
const figure = (lang: string, n: number) => n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB')
export function fleetNoSays(lang: string, { is, n, of, no }: FleetNo): string {
  const line = no ? `${of}: ${noSays(lang, no)}` : at(lang, NOS[is]).replace('{n}', n === undefined ? '' : figure(lang, n)).replace('{of}', () => of ?? '')
  return line.charAt(0).toUpperCase() + line.slice(1)
}
/** The papers of a trip are named: "Insurance (out of date)". */
export function withPapers(here: Here, lang: string, trip: Pick<FleetTrip, 'vehicle' | 'driver'>, no: FleetNo, today = dayKey(Date.now())): FleetNo {
  const vehicle = here.one('vehicle', trip.vehicle)
  return (no.is === 'papers' || no.is === 'warn') && vehicle ? { ...no, of: tripPaperIssues(here, vehicle, trip.driver, today).map((one) => issueSays(lang, one)).join(', ') } : no
}

interface Edit { of: string; was: unknown; now: unknown }
/** What the server says of an edit it refused, when these rules are what refused it. Asked only then. */
export function deliverRefuses(here: Here, who: string, { of, was, now }: Edit, lang: string): string | undefined {
  if (of === 'parcel') {
    const order = here.one('order', (now as Parcel | null)?.order ?? '') as Order | undefined
    return order && siteCheckBlocks(here, order.id) ? noSays(lang, 'site') : undefined
  }
  const stop = of === 'vehicle' ? wrongVehicle(here, was as Vehicle | null, now as Vehicle | null, who)
    : of === 'fleetTrip' ? wrongFleetTrip(here, was as FleetTrip | null, now as FleetTrip | null, who)
    : of === 'fleetCost' ? wrongFleetCost(here, was as FleetCost | null, now as FleetCost | null, who, isOwner(here.one('person', who))) : undefined
  return stop && fleetNoSays(lang, of === 'fleetTrip' && now ? withPapers(here, lang, now as FleetTrip, stop) : stop)
}
