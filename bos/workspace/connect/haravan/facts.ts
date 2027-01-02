// origin: a partner's reader of the facts on its own product pages, taken over as rules and written anew. What a Haravan shop says of each of its products: the number on
// the box, its tags, what the choice is called, and the table or list of facts in its text. It only reads, and it decides nothing: which cell of ours that is, and
// whether it is empty, is the night's to say (`goods/night-facts.ts`).
import { fold } from '../../src/base/fold.ts'
import type { OutsideFact } from '../../src/goods/door.ts'
import { Unsure } from '../../src/goods-stalls/stalls.ts'
import type { Ask, Thing } from './wire.ts'

const PAGE = 50, MOST_PAGES = 400
const words = (value: unknown, most: number) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, most) : '')
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, n, x, name) => (name ? NAMED[name.toLowerCase()] ?? all : ((code) => (code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' '))(n ? Number(n) : parseInt(x, 16)))).replace(/\s+/g, ' ').trim()
const cells = (html: string) => html.split(/<t[dh]\b[^>]*>/i).slice(1).map((one) => plain(one.split(/<\/t[dh]\s*>/i)[0]!))

/** `Material: oak` out of a text: the rows of its tables, and lines that say a name and a value. A table that compares several things says nothing of one of them. */
export function factsIn(html: string): [string, string][] {
  const out: [string, string][] = [], add = (label: string, value: string) => { if (label && value && label.length <= 60 && value.length <= 120 && label.split(' ').length <= 6 && !label.includes('?')) out.push([label.replace(/\s*[:：]\s*$/, ''), value]) }
  const tables = html.split(/<table\b[^>]*>/i)
  for (const table of tables.slice(1)) for (const row of table.split(/<\/table\s*>/i)[0]!.split(/<tr\b[^>]*>/i).slice(1)) {
    const [label = '', ...rest] = cells(row), said = [...new Set(rest.filter(Boolean))]
    if (said.length === 1) add(label, said[0]!)
  }
  const outside = [tables[0]!, ...tables.slice(1).map((one) => one.split(/<\/table\s*>/i).slice(1).join(' '))].join('<p>')
  for (const line of outside.split(/<\/?(?:p|li|div|ul|ol|h[1-6]|br|section|article|blockquote)\b[^>]*>/i)) {
    const text = plain(line), at = text.search(/[:：]/); if (at > 1) add(text.slice(0, at).trim(), text.slice(at + 1).trim())
  }
  return out
}
/** Every variant by its code. What the text says of a product with a choice is said of all of them, so what they differ in is left to the choice itself. */
export function factsOf(products: readonly unknown[]): OutsideFact[] {
  return products.flatMap((raw) => {
    const product = (raw && typeof raw === 'object' ? raw : {}) as Thing, all: Thing[] = Array.isArray(product.variants) ? product.variants.filter((one: unknown) => !!one && typeof one === 'object') : []
    const said = factsIn(words(product.body_html, 400_000)), tags = Array.isArray(product.tags) ? product.tags.map((one: unknown) => words(one, 60)).filter(Boolean).join(', ') : words(product.tags, 400)
    const names = (Array.isArray(product.options) ? product.options : []).map((one: unknown) => words(typeof one === 'object' ? (one as Thing | null)?.name : one, 60))
    return all.flatMap((one): OutsideFact[] => {
      const code = words(one.sku, 100); if (!code) return []
      const choice = [one.option1, one.option2, one.option3].flatMap((value, n): [string, string][] => { const name = names[n], what = words(value, 120); return name && what && !/^(?:title|tiêu đề)$/i.test(name) && !/^default title$/i.test(what) ? [[name, what]] : [] })
      const barcode = words(one.barcode, 60)
      return [{ code, says: [...(barcode ? [['barcode', barcode] as [string, string]] : []), ...(tags ? [['tags', tags] as [string, string]] : []), ...choice, ...(all.length > 1 ? said.filter(([label]) => !SPLITS.test(fold(label))) : said)] }]
    })
  })
}
/** What variants of one product usually differ in. */
const SPLITS = /^(?:mau|colou?r|kich|size|dimension|dung tich|trong|khoi|can|weight|model|ma|sku|chat lieu|vat lieu|material)/

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((done, fail) => { const timer = setTimeout(done, ms); signal.addEventListener('abort', () => { clearTimeout(timer); fail(signal.reason) }, { once: true }) })
/** All of it or nothing: with half of the shop read nobody knows whether a code stands there twice. */
export async function readFacts(ask: Ask, signal: AbortSignal): Promise<OutsideFact[]> {
  const out: OutsideFact[] = []
  for (let page = 1, tries = 0; page <= MOST_PAGES;) {
    signal.throwIfAborted()
    let got: Thing
    try { got = await ask(`/products.json?${new URLSearchParams({ limit: String(PAGE), page: String(page) })}`, { method: 'GET', signal }) } catch (error) {
      if (!(error instanceof Unsure) || error.wait === undefined || (tries += 1) > 5) throw error
      await wait(Math.min(error.wait, 20_000), signal); continue
    }
    const all: unknown[] = Array.isArray(got.products) ? got.products : []
    out.push(...factsOf(all)); tries = 0; page += 1
    if (all.length < PAGE) return out
  }
  throw new Error('Haravan has more products than can be read in one night.')
}
