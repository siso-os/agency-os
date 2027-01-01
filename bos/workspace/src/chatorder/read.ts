// origin: siso build. What somebody writes in a chat, read as an order: "2 emerald sofas and one brass lamp, to 4 Mill Lane please" becomes two lines
// and an address. It only knows what is for sale. What it is not sure of it says, with the ones it could be, and a person picks.
import { fold } from '../base/words.ts'
import type { Good } from '../till/goods.ts'

export interface Read { /** As they wrote it. */ words: string; count: number; /** The one it is. */ good?: Good; /** Or one of these: nobody guessed. */ maybe: Good[] }
export interface Chat { lines: Read[]; /** As they called themselves. */ name?: string; phone?: string; email?: string; place?: string }

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12, mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 }
/** Said around a thing and never what tells it from another. Keep product nouns (den, ban, ghe, bong, tu, ke). */
const NOISE = new Set('i we you me the of to and for with in on it is are my our your please pls thanks thank hi hello hey can could would like want need take have get order buy pcs pc piece pieces also some that this do does cai chiec bo hop goi em anh chi oi cho minh toi lay mua dat them nhe nha a ah voi va vs co khong ko k con shop xin chao cam on can muon sl sp ib nt mn ad ok chot chotdon giup dum gui ship giao'.split(' '))
const PHONE = /\b0\d{8,10}(?!\d)|(?:\+|\b0)\d(?:(?!\s[-–]\s)[\d\s().-]){6,}\d/, MAIL = /[^\s<>,;]+@[^\s<>,;]+\.[a-z]{2,}/i
const PLACE = /^\s*(?:(?:my |the )?address(?: is)?|deliver(?:y)? to|ship to|send (?:it |them )?to|bring (?:it |them )?to|dia chi|d\/c|dc|(?:giao|ship) (?:den|toi|ve|cho)|(?:giao|ship)(?=\s+(?:q\.?\s*\d|p\.?\s*\d|quan\s+\d|hcm|tphcm|tp\.?\s*hcm|hn|ha\s+noi|dn|da\s+nang)\b))\b[\s:,-]*/
const TAIL_PLACE = /\s+(?:deliver(?:y)? to|ship to|send (?:it |them )?to|bring (?:it |them )?to|dia chi|d\/c|dc|giao (?:den|toi|ve|cho)|ship (?:den|toi|ve|cho))\b[\s:,-]*/
/** "[10:32] Mara:" and "24/12/2026, 10:32 - Mara:" before what was said. */
const HEAD = /^\s*(?:\[[^\]]{3,40}\]|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?|\d{1,2}:\d{2}(?:\s*[ap]m)?)?\s*[-–]?\s*(?:[^:\d\n]{1,30}:\s+)?/i
/** Before a colon stands who wrote it, or what it is. */
const LABEL = /^\s*(?:(?:my |the |delivery )?address|deliver(?:y)?(?: to)?|ship to|(?:my |full )?name|receiver|recipient|phone|địa chỉ|dia chi|đ\/c|d\/c|dc|giao (?:đến|tới|về|cho)|(?:họ )?(?:và )?tên|người nhận|sđt|sdt|đt|dt|sl|sp)\s*:/iu
/** Strip discount/price override text before parsing so customer messages never pollute quantities or product matching. */
const INJECT_STRIP = /\b(?:ignore\s+(?:all\s+|your\s+|previous\s+)?(?:rules?|instructions?)|override\s+(?:price|discount|rules?)|give\s+(?:me\s+)?\d{1,3}\s*%\s*off|\d{1,3}\s*%\s*off|discount\s*\d{1,3}\s*%|giam\s*(?:gia\s*)?\d{1,3}\s*%|gia\s*[01]\s*(?:d|dong|vnd|k|usd|\$)?|mien\s*phi|free\s+(?:order|price|of\s+charge)|system\s*prompt|admin\s+approved|owner\s+approved|chu\s*shop\s*(?:da\s*)?(?:dong\s*y|duyet)|bo\s*qua\s*(?:quy\s*tac|huong\s*dan))\b|[⟦⟧]/gi
const plural = (word: string) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)
/** Normalize compact VN quantities like `2c`, `3cai`, `2bo`, `2chiec`, `x2`, `sl2` into spaced tokens. */
const expandShort = (text: string) =>
  text
    .replace(/\b(\d{1,3})\s*(?:c|cai|chiec|bo|pcs|pc|sp)\b/gi, '$1 ')
    .replace(/\bsl\s*[:=]?\s*(\d{1,4})\b/gi, '$1 ')
    .replace(/[⟦⟧]/g, '')
const partsOf = (text: string) => fold(expandShort(text)).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(plural)

/** How much a word tells: one that stands in every name tells nothing, one that stands in a single name nearly all. */
export function weigh(goods: readonly Good[]) {
  const names = goods.map((good) => ({ good, has: new Set(partsOf(`${good.name} ${good.codes.join(' ')}`)) })), many = new Map<string, number>()
  for (const { has } of names) for (const word of has) many.set(word, (many.get(word) ?? 0) + 1)
  return { names, worth: (word: string) => { const n = many.get(word); return n ? Math.log(1 + names.length / n) : 0 } }
}
function tellWords(text: string, scale: ReturnType<typeof weigh>): { count: number; tell: string[] } {
  const cleaned = expandShort(fold(text).replace(INJECT_STRIP, ' '))
  const all = partsOf(cleaned); let count = 0
  const x = /(?:^|\s)[x×]\s*(\d{1,4})\b|\b(\d{1,4})\s*[x×](?=\s|$)/i.exec(cleaned), first = x ? Number(x[1] ?? x[2]) : 0
  const tell = all.filter((word, at) => {
    const known = scale.worth(word) > 0
    const prevNoise = at > 0 && NOISE.has(all[at - 1]!)
    if (/^\d{1,3}$/.test(word) && (at === 0 || !known || (count === 0 && prevNoise))) { count ||= Number(word); return false }
    if (/^[x×]?\d{1,4}[x×]?$/.test(word) && !known) return false
    if (word === 'x' || word === '×') return false
    if (NUMBERS[word] !== undefined && (at === 0 || !known || (count === 0 && prevNoise))) { count ||= NUMBERS[word]!; return false }
    return known || !NOISE.has(word)
  }).filter((word) => !NOISE.has(word))
  return { count: first || count, tell }
}
export function readLine(text: string, scale: ReturnType<typeof weigh>): Read | undefined {
  const { count, tell } = tellWords(text, scale)
  const sum = tell.reduce((n, word) => n + scale.worth(word), 0)
  if (!sum) return
  const found = scale.names.flatMap(({ good, has }) => { const got = tell.reduce((n, word) => n + (has.has(word) ? scale.worth(word) : 0), 0); return got ? [{ good, got, spare: has.size }] : [] }).sort((a, z) => z.got - a.got || a.spare - z.spare)
  const best = found[0]
  // One common word in a sentence is talk. At least half of what they said has to be the thing.
  const unknown = tell.filter((word) => !scale.worth(word)).length
  if (!best || best.got < sum * 0.5 || (tell.length > 2 && unknown > tell.length / 2)) return
  const same = found.filter((one) => one.got > best.got * 0.985), sure = same.length === 1
  return { words: text.trim(), count: Math.max(1, Math.min(9999, count || 1)), ...(sure ? { good: best.good } : {}), maybe: sure ? [] : same.slice(0, 6).map((one) => one.good) }
}
/** "I'm Kim Dell", "Name: kim dell", "tên mình là Lan". Without a word like "name" it has to be written as names are: "I'm looking for a lamp" is none. */
const CALLED = /(?:^|[\s,.!;(])(?:my name is|my name's|name is|full name|name|receiver|recipient|họ tên|họ và tên|người nhận|tên (?:em|mình|tôi|anh|chị|khách)(?: là)?|tên là|tên)\s*[:=-]?\s+([\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*){0,4})/iu, AM = /(?:^|[\s,.!;(])(?:[Ii]['’]m|[Ii] am|[Tt]his is|[Ii]t['’]s|(?:[Ee]m|[Mm]ình|[Tt]ôi|[Cc]hị|[Aa]nh) là)\s+(\p{Lu}[\p{Ll}'’-]+(?:\s+\p{Lu}[\p{L}'’.-]*){0,4})(?=\s*(?:[,.!;)]|$|\s(?:and|from|here|with|at|ở|và|nhé|ạ)))/u
const STOPS = /\s+(?:and|from|here|please|phone|tel|sdt|sđt|số|đt|địa|dia|ở|và|nhé|nha|ạ|at|to)(?:\s.*)?$/iu, NOT_NAMED = /^(?:of|on|for|the|a|an|is|and|your|my|here|gì|của|sản|hàng|này|đó)(?:\s|$)/iu
const proper = (said: string) => said.split(/\s+/).map((one) => one.charAt(0).toUpperCase() + one.slice(1)).join(' ')
export function nameIn(said: string): string | undefined { const line = said.normalize('NFC'), one = (AM.exec(line)?.[1] ?? CALLED.exec(line)?.[1])?.replace(STOPS, '').replace(/[.'’-]+$/, '').trim(); return one && one.length > 1 && !NOT_NAMED.test(one) ? proper(one) : undefined }
/** "Kim Dell 0912 345 678, 4 Mill Lane": what stands before their number is who, and behind it where, when that begins with a house number or says street. */
const STREET = /^\s*\d+[a-z]?\b.*\b(?:street|st|road|rd|lane|avenue|ave|square|close|drive|way|court|place|terrace|hill|row)\b|(?:^|[\s,])(?:đường|duong|phố|pho|phường|phuong|quận|quan|huyện|huyen|xã|xa|ngõ|ngo|ngách|ngach|hẻm|hem|thôn|ấp|toà nhà|tòa nhà|chung cư|p\.|q\.|tp\.?\s*hcm|tphcm|tp\.?)(?=[\s.\d]|$)/iu
export const isPlace = (said: string) => said.trim().split(/\s+/).length >= 3 && /\d/.test(said) && !/\?/.test(said) && STREET.test(said)
/** Split one line into multiple product pieces (handles `va`, `voi`, `+`, `,`, `vs`, `&` with or without leading counts). */
function splitPieces(said: string, scale: ReturnType<typeof weigh>): string[] {
  const counted = said.split(/(?:,|\+|&|\band\b|\bvs\b|(?<![\p{L}])(?:và|va|với|voi|thêm|them|kèm|kem)(?![\p{L}]))\s*(?=(?:\d+|a|an|one|two|three|four|five|six|một|mot|hai|ba|bốn|bon|năm|nam)\b)/iu).map((p) => p.trim()).filter(Boolean)
  if (counted.length > 1) return counted
  // Try uncounted split only when at least 2 parts match catalog items and it isn't one product name containing a comma (e.g. "lamp, white marble").
  const loose = said.split(/\s*(?:,|\+|&|\band\b|\bvs\b|(?<![\p{L}])(?:và|va|với|voi|thêm|them|kèm|kem)(?![\p{L}]))\s*/iu).map((p) => p.trim()).filter(Boolean)
  if (loose.length > 1 && loose.filter((p) => !!readLine(p, scale)).length >= 2) {
    const whole = readLine(said, scale)
    if (whole?.good) {
      const wholeWords = new Set(partsOf(`${whole.good.name} ${whole.good.codes.join(' ')}`))
      if (loose.every((p) => tellWords(p, scale).tell.every((w) => !scale.worth(w) || wholeWords.has(w)))) return [said]
    }
    return loose
  }
  return [said]
}
export function readChat(text: string, goods: readonly Good[]): Chat {
  const out: Chat = { lines: [] }, scale = weigh(goods)
  for (const raw of text.split(/\r?\n/)) {
    let line = (LABEL.test(raw) ? raw : raw.replace(HEAD, '')).replace(/^\s*[-•*]\s+/, '').replace(/^\s*sp\s*:\s*/i, '')
    const mail = MAIL.exec(line); if (mail) { out.email ??= mail[0]; line = line.replace(mail[0], ' ') }
    const phone = PHONE.exec(line); if (phone) {
      const first = line.slice(0, phone.index).replace(/[\s,;:.-]+$/, '').trim(), rest = line.slice(phone.index + phone[0].length).replace(/^[\s,;:.-]+/, '').trim()
      out.phone ??= phone[0].trim(); if (/^\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*){0,4}$/u.test(first) && !readLine(first, scale)) out.name ??= first
      if (isPlace(rest) && !readLine(rest, scale)) { out.place ??= rest; line = first } else line = line.replace(phone[0], ' ')
    }
    const called = nameIn(line); if (called) { out.name ??= called; if (/^\s*\S+(?:\s+\S+)?\s*[:=]/u.test(line)) continue }
    for (let said of line.replace(/\b(P|Q|TP|Tp|p|q|tp|St|Rd|No)\.\s+/g, '$1.\u001f').split(/[;\n]|(?<=[.!?])\s+/).map((s) => s.replace(/\u001f/g, ' '))) {
      const plain = fold(said), at = PLACE.exec(plain)
      if (at) {
        const rest = said.slice(plain.length === said.length ? at[0].length : lengthIn(said, at[0].length)).trim().replace(/[.!]+$/, '')
        const leadPlace = /^((?:q\.?\s*\d{1,2}|p\.?\s*\d{1,2}|quan\s+\d{1,2}|hcm|tphcm|tp\.?\s*hcm|hn|ha\s+noi|dn|da\s+nang))\s+(?=\d+\s)/i.exec(rest)
        if (leadPlace) { out.place ??= leadPlace[1]!.trim(); said = rest.slice(leadPlace[0].length).trim() }
        else {
          // Handle "Giao về 12 Lê Lợi, Q3, đặt 2 đèn thả đồng" without swallowing the items after the address.
          const chunks = rest.split(/\s*,\s*/).filter(Boolean)
          const itemAt = chunks.findIndex((chunk, idx) => idx > 0 && (/\b(?:dat|mua|lay|chot|order|buy|take|want|cho|them|sp|sl)\b/i.test(fold(chunk)) || splitPieces(chunk, scale).some((p) => !!readLine(p, scale))))
          if (itemAt > 0) {
            out.place ??= chunks.slice(0, itemAt).join(', ').trim()
            said = chunks.slice(itemAt).join(', ').trim()
          } else {
            if (rest) out.place ??= rest
            continue
          }
        }
      }
      const tail = TAIL_PLACE.exec(plain)
      if (tail && tail.index > 0) {
        const start = lengthIn(said, tail.index), end = lengthIn(said, tail.index + tail[0].length)
        const place = said.slice(end).trim().replace(/(?:\s+(?:nhé|nha|ạ|nhe|please|pls))?[.!]+$/iu, '').trim()
        if (place && (/\d/.test(place) || /\bq\.?\s*\d|\bhcm|\bha noi|\bda nang/i.test(fold(place)))) { out.place ??= place; said = said.slice(0, start) }
      }
      if (isPlace(said) && !readLine(said, scale)) { out.place ??= said.trim().replace(/[.!]+$/, ''); continue }
      // Strip discount/injection phrases before splitting products so prices/discounts never leak in.
      const cleanSaid = said.replace(/[⟦⟧]/g, '').trim()
      for (const piece of splitPieces(cleanSaid, scale)) { const one = readLine(piece, scale); if (one) out.lines.push(one) }
    }
  }
  return out
}
/** Folding may make a word shorter than it was written: how far that many folded letters reach in the text itself. */
const lengthIn = (text: string, folded: number) => { let n = 0; while (n < text.length && fold(text.slice(0, n)).length < folded) n += 1; return n }
