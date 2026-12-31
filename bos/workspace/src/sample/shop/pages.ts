// origin: siso build. The pages a home shop really has written down, the two whiteboards its people plan on, and two screens built from its own tables:
// one for the counter, one for the wall of the back store.
import type { Board, Doc, Held, Lang, Part, PartOf, Screen, Table } from '../../base/model.ts'
import { HUE, Pen } from '../../boards/pen.ts'
import { write } from '../../docs/write.ts'
import { pictureOf } from './goods.ts'
import { GROUPS, say } from './words.ts'
import { midnight, type Year } from './year.ts'

const HOUR = 3_600_000
export function pages(year: Year, held: Held, { lang, pictures, tasks }: { lang: Lang; pictures: string; tasks: Table }): Required<Pick<Held, 'doc' | 'board' | 'screen' | 'part'>> {
  const { now, items } = year, t = (en: string, vi: string) => say(lang, [en, vi]), at = (day: number, hour: number) => Math.min(now, midnight(now, day) + hour * HOUR), currency = held.house![0]!.currency, money = (cents: number) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(cents / 10 ** (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2))
  const door = held.site?.[0]?.shop?.ways?.find((one) => !one.pickup), window = held.slip?.find((one) => one.id === 'c-window'), show = (window?.lines ?? []).map((one) => one.row), rug = items.find((one) => one.id === 'persian-rug-teal') ?? items.find((one) => one.family.group === 'rugs')!
  const page = (id: string, order: number, title: string, icon: string, by: string, when: number, text: string, more: Partial<Doc> = {}): Doc => ({ id, parent: null, order, title, icon, by, at: when, made: when - 30 * 24 * HOUR, body: write(text), ...more }), cover = (id: string, coverAt = 50) => (pictures ? { cover: pictureOf(pictures, id, 1400), coverAt } : {})

  const doc: Doc[] = [
    ...(held.doc ?? []),
    page('d-returns', 2, t('How we take things back', 'Cách mình nhận trả hàng'), 'Undo2:info', 'idris', at(-21, 10.5), t(`! info Lightbulb | 30 days, unused, in its box. If somebody comes on day 31 with a good reason, say yes.
## At the till
1. Find the order: the number is on the receipt, or ask for their name
2. Look at the thing together, and say what you see
3. Open the order, choose the piece, press **Take back**
4. The money goes back the way it came: card to card, cash from the drawer
## It came broken
- Take a photo before you say anything else
- Send a new one the same day, @[person:finn] keeps two of the most fragile things aside
- Broken glass stays in its box, nobody unpacks it in the shop
## When to ask
Over the counter you decide. When it is a lot of money, @[person:idris] has to say yes: the order asks for it by itself.`, `! info Lightbulb | 30 ngày, chưa dùng, còn hộp. Ngày thứ 31 mà có lý do chính đáng thì cứ nhận.
## Tại quầy
1. Tìm đơn: số in trên hoá đơn, hoặc hỏi tên khách
2. Cùng khách xem món hàng, thấy gì nói nấy
3. Mở đơn, chọn món, bấm **Nhận trả**
4. Hoàn tiền theo đúng cách đã trả: thẻ về thẻ, tiền mặt lấy từ ngăn kéo
## Hàng tới bị vỡ
- Chụp ảnh trước đã
- Gửi món mới ngay trong ngày, @[person:finn] luôn để riêng hai món dễ vỡ nhất
- Thuỷ tinh vỡ để yên trong hộp, đừng mở ra ở cửa hàng
## Khi nào cần hỏi
Ở quầy bạn tự quyết. Số tiền lớn thì @[person:idris] phải đồng ý, đơn hàng sẽ tự hỏi.`), { star: true }),
    page('d-days', 3, t('When we deliver', 'Khi nào mình giao hàng'), 'Truck:warn', 'mai', at(-13, 15), t(`## To the door
- Two to four days after the order${door ? `, ${money(door.price ?? 0)}, and free from ${money(door.free ?? 0)}` : ''}
- What is ordered after four in the afternoon counts as the next day
- @[person:kofi] is out from noon, and every parcel shows its place on the road
## To the shops
Mondays and Thursdays the van leaves the back store at eight. What a customer wants to fetch has to be on the list the evening before.
## Heavy things
[x] Sofas and beds: two people, so say it when you take the order
[x] Third floor and no lift: ask, do not promise
[ ] A second blanket for the glass tables, @[person:petra]`, `## Giao tận nhà
- Hai đến bốn ngày sau khi đặt${door ? `, phí ${money(door.price ?? 0)}, miễn phí từ ${money(door.free ?? 0)}` : ''}
- Đặt sau bốn giờ chiều thì tính sang ngày hôm sau
- @[person:kofi] đi giao từ trưa, kiện nào cũng xem được đang ở đâu
## Tới cửa hàng
Thứ hai và thứ năm xe rời kho lúc tám giờ. Khách muốn nhận tại tiệm thì phải ghi vào danh sách từ tối hôm trước.
## Hàng nặng
[x] Sofa và giường: cần hai người, nhớ ghi khi nhận đơn
[x] Tầng ba không thang máy: hỏi lại, đừng hứa
[ ] Thêm một tấm chăn cho bàn kính, @[person:petra]`)),
    page('d-till', 4, t('Opening the till', 'Mở quầy buổi sáng'), 'Store:ok', 'lena', at(-34, 9.6), t(`Ten minutes, always in the same order. The list is under Checklists, this is the why.
## The drawer
- Count it before the first sale, even when you closed it yourself last night
- What is missing in the morning was missing in the evening: write it down, nobody is angry
- Coins are in the blue box, @[person:owen] fills it on Fridays
## The card reader
> When it says it is thinking, give it a minute. When it still thinks after two, switch it off and on. @[person:duc] knows its moods.
## The first customer
Say hello before you say anything else. Most of them only want to see the lamps lit.`, `Mười phút, lúc nào cũng theo một thứ tự. Danh sách nằm ở trang Việc định kỳ, còn đây là lý do.
## Ngăn kéo
- Đếm trước đơn đầu tiên, kể cả khi tối qua chính bạn đóng
- Sáng thiếu là tối qua đã thiếu: cứ ghi lại, không ai giận
- Tiền xu ở hộp xanh, thứ sáu @[person:owen] bỏ thêm
## Máy quẹt thẻ
> Máy báo đang xử lý thì chờ một phút. Quá hai phút vẫn vậy thì tắt rồi bật lại. @[person:duc] rành cái máy này nhất.
## Người khách đầu tiên
Chào trước đã. Phần lớn chỉ muốn xem đèn lúc bật sáng.`)),
    page('d-window', 5, t('The Quayside window', 'Tủ kính Quayside'), 'Sparkles:action', 'idris', at(-1, 16.5), t(`Tables that look as if somebody just got up. @[person:ayla] and I change it tomorrow from three, @[person:kofi] brings the pieces.
## What goes in
${show.map((id) => `- @[row:${id}]`).join('\n')}
- Candles, none of them lit
::board b-window
## So that it works from the street
[x] One thing at eye height, nothing above it
[x] Prices you can read from the kerb
[ ] Lamp on until ten in the evening
[ ] A photo from outside, for @[person:suki]`, `Chiếc bàn như thể có người vừa đứng dậy. Mai từ ba giờ @[person:ayla] và tôi thay tủ, @[person:kofi] chở đồ tới.
## Bày những gì
${show.map((id) => `- @[row:${id}]`).join('\n')}
- Nến, không thắp
::board b-window
## Để nhìn từ đường vẫn đẹp
[x] Một món ngang tầm mắt, phía trên để trống
[x] Đứng ở lề đường vẫn đọc được giá
[ ] Đèn sáng tới mười giờ tối
[ ] Chụp một tấm từ bên ngoài cho @[person:suki]`), { star: true, ...cover((items.find((one) => /coffee-table/.test(one.id)) ?? rug).id) }),
    page('d-hands', 6, t('Who to ask', 'Cần gì thì hỏi ai'), 'Users:neutral', 'nora', at(-55, 11), t(`- A price that looks wrong: @[person:suki]
- A supplier who is late: @[person:petra]
- A customer who has not paid: @[person:bram], then @[person:owen]
- Somebody cannot come in: @[person:idris] for the shops, @[person:mai] for the back store
- Everything else, and whenever you are not sure: @[person:nora]`, `- Giá trông có vẻ sai: @[person:suki]
- Nhà cung cấp trễ hẹn: @[person:petra]
- Khách chưa trả tiền: @[person:bram], rồi tới @[person:owen]
- Có người nghỉ đột xuất: @[person:idris] cho hai cửa hàng, @[person:mai] cho kho
- Chuyện khác, hoặc khi chưa chắc: @[person:nora]`)),
  ]

  const nameOf = (id: string) => items.find((one) => one.id === id)?.name ?? '', wall = { wide: 4 as const }
  const pen = new Pen('mark-'); pen.words(0, 0, t('Quayside, the next window', 'Quayside, tủ kính sắp tới'), { size: 38 })
  pen.box(0, 90, 1100, 520, '', { fill: HUE.ink[0], stroke: 'transparent', round: false }); pen.line([[0, 90], [0, 610], [1100, 610], [1100, 90]], wall); pen.words(550, 624, t('The street', 'Phía đường'), { size: 22, align: 'center' })
  const main = pen.box(330, 330, 440, 130, t('Table for six, oak', 'Bàn sáu người, gỗ sồi'), { fill: HUE.orange[0], stroke: HUE.orange[2], size: 24 })
  show.slice(0, 3).forEach((id, n) => { pen.round(360 + n * 135, 190, 116, 116, nameOf(id).split(',')[0]!, { fill: HUE.teal[1], stroke: HUE.teal[2], size: 15 }) })
  pen.box(60, 400, 200, 170, rug.name, { fill: HUE.blue[1], stroke: HUE.blue[2], size: 18 }); pen.round(860, 150, 150, 150, t('Lamp, on until ten', 'Đèn, sáng tới 10 giờ'), { fill: HUE.yellow[1], stroke: HUE.yellow[2], size: 18 })
  const eye = pen.note(1190, 300, t('Eye height. Nothing above it!', 'Ngang tầm mắt. Phía trên để trống!'), 'yellow', { w: 230, h: 110, size: 20 }); pen.arrow(eye, main, '', { stroke: HUE.yellow[2] })
  pen.note(1190, 470, t('Kofi: the three boxes, by two', 'Kofi: ba thùng hàng, trước 2 giờ'), 'green', { w: 230, h: 100, size: 20 }); pen.note(-300, 200, t('Ayla: chairs stay out, people step over them', 'Ayla: đừng để ghế, khách hay vấp'), 'red', { w: 240, h: 130, size: 20 })
  const map = new Pen('mark-'), rooms = Object.entries(GROUPS), many = (group: string) => items.filter((one) => one.family.group === group).length, hues = ['blue', 'orange', 'green', 'violet', 'red', 'yellow'] as const
  map.words(0, 0, t('Back store: what lies where', 'Kho: thứ gì nằm ở đâu'), { size: 38 }); map.box(-30, 80, 1180, 640, '', { fill: HUE.ink[0], stroke: 'transparent', round: false }); map.line([[480, 720], [-30, 720], [-30, 80], [1150, 80], [1150, 720], [660, 720]], wall); map.words(570, 730, t('Gate, van', 'Cổng, xe'), { size: 20, align: 'center' })
  rooms.forEach(([id, { say: both }], n) => { const x = (n % 4) * 285, y = 110 + Math.floor(n / 4) * 190, hue = HUE[hues[n % 6]!]; map.box(x, y, 250, 130, `${'ABCDEFGHIJKL'[n]}  ${say(lang, both)}\n${t(`${many(id)} things`, `${many(id)} món`)}`, { fill: hue[1], stroke: hue[2], size: 20 }) })
  map.note(-310, 130, t('Sofas stay low. Two people, always.', 'Sofa để dưới thấp. Luôn cần hai người.'), 'yellow', { w: 230, h: 120, size: 20 })
  map.note(1200, 500, t('Garden comes in April. Shelf L free by then!', 'Đồ vườn về tháng tư. Dọn trống kệ L trước đó!'), 'green', { w: 230, h: 130, size: 20 }); map.note(-310, 330, t('Rosa counts F next', 'Rosa đếm kệ F tiếp theo'), 'violet', { w: 230, h: 90, size: 20 })
  const board: Board[] = [{ id: 'b-window', title: t('Quayside window', 'Tủ kính Quayside'), icon: 'Sparkles:action', by: 'idris', made: at(-3, 14), at: at(-1, 16.3), hands: { idris: at(-1, 16.3), ayla: at(-2, 12), kofi: at(-2, 17) }, star: true, drawn: pen.drawn }, { id: 'b-store', title: t('Back store, shelf by shelf', 'Kho, từng kệ một'), icon: 'Warehouse:warn', by: 'mai', made: at(-48, 10), at: at(-6, 9.5), hands: { mai: at(-6, 9.5), rosa: at(-8, 15), finn: at(-20, 11) }, drawn: map.drawn }]

  type Said = [what: PartOf, wide: number, tall?: true]
  const state = tasks.fields.find((one) => one.type === 'choice')!.id, open = { field: state, is: 'not' as const, value: ['done'] }, parts = (screen: string, by: string, when: number, all: Said[]) => all.map(([what, wide, tall], n): Part => ({ id: `${screen}-${n}`, screen, order: n + 1, what, wide, ...(tall ? { tall } : {}), by, at: when }))
  const screen: Screen[] = [{ id: 's-counter', name: t('At the counter', 'Ở quầy'), icon: 'Store:action', order: 1, by: 'idris', at: at(-26, 10) }, { id: 's-back', name: t('Back store wall', 'Màn hình kho'), icon: 'Warehouse:warn', order: 2, by: 'mai', at: at(-17, 9) }]
  const part = [
    ...parts('s-counter', 'idris', at(-26, 10), [
      [{ is: 'press', words: t('New sale', 'Bán hàng'), does: { way: 'go', to: 'till' } }, 12], [{ is: 'press', words: t('Somebody needs help', 'Có khách cần giúp'), does: { way: 'say', room: 'shops', words: t('Somebody at the counter needs help', 'Có khách ở quầy cần giúp') } }, 12],
      [{ is: 'rows', table: 'products', as: 'gallery', tests: [{ field: 'was', is: 'filled' }], sort: { field: 'price' } }, 8, true], [{ is: 'round', list: 'l-open-1' }, 4, true], [{ is: 'picked', table: 'products' }, 6, true], [{ is: 'talk', room: 'shops' }, 6, true],
    ]),
    ...parts('s-back', 'mai', at(-17, 9), [
      [{ is: 'number', ask: { of: 'table', table: 'products', tests: [{ field: 'here', is: 'short' }] }, as: 'number' }, 4], [{ is: 'number', ask: { of: 'table', table: tasks.id, tests: [{ field: 'due', is: 'late' }, open] }, as: 'number' }, 4], [{ is: 'number', ask: { of: 'checks', figure: 'share', step: 'week' }, as: 'number' }, 4],
      [{ is: 'rows', table: 'products', as: 'gallery', tests: [{ field: 'here', is: 'short' }], sort: { field: 'group' } }, 8, true], [{ is: 'round', list: 'l-back' }, 4, true], [{ is: 'talk', room: 'back' }, 8, true], [{ is: 'team' }, 4, true],
    ]),
  ]
  return { doc, board, screen, part }
}
