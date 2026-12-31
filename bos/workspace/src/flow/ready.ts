// origin: siso build. Ways of working to start from, and the plain way to write one. A line is a step: what is to be done, then after "|" for whom
// ("opener", "above", "owners"; nothing is everybody), in how many hours ("24h"), "yes" where somebody has to agree, "beside" where it goes on
// at the same time as the step above. The lines under it that begin with "-" are what has to be filled in, as a checklist writes them.
import { stepsOf } from '../checks/ready.ts'
import type { Flow, FlowStep, Lang } from '../base/model.ts'

const WHO: Record<string, string> = { opener: '*opener', above: '*above', owners: '*owners' }
export function readSteps(text: string): FlowStep[] {
  const out: FlowStep[] = []
  for (const line of text.split('\n').map((one) => one.trim()).filter(Boolean)) {
    const last = out.at(-1)
    if (line.startsWith('- ') && last) { last.fill.push(...stepsOf(line.slice(2), () => `f${last.fill.length + 1}`)); continue }
    const [said = '', how = ''] = line.split(/\s+\|\s+/), parts = how.split(/[\s,]+/).filter(Boolean), [words = '', help] = said.split(/\s+\/\/\s+/), hours = parts.map((one) => /^(\d+)h$/.exec(one)?.[1]).find(Boolean)
    out.push({ returnToLastDoer: false, id: `s${out.length + 1}`, words, ...(help ? { help } : {}), who: parts.flatMap((one) => WHO[one] ?? []), ...(hours ? { hours: Number(hours) } : {}), fill: [], ...(parts.includes('yes') ? { yes: true } : {}), ...(parts.includes('beside') ? { beside: true } : {}) })
  }
  return out
}
export interface ReadyFlow { id: string; icon: string; en: [name: string, line: string, steps: string]; vi: [name: string, line: string, steps: string] }
export const READY: ReadyFlow[] = [
  { id: 'back', icon: 'Undo2:action', en: ['Something comes back', 'From the counter to the money back', `Write down what is wrong | opener 4h
- What is it, and from which order? [words]
- What is wrong with it? [Broken / Wrong one / Changed their mind]
- A picture of it [photo] ~
Look at it in the store | 24h
- How is it? [As new / Can be mended / Not to be sold]
- Anything to know? [words] ~
Agree to give the money back | above yes 24h
Give the money back | opener 24h
- How much? [0..]
- The customer was told`], vi: ['Khách trả hàng', 'Từ quầy đến khi trả lại tiền', `Ghi lại chuyện gì xảy ra | opener 4h
- Món gì, của đơn nào? [ghi]
- Bị làm sao? [Hỏng / Giao nhầm / Khách đổi ý]
- Ảnh chụp [ảnh] ~
Kiểm tra trong kho | 24h
- Tình trạng thế nào? [Như mới / Sửa được / Không bán được]
- Có gì cần biết không? [ghi] ~
Duyệt trả lại tiền | above yes 24h
Trả lại tiền | opener 24h
- Bao nhiêu? [0..]
- Đã báo khách`] },
  { id: 'complaint', icon: 'MessageCircle:warn', en: ['A customer is not happy', 'Nobody waits longer than a day', `Write down what happened | opener 2h
- Who, and how do we reach them? [words]
- What went wrong? [words]
Find out why | 24h
- What did you find? [words]
Say what we offer them | 8h
- What do we offer? [Sorry, and nothing more / A new one / Money back / Something off the next order]
- What does it cost us? [0..] ~
Agree to it | above yes 8h
Tell the customer | opener 4h
- What did they say? [Happy now / Still not happy]`], vi: ['Khách không hài lòng', 'Không ai phải chờ quá một ngày', `Ghi lại chuyện gì xảy ra | opener 2h
- Ai, liên lạc thế nào? [ghi]
- Sai ở đâu? [ghi]
Tìm nguyên nhân | 24h
- Tìm ra điều gì? [ghi]
Mình đề nghị gì cho khách | 8h
- Đề nghị gì? [Xin lỗi / Đổi cái mới / Trả lại tiền / Giảm giá đơn sau]
- Tốn bao nhiêu? [0..] ~
Duyệt đề nghị này | above yes 8h
Báo cho khách | opener 4h
- Khách nói sao? [Đã hài lòng / Vẫn chưa hài lòng]`] },
  { id: 'good', icon: 'Tag:ok', en: ['A new product goes on sale', 'Bought, photographed, priced, online', `Say what it is and why we want it | opener
- Name and supplier [words]
- What does it cost us? [0..]
Set the price | 48h
- What do we sell it for? [0..]
Take the pictures | beside 72h
- The best one [photo]
- Enough of them for its page
Agree to the price | owners yes 24h
Put it in the shop | 24h
- It is in Products
- It stands in the shop on the web`], vi: ['Hàng mới lên kệ', 'Nhập, chụp ảnh, đặt giá, đăng bán', `Nói rõ món gì và vì sao nên bán | opener
- Tên và nhà cung cấp [ghi]
- Giá nhập bao nhiêu? [0..]
Đặt giá bán | 48h
- Bán giá bao nhiêu? [0..]
Chụp ảnh | beside 72h
- Ảnh đẹp nhất [ảnh]
- Đủ ảnh cho trang sản phẩm
Duyệt giá bán | owners yes 24h
Đưa lên cửa hàng | 24h
- Đã có trong Sản phẩm
- Đã hiện trên trang bán hàng`] },
  { id: 'broken', icon: 'Truck:crit', en: ['Goods came in broken', 'Told to the supplier in time, and paid back', `Write down what is broken | opener 4h
- From whom, on which purchase? [words]
- How many? [1..]
- A picture of it [photo]
Tell the supplier | 24h
- What did they promise? [A new one / Money back / Nothing yet]
What they promised is here | 336h
- It came, or the money is in the bank`], vi: ['Hàng về bị hỏng', 'Báo nhà cung cấp kịp lúc, được đền', `Ghi lại món nào hỏng | opener 4h
- Của ai, phiếu nhập nào? [ghi]
- Mấy món? [1..]
- Ảnh chụp [ảnh]
Báo nhà cung cấp | 24h
- Họ hứa gì? [Đổi cái mới / Trả lại tiền / Chưa hứa gì]
Đã nhận được phần đền | 336h
- Hàng đã về, hoặc tiền đã vào tài khoản`] },
  { id: 'spend', icon: 'Wallet:info', en: ['Buy something big', 'Asked for, agreed, then bought', `Say what you need | opener
- What, and what for? [words]
- What does it cost? [0..]
- What else did you look at? [words] ~
Agree to it | above yes 48h
Buy it | opener 72h
- The invoice is in Money
It is here and it works | opener 336h
- Is it what we wanted? [Yes / Not quite]`], vi: ['Mua món lớn', 'Đề nghị, duyệt, rồi mới mua', `Nói cần mua gì | opener
- Cần gì, để làm gì? [ghi]
- Giá bao nhiêu? [0..]
- Đã xem thêm chỗ nào? [ghi] ~
Duyệt mua | above yes 48h
Mua | opener 72h
- Hoá đơn đã nằm trong Tiền
Đã nhận và dùng được | opener 336h
- Có đúng thứ mình cần không? [Đúng / Chưa hẳn]`] },
  { id: 'starter', icon: 'UserPlus:info', en: ['Somebody new starts', 'Ready before the first day', `Say who starts, and when | opener
- Name and first day [words]
- What will they do? [words]
Get their place ready | 72h
- Key, phone and a place to sit
- They are in People, with a role
Papers are signed | beside 72h
- The contract is signed
- The bank account for their pay is known
The first day | above 240h
- Shown round and introduced
- Knows who to ask
How was the first week? | opener 240h
- What should we change? [words] ~`], vi: ['Người mới vào làm', 'Sẵn sàng trước ngày đầu tiên', `Nói rõ ai vào, ngày nào | opener
- Tên và ngày đầu tiên [ghi]
- Làm việc gì? [ghi]
Chuẩn bị chỗ làm | 72h
- Chìa khoá, điện thoại, chỗ ngồi
- Đã có trong Mọi người, đã có vai trò
Ký giấy tờ | beside 72h
- Hợp đồng đã ký
- Đã có số tài khoản nhận lương
Ngày đầu tiên | above 240h
- Đã dẫn đi xem và giới thiệu
- Biết cần thì hỏi ai
Tuần đầu thế nào? | opener 240h
- Nên thay đổi gì? [ghi] ~`] },
]
export const readyFlow = (one: ReadyFlow, lang: Lang): Pick<Flow, 'name' | 'line' | 'icon' | 'steps'> => ({ name: one[lang][0], line: one[lang][1], icon: one.icon, steps: readSteps(one[lang][2]) })
export { casesBySubject, casesOfKind, kindCounts } from './read.ts'
