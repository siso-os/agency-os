// origin: a partner's reader of supplier lists, taken over as code. A supplier's file as they wrote it, read into lines: which row holds the headings, which
// column is what, and each cell. Three answers, in this order: what somebody said the last time, the words of the headings, and what the cells
// themselves hold. When unsure, nothing: a guess that has to be undone is worse than a column left alone, and a cell that cannot be read is told, never
// guessed. Only words come in and only words go out.
import { minorDigits } from '@siso-blocks/bos'
import { fold, stripDiacritics } from '../base/fold.ts'
import type { SupplyLine, SupplyMap, SupplyPart } from '../base/model.ts'
import type { StarMalformedRow } from './kinds.ts'
import { currencyOf, pointOf, readNumber } from '../base/number.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { orderOf, readDay } from '../fields/values.ts'
import { infer, type Hints } from './content.ts'
import { bareHeading, priceOf, scalesFor, type Scales, type Scale, type Warning } from './units.ts'
import { gtin } from './match/codes.ts'
import { colourReadable } from './match/side.ts'

/** One list stays one thing in the store, and is sent whole: this many lines, and this many letters. */
export const MOST_LINES = 5_000, MOST_LETTERS = 800_000
const ROWS_LOOKED_AT = 30, SAMPLE = 300

/** In this order a column is given away where two could have it: the price in the shop before the price to us ("giá bán lẻ" holds "giá bán"), the word for
 *  whether they have it before the count. */
export const PARTS: readonly SupplyPart[] = ['bars', 'brand', 'group', 'code', 'colour', 'size', 'unit', 'pack', 'name', 'state', 'left', 'sell', 'price', 'due', 'model', 'note', 'picture', 'video', 'origin', 'warranty', 'link']
/** What suppliers write over a column, the most telling first, accents and capitals left out. */
const SAID: Record<SupplyPart, string> = {
  code: 'ma ncc|ma hang|ma san pham|ma sp|msp|sku|item code|item no|item number|art no|article no|article number|article|product code|product no|product id|code|ma|artikelnummer|artikel nr|art nr|artikelnr|bestellnummer|reference|ref|codigo|referencia|codice|codice articolo|artikelcode|货号|编号|商品编号|編號|商品コード|品番|상품코드',
  bars: 'ean|ean13|ean code|barcode|bar code|ma vach|gtin|upc|strichcode|code barre|code barres|codigo de barras|codice a barre|streepjescode|条码|条形码|條碼|バーコード|바코드',
  name: 'ten hang|ten san pham|ten sp|ten hang hoa|ten mat hang|mat hang|product name|item name|description|product description|mo ta|san pham|ten|name|product|item|bezeichnung|artikelbezeichnung|artikel|produkt|designation|libelle|produit|nombre|descripcion|producto|nome|descrizione|descricao|prodotto|omschrijving|naam|品名|名称|商品名称|名稱|商品名|상품명',
  state: 'tinh trang hh|tinh trang hang|tinh trang kho|tinh trang|trang thai hang|trang thai|availability|status|verfugbarkeit|disponibilite|disponibilidad|disponibilita|beschikbaarheid|库存状态|在庫状況',
  left: 'so luong ton|ton kho|so luong|kha dung|available|quantity available|in stock|on hand|quantity|stock|qty|ton|sl|con|bestand|lagerbestand|menge|quantite|existencias|cantidad|giacenza|quantita|estoque|quantidade|voorraad|aantal|库存|数量|庫存|數量|在庫|在庫数|재고|수량',
  sell: 'gia ban le|gia le|gia ban le tham khao|gia niem yet|niem yet|retail price|recommended price|rrp|srp|msrp|list price|retail|uvp|prix public|prix conseille|pvp|prezzo al pubblico|adviesprijs|零售价|零售價|定価|소비자가',
  price: 'gia ctv|gia ncc|gia dai ly|gia si|gia nhap|gia von|don gia|gia ban|dealer price|trade price|wholesale price|wholesale|unit price|net price|your price|cost price|cost|price|gia|einkaufspreis|netto preis|preis|ek|prix d achat|prix unitaire|prix|precio|prezzo|preco|inkoopprijs|prijs|单价|批发价|价格|單價|價格|単価|価格|단가|가격',
  brand: 'hang san xuat|ten hang san xuat|thuong hieu|nhan hieu|nha san xuat|manufacturer|brand name|brand|vendor|maker|hang|marke|hersteller|marque|marca|merk|品牌|ブランド|メーカー|브랜드',
  group: 'danh muc san pham|danh muc hang|nhom hang hoa|nhom san pham|nhom hang|chung loai|loai hang|loai san pham|dong san pham|product group|product type|category|danh muc|nhom|loai|type|group|warengruppe|kategorie|categorie|categoria|categoria merceologica|类别|分类|カテゴリ|분류',
  colour: 'mau sac|mau|colour|color|farbe|couleur|colore|cor|kleur|颜色|顏色|カラー|色|색상',
  size: 'kich thuoc|kich co|quy cach|dung tich|size|dimensions|groesse|grosse|taille|dimension|tamano|talla|misura|taglia|tamanho|maat|尺寸|规格|サイズ|사이즈',
  unit: 'don vi tinh|dvt|don vi|unit|uom|unit of measure|einheit|unite|unidad|unita|eenheid|单位|單位|単位|단위',
  pack: 'so luong thung|dong goi|sl thung|pack size|pack|per box|per case|case size|units per case|verpackungseinheit|ve|colisage|unidades por caja|装箱数|入数',
  due: 'ngay ve|ngay hang ve|lich ve|du kien ve|arrival|arrives|eta|due|expected|back in stock|restock date|lieferdatum|date d arrivee|fecha de llegada|到货日期|入荷予定',
  model: 'ma nha san xuat|ma nsx|ma hang sx|model goc|model nsx|ma model|mpn|manufacturer part number|manufacturer code|part number|part no|model|modell|modele|modelo|modello|型号|型號|型番|모델',
  picture: 'link anh|link hinh|hinh anh|anh san pham|anh|picture url|image url|image link|image src|photo url|picture|pictures|image|images|photo|photos|bild|bilder|foto|fotos|image produit|imagen|immagine|afbeelding|图片|圖片|画像|사진',
  video: 'video|video link', origin: 'origin|made in|xuat xu|country of origin', warranty: 'warranty|guarantee|bao hanh', link: 'product url|product link|link san pham',
  note: 'ghi chu|note|notes|remark|remarks|comment|bemerkung|remarque|nota|observaciones|opmerking|备注|備註|備考|비고',
}
const PHRASES = Object.fromEntries(Object.entries(SAID).map(([part, all]) => [part, all.split('|')])) as Record<SupplyPart, string[]>
/** Too short or too common to be meant inside a longer heading: only a heading that is just this. */
const WHOLE = new Set('ma con sl ten gia ton code name price status hang brand vendor nhom loai category type group cost ref reference article product item produkt produit unit pack size mau cor ve ek retail stock available quantity menge due expected nota note comment model hang anh picture image images photo photos bild foto'.split(' '))

export const headingOf = (said: string): string => fold(said.normalize('NFKD')).replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** What the words of the headings say: a heading that is just the phrase before one that only holds it, every column once. */
export function byHeadings(head: readonly string[]): SupplyMap {
  const said = head.map(one => bareHeading(headingOf(one))), used = new Set<number>(), out: SupplyMap = {}
  for (const just of [true, false]) for (const part of PARTS) {
    if (out[part]) continue
    for (const phrase of PHRASES[part]) { const at = said.findIndex((one, n) => !used.has(n) && one !== '' && (just ? one === phrase : !WHOLE.has(phrase) && ` ${one} `.includes(` ${phrase} `))); if (at >= 0) { out[part] = head[at]!; used.add(at); break } }
  }
  return out
}
/** The row of the headings among the first: the one that places a code or a name, and the most besides. A title or a warning above it is common. */
export function headingRow(cells: readonly (readonly string[])[]): number | undefined {
  let best: { at: number; many: number } | undefined
  for (let at = 0; at < Math.min(ROWS_LOOKED_AT, cells.length); at++) { const map = byHeadings(cells[at]!), many = map.code || map.name || map.bars ? Object.keys(map).length : 0; if (many > 1 && many > (best?.many ?? 0)) best = { at, many } }
  return best?.at
}
/** Every heading it names is there. */
export const mapFits = (map: SupplyMap | undefined, head: readonly string[]): boolean => { const there = new Set(head.map(headingOf)), all = Object.values(map ?? {}); return all.length > 0 && all.every((one) => there.has(headingOf(one))) }
/** What the cells hold, for what no heading placed: nine in ten are bars, so it is the bars, also where it is called the code. */
export function byCells(head: readonly string[], body: readonly (readonly string[])[], had: SupplyMap): SupplyMap {
  return infer(head, body, had).map
}

function joined(top: string[], lower?: string[]): string[] | undefined {
  if (!lower || lower.filter(Boolean).length < 2 || top.filter(Boolean).length < 2) return
  const below = byHeadings(lower)
  if (Object.keys(below).length < 2 || !Object.keys(byHeadings(top)).length) return
  let better = false
  const result = Array.from({ length: Math.max(top.length, lower.length) }, (_, i) => {
    const a = top[i] ?? '', b = lower[i] ?? ''
    if (!a || !b || a === b) return b || a
    const both = a + ' ' + b, key = Object.keys(byHeadings([both]))[0]
    if (key && (key !== Object.keys(byHeadings([b]))[0] || /price|gia/.test(headingOf(b)))) { better = true; return both }
    return b
  })
  return better ? result : undefined
}

/** A written figure. Three figures behind its only mark are thousands, unless the column says otherwise: nobody asks a tenth of a cent. */
const figure = (text: string, point?: '.' | ','): number => (!point && /^\D*[1-9]\d{0,2}(?:[.,]\d{3})+\D*$/.test(text) ? Number(text.replace(/\D/g, '')) : readNumber(text, 'en', point))
const OUT = /^(het|het hang|tam het|ngung|ngung kinh doanh|ngung ban|khong co|khong con|out|out of stock|sold out|unavailable|not available|none|no|discontinued|ausverkauft|nicht verfugbar|epuise|rupture|agotado|esaurito|esgotado|uitverkocht|缺货|无货|售罄|在庫なし|欠品|품절)(?= |$)/
const HAS = /^(con|con hang|san|san kho|san hang|co san|co hang|hang moi ve|moi ve|da ve|hang ve|in stock|available|yes|auf lager|verfugbar|lieferbar|en stock|disponible|disponibile|disponivel|op voorraad|有货|现货|在庫あり|재고있음)(?= |$)/
const LATER = /^(dat hang|order|to order|pre ?order|on order|on request|dang ve|sap ve|cho hang|lien he|hang dat|auf bestellung|sur commande|bajo pedido|预订|取り寄せ)(?= |$)/
/** What a word or a number says about how many they have. `undefined`: it says nothing of the kind, so it is not a count and is told as odd. */
export function countOf(said: string, point?: '.' | ','): Pick<SupplyLine, 'left' | 'has' | 'said'> | undefined {
  const text = said.trim(), plain = headingOf(text); if (!text) return {}
  const more = /^(?:>|≥|over|more than|tren|hon|uber|plus de)\s*(\d[\d.,]*)$|^(\d[\d.,]*)\s*\+$/i.exec(stripDiacritics(text.normalize('NFKD')))
  if (more) return { left: Math.floor(figure(more[1] ?? more[2]!, point)), has: true, said: text }
  const bare = /^-?[\d.,\s]+(?:\s*(?:cai|chiec|pcs?|pieces?|units?|st|stk|ea|bo|hop|thung|kg|g|l|m|个|件))?$/i.test(stripDiacritics(text.normalize('NFKD'))) ? figure(text, point) : NaN
  // Fewer than none is a slip of theirs: there are none.
  if (Number.isFinite(bare)) return { left: Math.max(0, Math.round(bare * 1000) / 1000) }
  const left = /^(?:con|in stock|only|noch|con hang)\s+(?:hang\s+)?(\d{1,7})(?= |$)/.exec(plain); if (left) return { left: Number(left[1]), said: text }
  return OUT.test(plain) ? { left: 0, said: text } : LATER.test(plain) ? { said: text } : HAS.test(plain) ? { has: true, said: text } : undefined
}
/** An amount in whole cents of that money. `null`: there are words in it, or it is not to be told which it is. */
export const centsOf = priceOf

/** A code for a line that has none: from the maker's model, else from its name, so the next file says the same one in any order. */
export function codeFrom(model: string, name: string): string | undefined {
  const said = stripDiacritics((model || name).normalize('NFKD')).toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, ''); if (!said) return undefined
  if (said.length <= 70) return said
  let sum = 0x811c9dc5; for (const one of said) sum = Math.imul(sum ^ one.codePointAt(0)!, 0x01000193) >>> 0
  return `${said.slice(0, 60)}-${sum.toString(36).toUpperCase()}`
}

export interface Odd { /** The row of the file, as its own program counts it. */ row: number; part: SupplyPart; said: string }
export interface List {
  priceUnit?: Scale; scales?: Scales; needsUnit?: ('price' | 'sell')[]; warnings?: Warning[]; contentHints?: Hints
  invalidBarcodes?: { column: string; invalidCount: number }[]; tab?: string; samples?: string[][]
  /** Non-empty malformed rows (missing code or blank name cell) preserved for ⭐ review instead of being silently dropped. */
  malformed?: StarMalformedRow[]
  head: number; headings: string[]; map: SupplyMap; /** Whose column each was: said before, by its heading, or by what is in it. */ sure: SupplyPart[]; currency: string; lines: SupplyLine[]; odd: Odd[]; /** Codes that stood there twice; the first one counts. */ twice: string[]; /** They give no codes, so these were made from the model or the name. */ made: boolean; /** Nothing says how many there are. */ prices: boolean }
export type NoList = { tabs?: string[]; wrong: 'empty' | 'head' | 'lines' | 'long' }
export interface Asks { tab?: string; scales?: Scales; brands?: string[]; smallPrice?: number; /** What somebody said is what, the last time or just now. */ map?: SupplyMap; /** The money it is in when it does not say so itself. */ currency: string; /** Somebody said which money. */ fixed?: boolean }

const colours = (said: string) => headingOf(said)
/** One sheet into lines. */
export function readSheet({ cells, exact, merged }: Pick<Sheet, 'cells' | 'exact' | 'merged'>, { map: told, currency: given, fixed, scales: chosen, brands, smallPrice = 1000 }: Asks): List | NoList {
  if (!cells.some((line) => line.some((one) => one.trim()))) return { wrong: 'empty' }
  const top = cells.slice(0, ROWS_LOOKED_AT), pairs = top.map((line, at) => joined(line, top[at + 1]))
  const titles = top.map((line, i) => {
    const seen = new Set<string>()
    return (pairs[i] ?? line).map((one, at) => {
      const base = one.trim().replace(/\s+/g, ' ') || '#' + (at + 1)
      let name = base, n = 1
      while (seen.has(headingOf(name))) name = base + ' ' + ++n
      seen.add(headingOf(name))
      return name
    })
  })
  const known = told ? titles.findIndex(line => mapFits(told, line)) : -1
  let head = known >= 0 ? known : headingRow(titles)
  if (head === undefined) return { wrong: 'head' }
  if (head && pairs[head - 1] && known < 0) head--
  const headings = titles[head]!, offset = head + (pairs[head] ? 2 : 1), body = cells.slice(offset)
  const guessed = known >= 0 ? {} : byHeadings(headings), content = known >= 0 ? { map: {}, hints: {} } : infer(headings, body, guessed, brands)
  const map: SupplyMap = known >= 0 ? { ...told } : { ...content.map, ...guessed }
  if (!map.code && !map.name && !map.model && !map.bars) return { wrong: 'head' }
  const where = new Map(PARTS.flatMap((part): [SupplyPart, number][] => { const at = map[part] ? headings.findIndex((one) => headingOf(one) === headingOf(map[part]!)) : -1; return at < 0 ? [] : [[part, at]] })), get = (line: readonly string[], part: SupplyPart) => { const at = where.get(part); return at === undefined ? '' : (line[at] ?? '').trim() }
  const column = (part: SupplyPart) => (where.has(part) ? body.slice(0, SAMPLE).map((line) => get(line, part)).filter(Boolean) : [])
  const amounts = [...column('price'), ...column('sell')], named = [...amounts.map(currencyOf), ...(['price', 'sell'] as const).map((part) => /\b(usd|eur|gbp|vnd|jpy|cny|chf|sek|nok|dkk|pln|czk|aud|cad|sgd|thb|inr|krw)\b/i.exec(map[part] ?? '')?.[1]?.toUpperCase())].filter((one): one is string => !!one), most = [...new Set(named)].sort((a, z) => named.filter((one) => one === z).length - named.filter((one) => one === a).length)[0], currency = fixed ? given : most ?? given
  const warnings: Warning[] = [], scales: Scales = {}, needsUnit: ('price' | 'sell')[] = []
  if (merged) warnings.push({ code: 'merge_filled', count: merged })
  if (pairs[head]) warnings.push({ code: 'two_row_header' })
  for (const part of ['price', 'sell'] as const) {
    if (!map[part]) continue
    const column = map[part], units = scalesFor(column, cells.slice(Math.max(0, head - 15), head).flat(), currency)
    const conflict = units.length > 1 || (minorDigits(currency) === 0 && named.some(code => code !== currency))
    const scale = minorDigits(currency) ? 1 : chosen?.[part] ?? (conflict ? 1 : units[0] ?? 1)
    scales[part] = scale
    if (conflict && !chosen?.[part]) { warnings.push({ code: 'unit_conflict', column }); needsUnit.push(part) }
    if (scale !== 1) warnings.push({ code: scale === 1000 ? 'unit_thousand' : 'unit_million', column })
  }
  let section = ''
  // An Excel file keeps a figure as a figure, always with a dot.
  const JUST = /^-?\d+(\.\d+)?$/, written = (all: string[]) => (exact ? all.filter((one) => !JUST.test(one)) : all), point = pointOf(written(amounts)), counts = pointOf(written(column('left'))) ?? point, days = orderOf(column('due')), mark = (said: string, column: '.' | ',' | undefined) => (exact && JUST.test(said) ? '.' : column)
  const lines: SupplyLine[] = [], malformed: StarMalformedRow[] = [], first = new Map<string, { row: string; line: SupplyLine }>(), wrote = (line: readonly string[]) => JSON.stringify(line.map((one) => one.trim())), odd: Odd[] = [], codes = new Map<string, Set<string>>(), twice: string[] = [], made = !map.code && !map.bars, tells = (['left', 'state', 'price', 'sell', 'bars'] as const).filter((part) => where.has(part)); let letters = 0
  for (const [n, line] of body.entries()) {
    const filled = [...new Set(line.map((cell) => cell.trim()).filter(Boolean))]
    if (!filled.length) continue
    if (filled.length === 1 && /\p{L}/u.test(filled[0]!) && (where.has('name') || where.has('price') || where.has('sell'))) { section = filled[0]!.slice(0, 120); continue }
    const rawBar = get(line, 'bars')
    const row = offset + n + 1, name = get(line, 'name').replace(/\s+/g, ' ').slice(0, 300), model = get(line, 'model'), said = get(line, 'code') || (gtin(rawBar) ? rawBar : '') || (made || (!map.code && rawBar) ? codeFrom(model, name) ?? '' : '')
    // No code, or nothing but words in a list that has figures: a heading between the lines.
    if (!said && rawBar && !gtin(rawBar)) odd.push({ row, part: 'bars', said: rawBar.slice(0, 60) })
    if (!said) {
      const rawPrice = get(line, 'price'), parsedPrice = rawPrice ? centsOf(rawPrice, currency, mark(rawPrice, point), scales.price) : undefined
      const rawPack = get(line, 'pack'), parsedPack = rawPack ? readNumber(rawPack, 'en') : NaN
      const rawColour = get(line, 'colour').slice(0, 80), rawUnit = get(line, 'unit').slice(0, 120)
      const hasData = Boolean(name || rawBar || rawPrice || get(line, 'sell') || get(line, 'left') || get(line, 'state') || rawColour || rawUnit || model)
      if (hasData && (filled.length >= 2 || Boolean(rawBar || rawPrice || get(line, 'sell') || get(line, 'left')))) {
        malformed.push({
          row,
          ...(name ? { name } : {}),
          ...(rawColour ? { colour: rawColour } : {}),
          ...(rawUnit ? { unit: rawUnit } : {}),
          ...(parsedPack > 0 && Number.isInteger(parsedPack) ? { pack: parsedPack } : {}),
          ...(typeof parsedPrice === 'number' ? { price: parsedPrice } : {}),
          raw: filled.join(' · ').slice(0, 200),
        })
      }
      continue
    }
    if (made && tells.length && !tells.some((part) => get(line, part))) continue
    let code = said.replace(/\s+/g, ' ').slice(0, 100)
    const colour = get(line, 'colour'), had = codes.get(code), plain = code, again = `${plain}\n${colours(colour)}`
    // One code on several colours: each colour is a thing of its own. The same line twice counts once.
    if (had) { const apart = colours(colour); if (!apart || had.has(apart)) { twice.push(code); const one = first.get(again); if (one && one.row !== wrote(line)) one.line.twice = true; continue } had.add(apart); code = `${code} · ${colour}`.slice(0, 100); if (codes.has(code)) { twice.push(code); continue } } else codes.set(code, new Set(colour ? [colours(colour)] : []))
    if (where.has('name') && !name) malformed.push({ row, code, missingName: true, raw: filled.join(' · ').slice(0, 200) })
    const one: SupplyLine = { code, ...(section ? { section } : {}), name: name || model || plain, ...(had ? { of: plain } : {}) }; first.set(again, { row: wrote(line), line: one }); const miss = (part: SupplyPart) => odd.push({ row, part, said: get(line, part).slice(0, 60) })
    const bars = get(line, 'bars'); if (bars) { if (gtin(bars)) one.bars = bars.replace(/[\s-]+/g, ''); else miss('bars') }
    if (model) one.model = model.slice(0, 100)
    for (const part of ['brand', 'group', 'size', 'unit', 'warranty', 'origin'] as const) { const words = get(line, part); if (words) one[part] = words.slice(0, 120) }
    if (colour) { one.colour = colour.slice(0, 80); if (!colourReadable(colour, true)) miss('colour') }
    const pack = get(line, 'pack'), many = pack ? readNumber(pack, 'en') : NaN; if (many > 0 && Number.isInteger(many)) one.pack = many
    // The word for it and the number are two columns: "sold out" beside an old number is none.
    const state = get(line, 'state'), left = get(line, 'left'), tellsState = state ? countOf(state, counts) : undefined, tellsLeft = left ? countOf(left, mark(left, counts)) : undefined
    if (left && !tellsLeft) miss('left')
    Object.assign(one, tellsLeft, tellsState?.left === 0 || !tellsLeft ? tellsState : {}); if (state && !tellsState && !one.said) one.said = state.slice(0, 60)
    for (const part of ['price', 'sell'] as const) { const words = get(line, part), sum = words ? centsOf(words, currency, mark(words, point), scales[part]) : undefined; if (sum === null) miss(part); else if (sum !== undefined) one[part] = sum }
    const due = get(line, 'due'); if (due) { const day = readDay(due, days); if (day) one.due = day; else miss('due') }
    const note = get(line, 'note'); if (note) one.note = note.slice(0, 200)
    for (const part of ['video', 'link'] as const) { const value = get(line, part); if (/^https?:\/\/\S+\.\S+$/i.test(value)) one[part] = value.slice(0, 1000); else if (value) miss(part) }
    const picture = get(line, 'picture').split(/[\s,;|]+/).find((one) => /^https?:\/\/\S+\.\S+/i.test(one)); if (picture) one.picture = picture.slice(0, 1000); else if (get(line, 'picture')) miss('picture')
    letters += JSON.stringify(one).length + 1; if (lines.length >= MOST_LINES || letters > MOST_LETTERS) return { wrong: 'long' }
    lines.push(one)
  }
  if (!lines.length) return { wrong: 'lines' }
  const invalidCount = odd.filter(one => one.part === 'bars').length
  const invalidBarcodes = invalidCount ? [{ column: map.bars!, invalidCount }] : []
  if (invalidCount) warnings.push({ code: 'invalid_bars', count: invalidCount })
  for (const part of ['price', 'sell'] as const) {
    if (minorDigits(currency) || chosen?.[part] || scales[part] !== 1 || needsUnit.includes(part)) continue
    const values = lines.map(line => line[part]).filter((n): n is number => !!n)
    if (values.filter(n => n < smallPrice).length > values.length / 2) {
      warnings.push({ code: 'suspect_small_prices', column: map[part] })
      needsUnit.push(part)
    }
  }
  const sure = (Object.keys(map) as SupplyPart[]).filter(part => known >= 0 || part === 'bars' || PHRASES[part].includes(bareHeading(headingOf(map[part]!))))
  const samples = headings.map((_, i) => body.slice(0, SAMPLE).map(row => row[i]).filter((v): v is string => !!v).slice(0, 3))
  return { head: head + 1, headings, samples, map, sure, currency, lines, odd, twice, made, prices: !where.has('left') && !where.has('state'), priceUnit: scales.price ?? scales.sell ?? 1, scales, needsUnit, warnings, invalidBarcodes, contentHints: content.hints, ...(malformed.length ? { malformed } : {}) }
}
/** A file of one sheet or more: the sheet that has the most lines is their list. */
export function readList(sheets: readonly Sheet[], asks: Asks): List | NoList {
  const tabs = sheets.map(one => one.name)
  if (asks.tab && sheets.length > 1) {
    const selected = sheets.find(one => one.name === asks.tab) ?? sheets.find(one => headingOf(one.name) === headingOf(asks.tab!))
    if (!selected) return { wrong: 'head', tabs }
    sheets = [selected]
  }
  let best: List | NoList = { wrong: 'empty' }
  for (const sheet of sheets) { const one = readSheet(sheet, asks); if ('wrong' in one) { if ('wrong' in best && best.wrong !== 'long' && (best.wrong === 'empty' || one.wrong === 'long')) best = one } else if ('wrong' in best || one.lines.length > best.lines.length) best = { ...one, tab: sheet.name } }
  return 'wrong' in best ? { ...best, tabs } : best
}
