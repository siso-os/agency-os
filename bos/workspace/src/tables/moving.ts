// origin: siso build. A shop coming over from another shop system: its files (`shopfile.ts`) laid beside what is here, so that everybody sees what comes, what
// is there already and what stays out before anything is made. It is made in one step, and for a day one press takes all of it back. What was sold there
// comes as a table of its own: it moves no stock, owes nobody anything and is in none of our figures.
import { minorDigits } from '@siso-blocks/bos'
import { TONES } from '../base/glyph-names.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { newId, type Choice, type Field, type Haul, type Row, type Table } from '../base/model.ts'
import { peopleTables } from '../customers/who.ts'
import { backOf, keepHaul, linesIn, mayGoBack, stepOf, steps, takeBack } from '../goods/file.ts'
import { AXES, axesOf, giveAxes } from '../goods/kinds.ts'
import { shopTables, textIn, thingsOf } from '../goods/list.ts'
import { digits } from '../base/phones.ts'
import { stockOf } from '../stock/stock.ts'
import type { Bought, Client, Good, Off, Part, ShopFile } from '../sheets-in/shopfile.ts'
import { makeRows } from '../fields/api.ts'

/** The words for what is made here first: tables, their columns, and the choices of an old order. */
export interface MoveWords { goods: string; good: string; people: string; client: string; orders: string; order: string; name: string; picture: string; price: string; was: string; cost: string; code: string; group: string; brand: string; about: string; stock: string; online: string; weight: string; email: string; phone: string; address: string; town: string; note: string; mail: string; sms: string; number: string; day: string; total: string; paid: string; state: string; what: string; who: string; choice: string; family: string; all: string; isPaid: string; isPart: string; isOpen: string; isBack: string; sent: string; waits: string; off: string }
export type Does = 'make' | 'there' | 'out'
export interface Step<T> { one: T; file: ShopFile; name: string; does: Does; off?: Off | 'columns' }
export interface MovePlan { goods: Step<Good>[]; people: Step<Client>[]; orders: Step<Bought>[]; /** Choices that share a column, because three is the most a product can differ in. */ shares: string[]; /** Columns of theirs with nowhere to go, and how many lines say something there. */ lost: { file: string; name: string; n: number }[] }
/** Old orders have their table by this name, so a second file adds to the first. */
export const OLD = 'old-orders'
const DAY = 86_400_000, SAME = [['color', 'colour', 'mau', 'mau sac'], ['size', 'kich thuoc', 'kich co', 'co'], ['material', 'chat lieu'], ['weight', 'can nang', 'trong luong', 'khoi luong'], ['address', 'dia chi'], ['note', 'notes', 'ghi chu'], ['tags', 'tag', 'nhan'], ['town', 'city', 'thanh pho', 'noi o']]
const alike = (a: string, z: string) => { const one = fold(a), two = fold(z); return one === two || SAME.some((some) => some.includes(one) && some.includes(two)) }
const called = (table: Table | undefined, ...names: string[]): Field | undefined => table?.fields.find((field) => ['text', 'long', 'choice', 'choices'].includes(field.type) && names.some((name) => alike(field.name, name)))
/** "Mug, red, large". */
export const calledAs = (one: Good): string => [one.title, ...one.choices.map((each) => each.value).filter((value) => !fold(one.title).split(/[\s,]+/).includes(fold(value)))].join(', ')
/** Nothing but zeros is what somebody types who has no number: it says nobody. */
const noNumber = (said: string) => !/[1-9]/.test(digits(said)), phoneKey = (said: string) => { const all = digits(said); return all.length >= 8 && !noNumber(all) ? all.slice(-9) : '' }
/** Who a number says it is: two people may share one, so only it and the name together. A stand-in is as good as any here. */
const holder = (name: string, phone: string) => (phoneKey(phone) || (digits(phone) && noNumber(phone)) ? `${phoneKey(phone) || 0} ${fold(name)}` : '')
const mailField = (table: Table | undefined, says: RegExp) => table?.fields.find((one) => one.type === 'check' && says.test(fold(one.name)))
const MAIL = /news|e-?mail|marketing|tin qua/, SMS = /\bsms\b|text message|tin nhan/

/** Where each kind of choice stands. Three columns are the most: when there are more, those most products use have their own and the rest share the last. */
function axesFor(table: Table | undefined, goods: readonly Good[]): { own: string[]; shares: string[]; has: (name: string) => boolean } {
  const there = table?.sell ? axesOf(table).map((one) => one.name) : [], uses = new Map<string, Set<string>>(), title = new Map<string, string>()
  for (const one of goods) for (const { name } of one.choices) { if (there.some((each) => alike(each, name))) continue; const key = [...uses.keys()].find((each) => alike(each, name)) ?? name; title.set(key, title.get(key) ?? name); uses.set(key, (uses.get(key) ?? new Set()).add(one.family)) }
  const need = [...uses].sort((a, z) => z[1].size - a[1].size).map(([name]) => name), free = AXES - there.length, own = need.length <= free ? need : need.slice(0, Math.max(0, free - 1)), shares = need.length <= free || !free ? [] : need.slice(own.length), known = [...there, ...own, ...shares]
  return { own, shares, has: (name) => known.some((each) => alike(each, name)) }
}
export const homes = (box: Pick<Box, 'all' | 'one' | 'me'>): { goods?: Table; people?: Table; orders?: Table } => ({ goods: shopTables(box)[0], people: peopleTables(box)[0], orders: box.one('table', OLD) })

export function planMove(box: Box, files: readonly ShopFile[]): MovePlan {
  const { goods: shelf, people: book } = homes(box), rows = box.all('row').filter((one) => !one.bin), things = shelf ? thingsOf(box).filter((one) => one.table.id === shelf.id) : []
  const codes = new Set(things.flatMap((one) => (one.code ? [fold(one.code)] : []))), bare = new Set(things.map((one) => fold(one.name))), codeless = new Set(things.filter((one) => !one.code).map((one) => fold(one.name))), goods = files.flatMap((file) => file.goods.map((one) => ({ one, file }))), axes = axesFor(shelf, goods.flatMap(({ one }) => (one.off ? [] : [one])))
  // The same thing in two files counts once, whichever came first.
  const seen = new Set<string>(), once = (key: string) => { if (!key) return false; const had = seen.has(key); seen.add(key); return had }
  const field = (type: Field['type']) => book?.fields.find((one) => one.type === type)?.id ?? '', mine = rows.filter((one) => one.table === book?.id), mails = new Set(mine.flatMap((one) => { const said = String(one.values[field('email')] ?? '').trim().toLowerCase(); return said ? [said] : [] })), holders = new Set(book ? mine.flatMap((one) => holder(textIn(book, one, book.fields[0]!.id), String(one.values[field('phone')] ?? '')) || []) : []), numbers = new Set(rows.filter((one) => one.table === OLD).map((one) => fold(String(one.values.number ?? ''))))
  const step = <T extends { off?: Off }>(one: T, file: ShopFile, name: string, there: boolean, key: string, off?: Step<T>['off']): Step<T> => { const why = one.off ?? off; return why ? { one, file, name, does: 'out', off: why } : { one, file, name, does: there || once(key) ? 'there' : 'make' } }
  const weigh = !!called(shelf, 'weight') || !shelf, tagged = (part: Part) => !!called(part === 'goods' ? shelf : book, 'tags')
  return {
    goods: goods.map(({ one, file }) => { const name = calledAs(one), code = fold(one.code); return step(one, file, name || one.code, code ? codes.has(code) || codeless.has(fold(name)) : bare.has(fold(name)), `g ${code || `${fold(name)} ${one.family}`}`, one.choices.some((each) => !axes.has(each.name)) ? 'columns' : undefined) }),
    people: files.flatMap((file) => file.people.map((one) => { const mail = one.email.toLowerCase(), by = holder(one.name, one.phone); return step(one, file, one.name || one.email, mail ? mails.has(mail) : holders.has(by), mail ? `p ${mail}` : phoneKey(one.phone) ? `p ${by}` : '') })),
    orders: files.flatMap((file) => file.orders.map((one) => step(one, file, one.number, numbers.has(fold(one.number)), `o ${fold(one.number)}`))),
    shares: axes.shares,
    lost: files.flatMap((file) => { const tags = tagged(file.part) ? 0 : [...new Map([...file.goods, ...file.people].filter((one) => one.tags).map((one) => ['family' in one ? one.family : one, one])).values()].length, heavy = weigh ? 0 : file.goods.filter((one) => one.grams).length; return [...file.lost, ...(tags ? [{ name: 'Tags', n: tags }] : []), ...(heavy ? [{ name: 'Weight', n: heavy }] : [])].map((one) => ({ file: file.name, ...one })) }),
  }
}
export const coming = (plan: MovePlan): number => [plan.goods, plan.people, plan.orders].reduce((n, some) => n + some.filter((one) => one.does === 'make').length, 0)

const text = (id: string, name: string, type: Field['type'] = 'text', more: Partial<Field> = {}): Field => ({ id, name, type, ...more })
const plainTable = (box: Box, id: string, name: string, one: string, icon: string, fields: Field[], more: Partial<Table>, all: string): Table => ({ id, name, one, icon, order: box.all('table').reduce((n, each) => Math.max(n, each.order), 0) + 1, fields, views: [{ id: 'all', name: all, kind: 'grid', tests: [], sort: [], hidden: [] }], by: box.me, at: Date.now(), ...more })
const shelfOf = (box: Box, t: MoveWords): Table => plainTable(box, newId(), t.goods, t.good, 'Package', [text('name', t.name), text('picture', t.picture, 'picture'), text('price', t.price, 'money'), text('was', t.was, 'money'), text('group', t.group, 'choice', { options: [] }), text('here', t.stock, 'number'), text('code', t.code), text('brand', t.brand), text('cost', t.cost, 'money'), text('weight', t.weight), text('about', t.about, 'long'), text('online', t.online, 'check')], { stock: { field: 'here', cost: 'cost', moves: [] }, sell: { price: 'price', was: 'was', group: 'group', picture: 'picture', code: 'code', brand: 'brand', words: 'about', facts: ['weight'], online: 'online' } }, t.all)
const bookOf = (box: Box, t: MoveWords): Table => plainTable(box, newId(), t.people, t.client, 'Users', [text('name', t.name), text('email', t.email, 'email'), text('phone', t.phone, 'phone'), text('town', t.town), text('address', t.address), text('note', t.note, 'long')], {}, t.all)
const pastOf = (box: Box, people: string | undefined, currency: string, t: MoveWords): Table => plainTable(box, OLD, t.orders, t.order, 'History', [text('number', t.number), text('day', t.day, 'date'), text('who', t.who), ...(people ? [text('client', t.client, 'link', { to: people })] : []), text('total', t.total, 'money', { currency }), text('paid', t.paid, 'choice', { options: [{ id: 'paid', label: t.isPaid, tone: 'ok' }, { id: 'part', label: t.isPart, tone: 'warn' }, { id: 'open', label: t.isOpen, tone: 'crit' }, { id: 'back', label: t.isBack, tone: 'neutral' }] }), text('state', t.state, 'choice', { options: [{ id: 'sent', label: t.sent, tone: 'ok' }, { id: 'waits', label: t.waits, tone: 'warn' }, { id: 'off', label: t.off, tone: 'neutral' }] }), text('what', t.what, 'long'), text('note', t.note, 'long')], { views: [{ id: 'all', name: t.all, kind: 'grid', tests: [], sort: [{ field: 'day', down: true }], hidden: ['note'] }] }, t.all)

/** What the cells of one table are to say, with the choices they add on the way. */
function writer(box: Box, table: Table) {
  const added = new Map<string, Choice[]>(), currency = box.one('house', 'house')!.currency
  const choice = (field: Field, said: string): string => { const had = [...(field.options ?? []), ...(added.get(field.id) ?? [])], found = had.find((one) => fold(one.label) === fold(said)); if (found) return found.id; const fresh: Choice = { id: newId(), label: said, tone: TONES[had.length % TONES.length]! }; added.set(field.id, [...(added.get(field.id) ?? []), fresh]); return fresh.id }
  return {
    put(values: Record<string, unknown>, id: string | undefined, said: unknown) {
      const field = id ? table.fields.find((one) => one.id === id) : undefined; if (!field || said === undefined || said === '') return
      values[field.id] = field.type === 'choice' ? choice(field, String(said)) : field.type === 'choices' ? String(said).split(',').map((one) => one.trim()).filter(Boolean).map((one) => choice(field, one)) : field.type === 'money' && typeof said === 'number' ? Math.round(said * 10 ** minorDigits(field.currency ?? currency)) / 10 ** minorDigits(field.currency ?? currency) : said
    },
    done() { if (added.size) box.patch('table', table.id, { fields: box.one('table', table.id)!.fields.map((one) => (added.has(one.id) ? { ...one, options: [...(one.options ?? []), ...added.get(one.id)!] } : one)) }) },
  }
}
export interface MoveHow { /** What was on sale there stands in our shop at once. */ online: boolean; words: MoveWords; name: string }
/** Makes all of it, in one step. */
export function runMove(box: Box, files: readonly ShopFile[], { online, words: t, name }: MoveHow): Haul | undefined {
  const plan = planMove(box, files); if (!coming(plan)) return undefined
  return box.together(() => {
    const at = Date.now(), step = newId(), kept: Haul[] = [], home = homes(box), make = <T,>(some: Step<T>[]) => some.flatMap((one) => (one.does === 'make' ? [one.one] : []))
    const keep = (table: Table, rows: Row[], fresh: boolean) => { const one = keepHaul(box, { file: name, table: table.id, at, with: step, until: at + DAY, ...(fresh ? { fresh: true as const } : {}), lines: rows.map((row) => ({ row: row.id, made: true as const, was: {}, now: Object.fromEntries(Object.entries(row.values).map(([id, value]) => [id, value ?? null])) })) }); if (one) kept.push(one) }
    const goods = make(plan.goods), people = make(plan.people), orders = make(plan.orders)
    if (goods.length) {
      let table = home.goods ?? (box.put('table', shelfOf(box, t)) as Table); const axes = axesFor(table, goods), names = [...axes.own, ...(axes.shares.length ? [t.choice] : [])]
      if (goods.some((one) => one.choices.length) && (names.length || !axesOf(table).length)) { giveAxes(box, table, names, t.family); table = box.one('table', table.id)! }
      const sell = table.sell!, columns = axesOf(table), last = columns.at(-1), write = writer(box, table), stock = stockOf(table), heavy = called(table, 'weight'), tags = called(table, 'tags')
      // One that comes later joins those of its product that are here already: they go by what the product is called, and none of them has the same choices.
      const taken = new Map<string, string>(), before = new Map<string, Set<string>>(), here = new Set<string>(); for (const one of thingsOf(box)) if (one.table.id === table.id && one.family) before.set(fold(one.family), (before.get(fold(one.family)) ?? new Set()).add(fold(one.name)))
      const wordOf = (one: Good): string => {
        const own = taken.get(one.family); if (own) return own; const kinds = goods.filter((each) => each.family === one.family).map((each) => fold(calledAs(each))), full = (word: string) => here.has(fold(word)) || kinds.some((name) => before.get(fold(word))?.has(name))
        let word = one.title; for (let n = 2; full(word); n += 1) word = `${one.title} ${n}`; here.add(fold(word)); taken.set(one.family, word); return word
      }
      const rows = makeRows(box, table, goods.map((one) => {
        const values: Record<string, unknown> = { [table.fields[0]!.id]: calledAs(one) }, put = (id: string | undefined, said: unknown) => write.put(values, id, said)
        put(sell.price, one.price); put(sell.was, one.was); put(table.stock?.cost, one.cost); put(sell.code, one.code); put(sell.brand, one.brand); put(sell.group, one.group); put(sell.words, one.words); put(tags?.id, one.tags); if (stock) put(stock.field, one.stock); if (one.grams) put(heavy?.id, `${Number((one.grams / 1000).toFixed(3))} kg`); if (sell.picture && one.pictures.length) values[sell.picture] = one.pictures
        if (one.choices.length && sell.family) { put(sell.family, wordOf(one)); const more: string[] = []; for (const { name: called, value } of one.choices) { const field = columns.find((each) => alike(each.name, called)); if (field) put(field.id, value); else more.push(value) } if (more.length) put(last?.id, more.join(', ')) }
        if (online && one.live && one.price !== undefined && one.pictures.length) put(sell.online, true)
        return values
      })); write.done(); keep(table, rows, !home.goods)
    }
    let book = home.people
    if (people.length) {
      let table = book ?? (box.put('table', bookOf(box, t)) as Table); const more = ([['mail', MAIL, people.some((one) => one.mail !== undefined), t.mail], ['sms', SMS, people.some((one) => one.sms), t.sms]] as const).flatMap(([, says, asked, label]) => (asked && !mailField(table, says) ? [text(newId(), label, 'check')] : [])); if (more.length) { box.patch('table', table.id, { fields: [...table.fields, ...more] }); table = box.one('table', table.id)! }
      const by = (type: Field['type']) => table.fields.find((one) => one.type === type)?.id, write = writer(box, table), mail = mailField(table, MAIL)?.id, sms = mailField(table, SMS)?.id
      const rows = makeRows(box, table, people.map((one) => { const values: Record<string, unknown> = { [table.fields[0]!.id]: one.name }, put = (id: string | undefined, said: unknown) => write.put(values, id, said); put(by('email'), one.email); put(by('phone'), one.phone); put(called(table, 'address')?.id, one.address); put(called(table, 'town')?.id, one.town); put(called(table, 'note')?.id ?? by('long'), one.note); put(called(table, 'tags')?.id, one.tags); if (one.mail) put(mail, true); if (one.sms) put(sms, true); return values })); write.done(); keep(table, rows, !book); book = table
    }
    if (orders.length) {
      const table = home.orders ?? (box.put('table', pastOf(box, book?.id, orders[0]!.currency || box.one('house', 'house')!.currency, t)) as Table), mails = new Map<string, string>(), phones = new Map<string, string[]>(), names = new Map<string, string[]>()
      const mailAt = book?.fields.find((one) => one.type === 'email')?.id ?? '', phoneAt = book?.fields.find((one) => one.type === 'phone')?.id ?? ''; if (book) for (const row of box.all('row')) { if (row.table !== book.id || row.bin) continue; const mail = String(row.values[mailAt] ?? '').trim().toLowerCase(), phone = phoneKey(String(row.values[phoneAt] ?? '')), word = fold(textIn(book, row, book.fields[0]!.id)); if (mail) mails.set(mail, row.id); if (phone) phones.set(phone, [...(phones.get(phone) ?? []), row.id]); names.set(word, [...(names.get(word) ?? []), row.id]) }
      const link = table.fields.find((one) => one.id === 'client' && one.to === book?.id), rows = makeRows(box, table, orders.map((one) => {
        // A name alone says who it was only when one of them is called that.
        // A number says it only together with the name; with no name there, when one of them has it.
        const called = names.get(fold(one.name)) ?? [], only = (all: string[]) => (all.length === 1 ? all[0] : undefined), line = phones.get(phoneKey(one.phone)) ?? []
        const who = mails.get(one.email.toLowerCase()) ?? only(one.name ? line.filter((id) => called.includes(id)) : line) ?? (!one.email && noNumber(one.phone) ? only(called) : undefined)
        return { number: one.number, day: one.day, who: link && who ? undefined : one.name, ...(link && who ? { client: [who] } : {}), total: one.total, paid: one.paid, state: one.went, what: one.what, note: [one.note, one.address].filter(Boolean).join('\n') }
      })); keep(table, rows, !home.orders)
    }
    return kept[0]
  })
}
/** A table that was made for it and has nothing in it any more goes as well. */
export function undoMove(box: Box, haul: Haul, /** Somebody saw what holds some of it, and asked for the rest. */ rest = false): number {
  if (!mayGoBack(haul) || (!rest && stepOf(box, haul).some((one) => backOf(box, one).some((line) => line.stays)))) return 0
  return box.together(() => { const all = stepOf(box, haul), n = takeBack(box, haul.id); for (const { fresh, table } of all) { if (!fresh || !box.one('table', table)) continue; const rows = box.all('row').filter((row) => row.table === table); if (rows.some((row) => !row.bin)) continue; for (const row of rows) box.drop('row', row.id); box.drop('table', table) } return n })
}
export const moves = (box: Pick<Box, 'all'>): Haul[] => steps(box.all('haul').filter((one) => one.until !== undefined))
export const moved = (box: Pick<Box, 'all'>, haul: Haul): number => linesIn(box, haul)
