// @vitest-environment jsdom
// A shop coming over from another shop system: its files are read as those systems write them, a trial says what comes and what does not, it is made once,
// and one press takes all of it back for a day.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { asCsv, backOf, takeBack } from '../workspace/src/goods/file.ts'
import { axesOf } from '../workspace/src/goods/kinds.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { bookOf } from '../workspace/src/order-rules/book.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { wordsOf } from '../workspace/src/tables/move-words.ts'
import { OLD, coming, homes, moves, planMove, runMove, undoMove } from '../workspace/src/tables/moving.ts'
import { figure, kindOf, outLines, plain, readShop, type ShopFile } from '../workspace/src/sheets-in/shopfile.ts'

beforeEach(() => { setLocale('en') })
const TODAY = '2026-06-01', house = () => new Box(memorySource(), bare({ name: 'Shop', currency: 'EUR' }) as Held)
const read = (text: string, name = 'f.csv'): ShopFile => readShop(name, cellsOf(text), TODAY)!
const go = (box: Box, files: ShopFile[], online = false) => runMove(box, files, { online, words: wordsOf(false), name: 'From the old shop' })
const live = (box: Box, table: string | undefined) => box.all('row').filter((one) => one.table === table && !one.bin)
// As the shop systems describe their own files; everything in them is made up.
const NEW = `Title,URL handle,Description,Vendor,Product category,Type,Tags,Published on online store,Status,SKU,Barcodes,Option1 name,Option1 value,Option2 name,Option2 value,Price,Compare-at price,Cost per item,Inventory tracker,Inventory quantity,Weight value (grams),Product image URL,Image position,Variant image URL,Gift card,SEO title
Oak stool,oak-stool,"<p>Solid <b>oak</b>.</p><ul><li>45 cm</li></ul>",Fernhill,Home > Seats,Stools,"oak, seats",TRUE,Active,OS-R-S,ean:4006381333931;,Colour,Red,Size,Small,49.90,59.90,20.00,shopify,7,1250,https://old.example/a.jpg,1,https://old.example/red.jpg,FALSE,Buy it
,oak-stool,,,,,,,,OS-R-L,,,Red,,Large,54.90,,21.00,shopify,0,1500,https://old.example/b.jpg,2,,,
,oak-stool,,,,,,,,OS-B-S,,,Blue,,Small,abc,,,shopify,3,,,,,,
,oak-stool,,,,,,,,,,,,,,,,,,,,https://old.example/c.jpg,3,,,
Linen towel,linen-towel,Soft.,Fernhill,,Towels,,TRUE,draft,LT-1,,Title,Default Title,,,12,,,,,,,,,,
Voucher,voucher,,Fernhill,,,,TRUE,active,GV,,Title,Default Title,,,25,,,,,,,,,TRUE,
`
const OLDER = `Handle,Title,Body (HTML),Vendor,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Grams,Variant Inventory Tracker,Variant Inventory Qty,Variant Price,Variant Compare At Price,Variant Barcode,Image Src,Gift Card,Status
mug,Mug,,Fernhill,Cups,,true,Title,Default Title,M-1,300,shopify,4,9.50,,,https://old.example/m.jpg,false,active
bowl,Bowl,,Fernhill,Cups,,false,Title,Default Title,M-1,300,shopify,4,9.50,,,,false,active
plate,Plate,,Fernhill,Cups,,true,Title,Default Title,P-1,300,shopify,4,8,,,,false,active
`
const PEOPLE = `First Name,Last Name,Email,Accepts Email Marketing,Default Address Company,Default Address Address1,Default Address Address2,Default Address City,Default Address Province Code,Default Address Country Code,Default Address Zip,Default Address Phone,Phone,Accepts SMS Marketing,Accepts WhatsApp Marketing,Total Spent,Total Orders,Note,Tax Exempt,Tags
Wren,Alder,wren@x.example,yes,,1 Mill Lane,,Harrowby,,GB,'0123,,'+442079460401,no,no,40.00,2,Rings twice,no,vip
Teal,Harker,teal@x.example,no,Harker Ltd,,,Harrowby,,GB,,+44 20 7946 0402,,no,no,0,0,,no,
,,,no,,,,,,,,,,no,no,0,0,,no,
Fenn,Ash,fenn@x.example,,,,,,,,,,,,,,,,,
Fen,Ash,FENN@x.example,yes,,,,,,,,,,,,,,,,
`
const ORDERS = `Name,Email,Financial Status,Paid at,Fulfillment Status,Fulfilled at,Accepts Marketing,Currency,Subtotal,Shipping,Taxes,Total,Discount Code,Discount Amount,Shipping Method,Created at,Lineitem quantity,Lineitem name,Lineitem price,Lineitem sku,Billing Name,Shipping Name,Shipping Address1,Shipping City,Shipping Zip,Shipping Country,Notes,Cancelled at,Payment Method,Refunded Amount,Phone
#1001,wren@x.example,paid,2026-03-01 10:22:31 -0500,fulfilled,2026-03-02 09:00:00 -0500,yes,EUR,99.80,5.00,0,104.80,,0,Post,2026-03-01 10:22:30 -0500,2,Oak stool - Red / Small,49.90,OS-R-S,Wren Alder,Wren Alder,1 Mill Lane,Harrowby,'0123,GB,Ring,,card,0,
#1001,wren@x.example,,,,,,,,,,,,,,2026-03-01 10:22:30 -0500,1,Mug,9.50,M-1,,,,,,,,,,,
#1002,nobody@x.example,partially_refunded,,,,no,EUR,10,0,0,10.00,,0,Post,2026-04-02 08:00:00 -0500,1,Mug,9.50,M-1,Marlow Finch,,,,,,,,card,3,
#1003,,pending,,,,no,USD,10,0,0,10.00,,0,Post,2026-04-03 08:00:00 -0500,1,Mug,9.50,M-1,,,,,,,,,card,0,
#1004,teal@x.example,refunded,,,,no,EUR,10,0,0,10.00,,0,Post,2026-04-03 08:00:00 -0500,1,Mug,9.50,M-1,,,,,,,,2026-04-04 08:00:00 -0500,card,10,
#1005,teal@x.example,paid,,,,no,EUR,10,0,0,ten,,0,Post,2026-04-03 08:00:00 -0500,1,Mug,9.50,M-1,,,,,,,,,card,0,
`
const WOO = `ID,Type,SKU,Name,Published,"Is featured?","Visibility in catalog","Short description",Description,"Date sale price starts","Date sale price ends","Tax status","In stock?",Stock,"Backorders allowed?","Weight (lbs)","Sale price","Regular price",Categories,Tags,Images,Parent,"Grouped products","External URL",Position,"Attribute 1 name","Attribute 1 value(s)","Attribute 1 visible","Attribute 1 global","Attribute 2 name","Attribute 2 value(s)"
44,variable,tee,Tee,1,0,visible,Short.,Long.,,,taxable,1,,0,.5,,,"Clothing > Tees, Sale",,"https://old.example/1.jpg, https://old.example/2.jpg",,,,0,Color,"Blue, Red",1,1,Size,"L, M"
61,variation,tee-b-l,"Tee - Blue, L",1,0,visible,,,,,taxable,1,5,0,,,"20,50",,,https://old.example/blue.jpg,tee,,,1,Color,Blue,,1,Size,L
62,variation,,"Tee - Red, M",1,0,visible,,,,,taxable,1,parent,0,.6,15,20,,,,id:44,,,2,Color,Red,,1,Size,M
63,variation,x-1,"Lost - Red",1,0,visible,,,,,taxable,1,,0,,,20,,,,id:999,,,2,Color,Red,,1,,
46,simple,cap,Cap,-1,0,visible,,,2026-01-01,2026-02-01,taxable,1,,0,2,18,25,Hats,wool,,,,,0,Color,Blue,1,1,,
47,grouped,set,Set,1,0,visible,,,,,taxable,1,,0,,,,,,,,"tee, cap",,0,,,,,,
48,external,pen,Pen,1,0,visible,,,,,taxable,1,,0,,,3,,,,,,https://else.example,0,,,,,,
`
describe('their files', () => {
  it('are known by what only they have together, and a sheet of our own is none of them', () => {
    expect([NEW, OLDER, PEOPLE, ORDERS, WOO, '"Name","Username","Last Active","Sign Up","Email","Orders","Total Spend","AOV"\n', '"Date","Order #","N. Revenue (formatted)","Status","Customer","Net Sales"\n'].map((text) => { const kind = kindOf(cellsOf(text)[0]!); return `${kind?.maker} ${kind?.part}` })).toEqual(['shopify goods', 'shopify goods', 'shopify people', 'shopify orders', 'woocommerce goods', 'woocommerce people', 'woocommerce orders'])
    for (const heads of [['Name', 'Email', 'Phone'], ['Code', 'Name', 'Price'], ['Title', 'Price'], ['First Name', 'Last Name', 'Email'], []]) expect(kindOf(heads)).toBeUndefined()
  })
  it('a figure has one mark and no thousands; anything else is no figure', () => { expect(['49.90', '20,50', '.5', '', "'12", '1.234', '1,234.50', 'abc', '€5'].map(figure)).toEqual([49.9, 20.5, .5, undefined, 12, 1.234, null, null, null]) })
  it('a page becomes words, and what looks like a tag and is none stays', () => { expect(plain('<p>Solid <b>oak</b> &amp; ash.</p><ul><li>45 cm</li><li>1 &lt; 2</li></ul><script>x()</script>')).toBe('Solid oak & ash.\n\n• 45 cm\n• 1 < 2'); expect(plain('a < b and c > d')).toBe('a < b and c > d'); expect(plain('&#8217;&#xe9;&#99999999;&bogus;')).toBe('’é&#99999999;&bogus;') })
  it('one product with its kinds: what stands on the first line holds for all, and a line with only a picture is none', () => {
    const { goods, lost } = read(NEW); expect(goods.map((one) => [one.title, one.choices.map((each) => each.value).join('/'), one.price, one.stock, one.live, one.off])).toEqual([['Oak stool', 'Red/Small', 49.9, 7, true, undefined], ['Oak stool', 'Red/Large', 54.9, 0, true, undefined], ['Oak stool', 'Blue/Small', undefined, 3, true, 'price'], ['Linen towel', '', 12, undefined, false, undefined], ['Voucher', '', 25, undefined, true, 'gift']])
    expect(goods[0]).toMatchObject({ code: 'OS-R-S', was: 59.9, cost: 20, brand: 'Fernhill', group: 'Stools', words: 'Solid oak.\n\n• 45 cm', grams: 1250, pictures: ['https://old.example/red.jpg', 'https://old.example/a.jpg', 'https://old.example/b.jpg', 'https://old.example/c.jpg'] }); expect(lost.map((one) => one.name)).toContain('SEO title')
  })
  it('the headings of before are read as well, and two with one code both stay out', () => { expect(read(OLDER).goods.map((one) => [one.title, one.price, one.live, one.off])).toEqual([['Mug', 9.5, true, 'twice'], ['Bowl', 9.5, false, 'twice'], ['Plate', 8, true, undefined]]) })
  it('the other system: a kind takes from its product what it does not say, a sale that is over is none', () => {
    const { goods } = read(WOO); expect(goods.map((one) => [one.title, one.choices.map((each) => `${each.name} ${each.value}`).join('/'), one.price, one.was, one.stock, one.live, one.off])).toEqual([['Tee', 'Color Blue/Size L', 20.5, undefined, 5, true, undefined], ['Tee', 'Color Red/Size M', 15, 20, undefined, true, undefined], ['Lost - Red', 'Color Red', 20, undefined, undefined, true, 'orphan'], ['Cap', '', 25, undefined, undefined, false, undefined], ['Set', '', undefined, undefined, undefined, true, 'bundle'], ['Pen', '', 3, undefined, undefined, true, 'away']])
    expect(goods[0]).toMatchObject({ group: 'Tees', words: 'Short.\n\nLong.', pictures: ['https://old.example/blue.jpg', 'https://old.example/1.jpg', 'https://old.example/2.jpg'] }); expect(Math.round(goods[1]!.grams!)).toBe(272); expect(goods[3]!.words).toBe('Color: Blue')
  })
  it('who said yes to mail, and nobody else', () => {
    const file = read(PEOPLE); expect(file.people.map((one) => [one.name, one.mail, one.off])).toEqual([['Wren Alder', true, undefined], ['Teal Harker', false, undefined], ['', false, 'nameless'], ['Fenn Ash', false, 'twice'], ['Fen Ash', true, 'twice']]); expect(file.people[0]).toMatchObject({ phone: '+442079460401', address: '1 Mill Lane, 0123 Harrowby, GB' })
    const other = read('"Name","Username","Last Active","Sign Up","Email","Orders","Total Spend","AOV","Country / Region","City","Region","Postal Code"\n"Wren Alder",wren,2026-01-01,2025-01-01,wren@x.example,2,40,20,GB,Harrowby,,0123\n'); expect(other.asked).toBe(false); expect(other.people[0]!.mail).toBeUndefined()
  })
  it('an order with several lines is one, and what was paid and sent is told', () => {
    expect(read(ORDERS).orders.map((one) => [one.number, one.day, one.total, one.paid, one.went, one.off])).toEqual([['#1001', '2026-03-01', 104.8, 'paid', 'sent', undefined], ['#1002', '2026-04-02', 10, 'part', 'waits', undefined], ['#1003', '2026-04-03', 10, 'open', 'waits', 'money'], ['#1004', '2026-04-03', 10, 'back', 'off', undefined], ['#1005', '2026-04-03', undefined, 'paid', 'waits', 'unread']]); expect(read(ORDERS).orders[0]!.what).toBe('2 × Oak stool - Red / Small\n1 × Mug')
    const woo = read('"Date","Order #","N. Revenue (formatted)","Status","Customer","Customer type","Product(s)","Items sold","Coupon(s)","Net Sales","Attribution"\n"2026-05-01 10:00:00",77,"€20.00",completed,"Wren Alder",returning,"1× Tee, 2× Cap, wool",3,,20,Direct\n').orders[0]!; expect(woo).toMatchObject({ number: '77', day: '2026-05-01', total: 20, paid: 'paid', went: 'sent', what: '1× Tee\n2× Cap, wool' })
  })
})
describe('coming over', () => {
  const all = () => [read(NEW, 'products.csv'), read(PEOPLE, 'customers.csv'), read(ORDERS, 'orders.csv')]
  it('a trial makes nothing; then it is all made at once, in a house that had nothing', () => {
    const box = house(), before = JSON.stringify([box.all('table'), box.all('row')]), plan = planMove(box, all()); expect(coming(plan)).toBe(3 + 2 + 3); expect(JSON.stringify([box.all('table'), box.all('row')])).toBe(before)
    go(box, all()); const { goods, people, orders } = homes(box), things = thingsOf(box); expect(things.map((one) => [one.name, one.price, one.code, one.group, one.brand])).toEqual([['Oak stool, Red, Small', 4990, 'OS-R-S', 'Stools', 'Fernhill'], ['Oak stool, Red, Large', 5490, 'OS-R-L', 'Stools', 'Fernhill'], ['Linen towel', 1200, 'LT-1', 'Towels', 'Fernhill']])
    expect(things.map((one) => one.family)).toEqual(['Oak stool', 'Oak stool', '']); expect(axesOf(goods!).map((one) => one.name)).toEqual(['Colour', 'Size']); expect(things.map((one) => one.level)).toEqual([7, 0, undefined])
    const mail = people!.fields.find((one) => one.type === 'check')!; expect(live(box, people!.id).map((one) => one.values[mail.id])).toEqual([true, undefined]); const [wren] = live(box, people!.id); expect(live(box, orders!.id).map((one) => [one.values.number, one.values.client, one.values.total])).toEqual([['#1001', [wren!.id], 104.8], ['#1002', undefined, 10], ['#1004', [live(box, people!.id)[1]!.id], 10]])
  })
  it('what was sold there moves nothing here: no order, no payment, no bill, no stock', () => { const box = house(); go(box, all()); expect([box.all('order'), box.all('payment'), box.all('trip')].map((one) => one.length)).toEqual([0, 0, 0]); expect(bookOf(box.all('payment'), 'EUR').entries).toHaveLength(0) })
  it('nothing stands in the shop on the web unless that was asked, and then only what was on sale there', () => {
    const online = (box: Box) => thingsOf(box).filter((one) => one.online).map((one) => one.name); let box = house(); go(box, all()); expect(online(box)).toEqual([]); box = house(); go(box, all(), true); expect(online(box)).toEqual(['Oak stool, Red, Small', 'Oak stool, Red, Large'])
  })
  it('the same files again do nothing', () => { const box = house(); go(box, all()); const n = box.all('row').length; expect(coming(planMove(box, all()))).toBe(0); expect(go(box, all())).toBeUndefined(); expect(box.all('row')).toHaveLength(n) })
  it('what stayed out is got back as a file, mended, and joins the ones it belongs to', () => {
    const box = house(), file = read(NEW, 'products.csv'); go(box, [file]); const left = outLines(file); expect(left.map(({ one }) => one.off)).toEqual(['price', 'gift']); const again = read(asCsv([[...file.heads, 'Why it stayed out'], ...left.map(({ line }) => [...line, 'why'])]).replace('abc', '49.90')); expect(again.goods[0]).toMatchObject({ title: 'Oak stool', price: 49.9, choices: [{ name: 'Colour', value: 'Blue' }, { name: 'Size', value: 'Small' }] }); expect(again.lost.map((one) => one.name)).not.toContain('Why it stayed out')
    go(box, [again]); const stools = thingsOf(box).filter((one) => one.family); expect(stools.map((one) => one.name)).toEqual(['Oak stool, Red, Small', 'Oak stool, Red, Large', 'Oak stool, Blue, Small']); expect(new Set(stools.map((one) => one.family)).size).toBe(1)
  })
  it('one press takes all of it back, with the tables made for it, and only for a day', () => {
    vi.useFakeTimers({ now: new Date('2026-06-01T10:00:00Z'), toFake: ['Date'] }); try {
      const box = house(), tables = box.all('table').length; go(box, all()); const haul = moves(box)[0]!; expect(moves(box)).toHaveLength(1); expect(box.all('haul').flatMap((one) => backOf(box, one)).filter((one) => one.stays)).toEqual([]); expect(undoMove(box, haul)).toBe(8); expect(box.all('table')).toHaveLength(tables); expect(box.all('row').filter((one) => !one.bin)).toHaveLength(0); expect(coming(planMove(box, all()))).toBe(8)
      go(box, all()); const later = moves(box)[0]!; vi.setSystemTime(new Date('2026-06-02T10:00:01Z')); expect(undoMove(box, later)).toBe(0); expect(takeBack(box, later.id)).toBe(0); expect(box.all('row').filter((one) => !one.bin)).toHaveLength(8)
    } finally { vi.useRealTimers() }
  })
  it('what somebody changed since stays, and so does its table', () => {
    const box = house(); go(box, all()); const { goods } = homes(box), towel = thingsOf(box).find((one) => one.name === 'Linen towel')!; box.patch('row', towel.id, { values: { ...towel.row.values, [goods!.sell!.price]: 13 }, at: Date.now() }); expect(undoMove(box, moves(box)[0]!)).toBe(0); expect(undoMove(box, moves(box)[0]!, true)).toBe(7); expect(thingsOf(box).map((one) => one.name)).toEqual(['Linen towel']); expect(box.one('table', OLD)).toBeUndefined()
  })
  it('those we know already stay as they are, by code, by address and by number', () => {
    const box = house(); go(box, [read(NEW)]); const stool = thingsOf(box)[0]!; box.patch('row', stool.id, { values: { ...stool.row.values, [homes(box).goods!.sell!.price]: 99 } }); expect(planMove(box, [read(NEW)]).goods.map((one) => one.does)).toEqual(['there', 'there', 'out', 'there', 'out']); go(box, [read(OLDER), read(NEW)]); expect(thingsOf(box).find((one) => one.id === stool.id)!.price).toBe(9900); expect(thingsOf(box).map((one) => one.name)).toContain('Plate')
  })
  it('more than three sorts of choice: the ones most products use have their own column, the others share one', () => {
    const line = (n: number, name: string, value: string, name2 = '', value2 = '') => `T${n},t${n},C${n},${name},${value},${name2},${value2},5`, file = read(['Title,URL handle,SKU,Option1 name,Option1 value,Option2 name,Option2 value,Price', line(1, 'Size', 'S', 'Colour', 'Red'), line(2, 'Size', 'M', 'Color', 'Blue'), line(3, 'Length', '2 m', 'Finish', 'Matt'), line(4, 'Scent', 'Rose')].join('\n')), box = house()
    expect(planMove(box, [file]).shares).toEqual(['Length', 'Finish', 'Scent']); go(box, [file]); const table = homes(box).goods!, axes = axesOf(table); expect(axes.map((one) => one.name)).toEqual(['Size', 'Colour', 'Choice']); expect(live(box, table.id).map((one) => axes.map((field) => one.values[field.id] ?? ''))).toEqual([['S', 'Red', ''], ['M', 'Blue', ''], ['', '', '2 m, Matt'], ['', '', 'Rose']])
  })
  it('a shop of thousands is kept in pieces that can be sent, and goes back as one', () => {
    const box = house(), file = read(['Title,URL handle,Description,SKU,Price', ...Array.from({ length: 3000 }, (_, n) => `Thing ${n},thing-${n},${'word '.repeat(60)},T-${n},${n % 90 + 1}`)].join('\n')), start = performance.now(); go(box, [file]); expect(box.all('haul').length).toBeGreaterThan(3); expect(Math.max(...box.all('haul').map((one) => JSON.stringify(one).length))).toBeLessThan(400_000); expect(undoMove(box, moves(box)[0]!)).toBe(3000); expect(performance.now() - start).toBeLessThan(5000)
  })
})

describe('a number that does not say who it is', () => {
  const person = (name: string, phone: string, email = '') => ({ at: [0], name, phone, email, address: '', town: '', note: '', tags: '' })
  const order = (number: string, name: string, phone: string, email = '') => ({ at: [0], number, name, phone, email, day: TODAY, total: 5, currency: 'EUR', paid: 'paid' as const, went: 'sent' as const, address: '', what: '', note: '' })
  const file = (people: ReturnType<typeof person>[], orders: ReturnType<typeof order>[] = []): ShopFile[] => [{ ...read(PEOPLE), name: 'people.csv', lines: [], lost: [], people }, ...(orders.length ? [{ ...read(PEOPLE), name: 'orders.csv', part: 'orders' as const, lines: [], lost: [], people: [], orders }] : [])]
  const book = (box: Box) => live(box, homes(box).people?.id).map((one) => ({ id: one.id, name: String(one.values[homes(box).people!.fields[0]!.id]) })), names = (box: Box) => book(box).map((one) => one.name).sort()
  const whose = (box: Box) => Object.fromEntries(live(box, OLD).map((one) => [one.values.number, one.values.client ? `is ${book(box).find((each) => each.id === (one.values.client as string[])[0])?.name}` : `text ${one.values.who}`]))
  it('all zeros is nobody: each customer is made, each order goes to its own, and a second time makes no doubles', () => {
    const box = house(), all = file([person('Ann', '0000000000'), person('Bo', '000 000 0000'), person('Cy', '000')], [order('1', 'Ann', '0000000000'), order('2', 'Bo', '0000000000'), order('3', 'Di', '0000000000')]); go(box, all)
    expect(names(box)).toEqual(['Ann', 'Bo', 'Cy']); expect(whose(box)).toEqual({ 1: 'is Ann', 2: 'is Bo', 3: 'text Di' })
    expect(coming(planMove(box, all))).toBe(0); go(box, file([person('Ed', '0000000000')])); expect(names(box)).toEqual(['Ann', 'Bo', 'Cy', 'Ed'])
  })
  it('one number for two names is two customers, and an order goes to the one of that name or to nobody', () => {
    const box = house(), all = file([person('Ann', '0987000201'), person('Bo', '0987 000 201'), person('ANN', '+84 987 000 201')], [order('1', 'Ann', '0987000201'), order('2', 'bo', '0987000201'), order('3', 'Di', '0987000201')]); go(box, all)
    expect(names(box)).toEqual(['Ann', 'Bo']); expect(whose(box)).toEqual({ 1: 'is Ann', 2: 'is Bo', 3: 'text Di' }); expect(coming(planMove(box, all))).toBe(0)
  })
  it('two of one name and one number: the order keeps its name as words', () => {
    const box = house(); go(box, file([person('Ann', '0987000201', 'a@x.example'), person('Ann', '0987000201', 'b@x.example')], [order('1', 'Ann', '0987000201'), order('2', 'Ann', '0987000201', 'b@x.example')]))
    expect(whose(box)).toEqual({ 1: 'text Ann', 2: 'is Ann' })
  })
  it('one in the book has the number of somebody new: that one is made, and gets their own order', () => {
    const box = house(); go(box, file([person('Ann', '0987000201')])); const all = file([person('Ann', '0987000201'), person('Bo', '0987000201')], [order('1', 'Bo', '0987000201'), order('2', 'ann', '0987000201'), order('3', 'Di', '0987000201')]); go(box, all)
    expect(names(box)).toEqual(['Ann', 'Bo']); expect(whose(box)).toEqual({ 1: 'is Bo', 2: 'is Ann', 3: 'text Di' }); expect(coming(planMove(box, all))).toBe(0)
  })
  it('another name on the only number like it stays words, and no name at all goes by the number', () => {
    const box = house(); go(box, file([person('Ann', '0987000201')])); go(box, file([], [order('1', 'Bo', '0987000201'), order('2', '', '0987000201')])); expect(whose(box)).toEqual({ 1: 'text Bo', 2: 'is Ann' })
  })
})
