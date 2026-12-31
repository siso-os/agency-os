// origin: siso build, from what the two shop systems write in public about their own files. What stands in a products, a customers or an orders file as
// Shopify or WooCommerce hands it out, said in one way whoever wrote it. The headings of old files and new ones are both known. Nothing is looked up and nothing made.
import { fold } from '../base/fold.ts'
import { WHY } from './study.ts'

export type Maker = 'shopify' | 'woocommerce'
export type Part = 'goods' | 'people' | 'orders'
/** Why something cannot come over. */
export type Off = /** no name */ 'nameless' | /** its price is no number */ 'price' | /** two with one code, one address or one number */ 'twice' | /** two of one product with the same choices */ 'same' | /** more than three choices */ 'choices' | /** a gift card */ 'gift' | /** several sold as one */ 'bundle' | /** sold on another site */ 'away' | /** its product is not in the file */ 'orphan' | /** in other money than the rest */ 'money' | /** its day or its sum cannot be read */ 'unread'
export interface Said { /** The lines of the file it comes from, counted from nought. */ at: number[]; off?: Off; /** What was wrong, as it stood there. */ said?: string }
/** One thing with a price. What comes in several kinds is several of these, with one `family`. */
export interface Good extends Said { family: string; title: string; choices: { name: string; value: string }[]; words: string; brand: string; group: string; tags: string; pictures: string[]; price?: number; was?: number; cost?: number; stock?: number; code: string; grams?: number; live: boolean }
export interface Client extends Said { name: string; email: string; phone: string; address: string; town: string; note: string; tags: string; /** Said yes to mail. Nothing: the file does not say. */ mail?: boolean; sms?: boolean }
export type Paid = 'paid' | 'part' | 'open' | 'back'
export type Went = 'sent' | 'waits' | 'off'
export interface Bought extends Said { number: string; day: string; total?: number; currency: string; paid: Paid; went: Went; name: string; email: string; phone: string; address: string; what: string; note: string }
export interface ShopFile { name: string; maker: Maker; part: Part; heads: string[]; lines: string[][]; goods: Good[]; people: Client[]; orders: Bought[]
  /** Columns with something in them that have no place with us, and how many lines say something there. */ lost: { name: string; n: number }[]; /** The file has a column for who agreed to mail. */ asked: boolean }

const tight = (word: string) => fold(word).replace(/[^\p{L}\p{N}]+/gu, '')
/** A figure as both write it: digits, one mark before the decimals, never one for the thousands. `null`: something else stands there. */
export const figure = (said: string): number | undefined | null => { const word = said.trim().replace(/^'/, ''); return !word ? undefined : /^-?(\d+([.,]\d*)?|[.,]\d+)$/.test(word) ? Number(word.replace(',', '.')) : null }
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', eacute: 'é', deg: '°', times: '×' }
/** The words of a page without its tags. */
export function plain(html: string): string {
  return html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<li\b[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/(p|div|h\d|ul|ol|tr)\s*>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').replace(/&(#x?[\da-f]+|\w+);/gi, (all, one: string) => { const code = one[0] === '#' ? (/^#x/i.test(one) ? parseInt(one.slice(2), 16) : Number(one.slice(1))) : 0; return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : NAMED[one.toLowerCase()] ?? all }).replace(/\\n/g, '\n').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
const yes = (said: string) => ['yes', 'true', '1', 'y'].includes(said.trim().toLowerCase())
const web = (said: string) => said.split(/,\s*(?=https?:)|\s+/).map((one) => one.trim().replace(/,$/, '')).filter((one) => /^https?:\/\/\S+$/i.test(one))
const phoneOf = (said: string) => said.trim().replace(/^'/, '')
const joined = (words: string[], by = ', ') => [...new Set(words.map((one) => one.trim()).filter(Boolean))].join(by)
/** "ean:4006381333931;upc:…": the first of them, without the word for its kind. */
const barcode = (said: string) => said.split(/(?<!\\);/)[0]!.replace(/^[a-z][\w-]*:/i, '').replace(/\\([\\;:])/g, '$1').trim()

/** Every heading that may say it, the newest first. */
const HEADS = {
  handle: ['URL handle', 'Handle'], title: ['Title'], words: ['Description', 'Body (HTML)', 'Body HTML'], brand: ['Vendor'], type: ['Type'], sort: ['Product category'], tags: ['Tags'], shown: ['Published on online store', 'Published'], status: ['Status'],
  code: ['SKU', 'Variant SKU'], bars: ['Barcodes', 'Variant Barcodes', 'Barcode', 'Variant Barcode'], price: ['Price', 'Variant Price'], was: ['Compare-at price', 'Variant Compare At Price'], cost: ['Cost per item'], tracked: ['Inventory tracker', 'Variant Inventory Tracker'], stock: ['Inventory quantity', 'Variant Inventory Qty'], grams: ['Weight value (grams)', 'Variant Grams'], picture: ['Product image URL', 'Image Src'], own: ['Variant image URL', 'Variant Image'], gift: ['Gift Card'],
} as const
type Read = (line: string[], ...heads: readonly string[]) => string
function reads(heads: string[]): { read: Read; used: Set<number> } {
  const at = new Map<string, number>(); heads.forEach((one, n) => { const key = tight(one); if (!at.has(key)) at.set(key, n) }); const used = new Set<number>()
  return { used, read: (line, ...some) => { for (const one of some) { const n = at.get(tight(one)); if (n !== undefined) { used.add(n); const said = (line[n] ?? '').trim(); if (said) return said } } return '' } }
}
/** Whose file it is and what is in it, told by headings no other sheet has together. */
export function kindOf(heads: readonly string[]): { maker: Maker; part: Part } | undefined {
  const has = new Set(heads.map(tight)), all = (...some: string[]) => some.every((one) => has.has(tight(one))), any = (...some: string[]) => some.some((one) => has.has(tight(one)))
  if (all('Financial Status', 'Lineitem name', 'Name')) return { maker: 'shopify', part: 'orders' }
  if (any(...HEADS.handle) && all('Title') && any(...HEADS.price, 'Option1 Name')) return { maker: 'shopify', part: 'goods' }
  if (all('First Name', 'Last Name', 'Email') && any('Accepts Email Marketing', 'Accepts Marketing', 'Total Spent', 'Default Address Address1')) return { maker: 'shopify', part: 'people' }
  if (all('Type', 'SKU', 'Name', 'Regular price')) return { maker: 'woocommerce', part: 'goods' }
  if (all('Name', 'Username', 'Email') && any('Sign Up', 'Total Spend', 'AOV')) return { maker: 'woocommerce', part: 'people' }
  return all('Order #', 'Status') && any('Net Sales', 'N. Revenue (formatted)') ? { maker: 'woocommerce', part: 'orders' } : undefined
}

function shopifyGoods(lines: string[][], read: Read): Good[] {
  const by = new Map<string, number[]>(); let last = ''
  lines.forEach((line, n) => { const handle = read(line, ...HEADS.handle) || last; last = handle; by.set(handle, [...(by.get(handle) ?? []), n]) })
  return [...by].flatMap(([handle, at]): Good[] => {
    const first = lines[at.find((n) => read(lines[n]!, 'Title')) ?? at[0]!]!, title = read(first, 'Title'), names = [1, 2, 3].map((k) => read(first, `Option${k} Name`)), pictures = [...new Set(at.flatMap((n) => web(read(lines[n]!, ...HEADS.picture))))]
    const kinds = at.filter((n) => { const line = lines[n]!; return line === first || !!(read(line, 'Option1 Value') || read(line, ...HEADS.price) || read(line, ...HEADS.code)) }), status = read(first, 'Status').toLowerCase(), shown = read(first, ...HEADS.shown), sort = read(first, 'Product category').split('>').at(-1)!.trim()
    return kinds.map((n): Good => {
      const line = lines[n]!, choices = names.flatMap((name, k) => { const value = read(line, `Option${k + 1} Value`); return value && fold(value) !== 'default title' ? [{ name: name || `Option ${k + 1}`, value }] : [] }), price = figure(read(line, ...HEADS.price)), was = figure(read(line, ...HEADS.was)), own = web(read(line, ...HEADS.own)), code = read(line, ...HEADS.code) || barcode(read(line, ...HEADS.bars)), tracked = read(line, ...HEADS.tracked), stock = figure(read(line, ...HEADS.stock)), grams = figure(read(line, ...HEADS.grams)), cost = figure(read(line, ...HEADS.cost))
      return { at: n === kinds[0] ? at.filter((one) => one === n || !kinds.includes(one)) : [n], family: handle, title, choices, words: plain(read(first, ...HEADS.words)), brand: read(first, 'Vendor'), group: read(first, 'Type') || sort, tags: read(first, 'Tags'), pictures: [...new Set([...own, ...pictures])], ...(price === null || price === undefined ? {} : { price }), ...(was ? { was } : {}), ...(cost ? { cost } : {}), ...(typeof stock === 'number' && (tracked || stock) ? { stock } : {}), code, ...(grams ? { grams } : {}), live: (!shown || yes(shown)) && (!status || status === 'active'), ...(!title ? { off: 'nameless' as const } : yes(read(first, 'Gift Card')) ? { off: 'gift' as const } : price === null ? { off: 'price' as const, said: read(line, ...HEADS.price) } : {}) }
    })
  })
}
const WEIGHTS: [RegExp, number][] = [[/kg/i, 1000], [/lb/i, 453.59237], [/oz/i, 28.349523], [/\bg\b/i, 1]]
/** The name of a kind says its choices behind it there: "Tee - Red, Large". */
function wooGoods(heads: string[], lines: string[][], read: Read, today: string): Good[] {
  const heavy = heads.find((one) => /^weight\b/i.test(one.trim())) ?? 'Weight', gram = WEIGHTS.find(([says]) => says.test(heavy))?.[1] ?? 1000, slots = heads.flatMap((one) => /^attribute (\d+) name$/i.exec(one.trim())?.[1] ?? []), tell = (line: string[]) => slots.flatMap((k) => { const name = read(line, `Attribute ${k} name`), value = read(line, `Attribute ${k} value(s)`); read(line, `Attribute ${k} visible`, `Attribute ${k} global`, `Attribute ${k} default`); return name && value ? [{ name, value }] : [] })
  const kindsIn = (line: string[]) => read(line, 'Type').toLowerCase().split(',').map((one) => one.trim()), byId = new Map<string, number>(); lines.forEach((line, n) => { const id = read(line, 'ID'), code = read(line, 'SKU'); if (id) byId.set(`id:${id}`, n); if (code && !byId.has(code)) byId.set(code, n) })
  return lines.flatMap((line, n): Good[] => {
    const types = kindsIn(line); if (types.includes('variable')) return []
    const kind = types.includes('variation'), up = kind ? byId.get(read(line, 'Parent').replace(/^id:\s+/, 'id:')) : undefined, over = up === undefined ? undefined : lines[up]!, from = (...some: string[]) => read(line, ...some) || (over ? read(over, ...some) : ''), told = tell(line)
    const regular = figure(read(line, 'Regular price')), sale = figure(read(line, 'Sale price')), since = read(line, 'Date sale price starts').slice(0, 10), until = read(line, 'Date sale price ends').slice(0, 10), now = typeof sale === 'number' && (!since || since <= today) && (!until || until >= today), price = now ? sale : regular, stock = figure(from('Stock').toLowerCase() === 'parent' && over ? read(over, 'Stock') : read(line, 'Stock')), grams = figure(from(heavy)), group = from('Categories').split(',')[0]!.split('>').at(-1)!.trim(), name = over ? read(over, 'Name') : read(line, 'Name'), choices = kind ? told : []
    // What it only says of itself is no choice: it goes with its words.
    const facts = kind ? '' : told.map((one) => `${one.name}: ${one.value}`).join('\n'), words = joined([plain(from('Short description')), plain(from('Description')), facts], '\n\n'), published = read(line, 'Published'), above = over ? read(over, 'Published') : '1', wrong = regular === null || sale === null
    const off: Off | undefined = types.includes('grouped') ? 'bundle' : types.includes('external') ? 'away' : kind && !over ? 'orphan' : !name ? 'nameless' : choices.length > 3 ? 'choices' : wrong ? 'price' : undefined
    return [{ at: up === undefined ? [n] : [up, n], family: over ? `${read(over, 'ID')} ${read(over, 'SKU')} ${name}` : `${n}`, title: name, choices, words, brand: from('Brands', 'Brand'), group, tags: from('Tags'), pictures: [...new Set([...web(read(line, 'Images')), ...(over ? web(read(over, 'Images')) : [])])], ...(typeof price === 'number' ? { price } : {}), ...(now && typeof regular === 'number' && regular > sale ? { was: regular } : {}), ...(typeof stock === 'number' ? { stock } : {}), code: read(line, 'SKU') || read(line, 'GTIN, UPC, EAN, or ISBN'), ...(grams ? { grams: grams * gram } : {}), live: (published === '' || published === '1') && above === '1', ...(off ? { off, ...(off === 'price' ? { said: joined([read(line, 'Regular price'), read(line, 'Sale price')]) } : {}) } : {}) }]
  })
}
const nameless = (one: Client): Client => (one.name ? one : one.email || one.phone ? { ...one, name: one.email || one.phone } : { ...one, off: 'nameless' })
const shopifyPeople = (lines: string[][], read: Read, asked: boolean, texted: boolean): Client[] => lines.map((line, n) => {
  const home = (word: string) => read(line, `Default Address ${word}`, word), firm = home('Company')
  return nameless({ at: [n], name: joined([read(line, 'First Name'), read(line, 'Last Name')], ' ') || firm, email: read(line, 'Email'), phone: phoneOf(read(line, 'Phone', 'Default Address Phone')), address: joined([read(line, 'First Name') || read(line, 'Last Name') ? firm : '', home('Address1'), home('Address2'), joined([phoneOf(home('Zip')), home('City')], ' '), home('Province Code'), home('Country Code')]), town: home('City'), note: read(line, 'Note'), tags: read(line, 'Tags'), ...(asked ? { mail: yes(read(line, 'Accepts Email Marketing', 'Accepts Marketing')) } : {}), ...(texted ? { sms: yes(read(line, 'Accepts SMS Marketing')) } : {}) })
})
const wooPeople = (lines: string[][], read: Read): Client[] => lines.map((line, n) => nameless({ at: [n], name: read(line, 'Name') || read(line, 'Username'), email: read(line, 'Email'), phone: phoneOf(read(line, 'Billing Phone', 'Shipping Phone')), address: joined([joined([phoneOf(read(line, 'Postal Code')), read(line, 'City')], ' '), read(line, 'Region'), read(line, 'Country / Region')]), town: read(line, 'City'), note: '', tags: '' }))

const dayOf = (said: string) => /^\d{4}-\d{2}-\d{2}/.exec(said.trim())?.[0] ?? ''
const checked = (one: Bought): Bought => (!one.number ? { ...one, off: 'nameless' } : !one.day || one.total === undefined ? { ...one, off: 'unread' } : one)
function shopifyOrders(lines: string[][], read: Read): Bought[] {
  const by = new Map<string, number[]>(); let last = ''; lines.forEach((line, n) => { const name = read(line, 'Name') || last; last = name; by.set(name, [...(by.get(name) ?? []), n]) })
  return [...by].map(([number, at]) => {
    const line = lines[at[0]!]!, state = read(line, 'Financial Status').toLowerCase(), sent = read(line, 'Fulfillment Status').toLowerCase(), total = figure(read(line, 'Total')), ship = (word: string) => read(line, `Shipping ${word}`, `Billing ${word}`), what = at.flatMap((n) => { const name = read(lines[n]!, 'Lineitem name'), many = read(lines[n]!, 'Lineitem quantity') || '1'; return name ? [`${many} × ${name}`] : [] })
    return checked({ at, number, day: dayOf(read(line, 'Created at')) || dayOf(read(line, 'Paid at')), ...(typeof total === 'number' ? { total } : {}), currency: read(line, 'Currency').toUpperCase(), paid: /refunded|voided/.test(state) ? (state.startsWith('partially') ? 'part' : 'back') : state === 'paid' ? 'paid' : state.startsWith('partially') ? 'part' : 'open', went: read(line, 'Cancelled at') ? 'off' : sent === 'fulfilled' ? 'sent' : 'waits', name: read(line, 'Shipping Name', 'Billing Name'), email: read(line, 'Email'), phone: phoneOf(read(line, 'Phone', 'Shipping Phone', 'Billing Phone')), address: joined([ship('Company'), ship('Address1') || ship('Street'), ship('Address2'), joined([phoneOf(ship('Zip')), ship('City')], ' '), ship('Country')]), what: what.join('\n'), note: read(line, 'Notes') })
  })
}
const wooOrders = (lines: string[][], read: Read): Bought[] => lines.map((line, n) => {
  const state = tight(read(line, 'Status')).replace(/^wc/, ''), total = figure(read(line, 'Net Sales'))
  return checked({ at: [n], number: read(line, 'Order #'), day: dayOf(read(line, 'Date')), ...(typeof total === 'number' ? { total } : {}), currency: '', paid: state === 'refunded' ? 'back' : ['processing', 'completed'].includes(state) ? 'paid' : 'open', went: ['cancelled', 'failed', 'refunded', 'trash'].includes(state) ? 'off' : state === 'completed' ? 'sent' : 'waits', name: read(line, 'Customer'), email: '', phone: '', address: '', what: read(line, 'Product(s)').split(/,\s+(?=\d+\s*[×x])/).join('\n'), note: '' })
})
/** Those that say they are one thing. Neither can be told from the other, so all of them stay out. */
function doubles<T extends Said>(all: T[], key: (one: T) => string, off: Off): T[] {
  const many = new Map<string, number>(); for (const one of all) { const word = one.off ? '' : fold(key(one)); if (word) many.set(word, (many.get(word) ?? 0) + 1) }
  return all.map((one) => (!one.off && (many.get(fold(key(one))) ?? 0) > 1 ? { ...one, off, said: key(one) } : one))
}
const EMPTY = /^(0([.,]0+)?|false|no|taxable|visible|manual|deny|shopify|kg|g|lb|oz)?$/i
/** A file of theirs, or nothing when it is just a sheet. `today`: whether a sale of theirs still runs. */
export function readShop(name: string, cells: readonly string[][], today: string): ShopFile | undefined {
  const heads = (cells[0] ?? []).map((one) => one.replace(/^\ufeff/, '').trim()), kind = kindOf(heads); if (!kind) return undefined
  const lines = cells.slice(1).filter((line) => line.some((one) => one.trim())).map((line) => heads.map((_, n) => line[n] ?? '')), { read, used } = reads(heads), has = (...some: string[]) => some.some((one) => heads.some((head) => tight(head) === tight(one))), { maker, part } = kind, shopify = maker === 'shopify', asked = shopify && part === 'people' && has('Accepts Email Marketing', 'Accepts Marketing')
  const goods = part !== 'goods' ? [] : doubles(doubles(shopify ? shopifyGoods(lines, read) : wooGoods(heads, lines, read, today), (one) => one.code, 'twice'), (one) => (one.choices.length ? [one.family, ...one.choices.map((each) => each.value)].join(' · ') : ''), 'same')
  const people = part !== 'people' ? [] : doubles(shopify ? shopifyPeople(lines, read, asked, has('Accepts SMS Marketing')) : wooPeople(lines, read), (one) => one.email, 'twice')
  let orders = part !== 'orders' ? [] : doubles(shopify ? shopifyOrders(lines, read) : wooOrders(lines, read), (one) => one.number, 'twice')
  const money = new Map<string, number>(); for (const one of orders) money.set(one.currency, (money.get(one.currency) ?? 0) + 1); const most = [...money].sort((a, z) => z[1] - a[1])[0]?.[0]; orders = orders.map((one) => (!one.off && one.currency !== most ? { ...one, off: 'money', said: one.currency } : one))
  for (const some of Object.values(HEADS)) for (const line of lines.slice(0, 1)) read(line, ...some)
  const lost = heads.flatMap((head, n) => { const many = used.has(n) || WHY.some((one) => tight(one) === tight(head)) ? 0 : lines.filter((line) => !EMPTY.test(line[n]!.trim())).length; return many && head ? [{ name: head, n: many }] : [] })
  return { name, maker, part, heads, lines, goods, people, orders, lost, asked }
}
/** The lines of what stayed out as a file of their own: what stood only on the first line of a product stands on each, so the file is read as before. */
export function outLines(file: ShopFile, /** Those that stayed. Left out: what the file alone says. */ some?: ReadonlySet<Said>): { line: string[]; one: Said }[] {
  const all: Said[] = [...file.goods, ...file.people, ...file.orders], seen = new Set<number>(), title = file.heads.findIndex((one) => tight(one) === 'title')
  const heads = file.maker === 'shopify' && file.part === 'goods' ? new Map(file.goods.map((one) => [one.family, file.lines[file.goods.find((each) => each.family === one.family)!.at[0]!]!])) : undefined, whole = file.heads.flatMap((one, n) => (n === title || /^option\d name$/i.test(one) || ['vendor', 'type', 'tags', 'status', 'giftcard', 'description', 'bodyhtml', 'published', 'publishedononlinestore'].includes(tight(one)) ? [n] : []))
  return all.flatMap((one) => ((some ? some.has(one) : one.off) ? one.at.flatMap((n) => { if (seen.has(n)) return []; seen.add(n); const line = file.lines[n]!, top = heads?.get((one as Good).family); return [{ one, line: top && n === one.at[0] ? line.map((cell, k) => cell || (whole.includes(k) ? top[k]! : '')) : line }] }) : []))
}
