// origin: siso build. The files banks made for machines: OFX and QIF from bookkeeping programs, CAMT.053 and MT940 from the banks
// themselves. Each becomes the same lines a CSV does.
import { minorDigits } from '@siso-blocks/bos'
import { daysBetween, dayFrom, daysOf, figure, pointOf, usualOrder, type DayOrder } from './figures.ts'
import { whole, type Left, type Line, type Raw, type Sheet, type Stand } from './sheet.ts'

export interface KindHow { currency: string; today: string; order?: DayOrder }
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' }
const plain = (text: string) => text.replace(/&(#x?[\da-f]+|\w+);/gi, (all, one: string) => (one[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, one[1]?.toLowerCase() === 'x' ? parseInt(one.slice(2), 16) : Number(one.slice(1))) || 32) : ENTITY[one.toLowerCase()] ?? all)).replace(/\s+/g, ' ').trim()
const amountOf = (text: string, currency: string) => figure(text, text.includes(',') && !text.includes('.') ? ',' : '.', minorDigits(currency))?.cents

// ---- OFX

/** Its old kind has no closing marks, its new kind is XML: read mark by mark both are the same. */
export function readOfx(text: string, { currency, today }: KindHow): Sheet[] {
  const out: Raw[] = [], day = (value: string) => daysOf([value.slice(0, 8)], 'ymd', today).days[0]
  let sheet: Raw | undefined, one: Record<string, string> | undefined, row = 0, theirs = false, stand: { cents?: string; on?: string } | undefined
  const close = () => {
    if (!one || !sheet) return
    const on = day(one.DTPOSTED ?? one.DTUSER ?? ''), cents = amountOf(one.TRNAMT ?? '', sheet.currency), who = one.NAME ?? one.PAYEE, memo = one.MEMO, words = [memo, one.CHECKNUM ? `#${one.CHECKNUM}` : ''].filter(Boolean).join(' ') || who || one.TRNTYPE || ''
    row += 1
    if (on && cents !== undefined) sheet.lines.push({ on, cents, words, ...(who ? { who } : {}), ...(one.FITID ? { mark: one.FITID } : {}), ...(one.ACCTTO ? { iban: one.ACCTTO } : {}) })
    else sheet.left.push({ row, text: words, why: on ? 'amount' : 'day' })
    one = undefined
  }
  for (const [, end, tag, value] of text.slice(Math.max(0, text.search(/<OFX>/i))).matchAll(/<(\/?)([\w.]+)[^>]*>([^<]*)/g)) {
    const name = tag!.toUpperCase(), said = plain(value!)
    if (end) { if (name === 'STMTTRN') close(); if (name === 'BANKACCTTO' || name === 'CCACCTTO') theirs = false; if (name === 'LEDGERBAL' && stand) { const on = day(stand.on ?? ''), cents = amountOf(stand.cents ?? '', sheet?.currency ?? currency); if (sheet && on && cents !== undefined) sheet.closes = { on, cents }; stand = undefined } continue }
    if (name === 'STMTRS' || name === 'CCSTMTRS') { close(); sheet = { format: 'ofx', currency, lines: [], left: [] }; out.push(sheet) }
    else if (name === 'STMTTRN') { close(); one = {} }
    else if (name === 'BANKACCTTO' || name === 'CCACCTTO') theirs = true
    else if (name === 'LEDGERBAL') stand = {}
    else if (stand && name === 'BALAMT') stand.cents = said
    else if (stand && name === 'DTASOF') { stand.on = said; const on = day(said), cents = amountOf(stand.cents ?? '', sheet?.currency ?? currency); if (sheet && on && cents !== undefined) sheet.closes = { on, cents }; stand = undefined }
    else if (one && said) one[theirs && name === 'ACCTID' ? 'ACCTTO' : name] = said
    else if (sheet && name === 'CURDEF') sheet.currency = said.toUpperCase()
    else if (sheet && name === 'ACCTID') sheet.account = said
  }
  close()
  return out.map(whole)
}

// ---- QIF

export function readQif(text: string, { currency, today, order }: KindHow): { sheets: Sheet[]; order: DayOrder; sure: boolean } {
  const all: Record<string, string>[] = []
  let one: Record<string, string> = {}, skip = false
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('!')) { skip = !/^!type:(bank|cash|ccard|oth)/i.test(line); one = {}; continue }
    if (line.startsWith('^')) { if (!skip && Object.keys(one).length) all.push(one); one = {}; continue }
    // S, E and $ are the parts of one line: the whole of it is what the bank says.
    if (line && !'SE$'.includes(line[0]!)) one[line[0]!] = line.slice(1).trim()
  }
  if (Object.keys(one).length && !skip) all.push(one)
  const days = daysOf(all.map((each) => each.D ?? ''), usualOrder(currency), today, order), digits = minorDigits(currency), point = pointOf(all.map((each) => each.T ?? each.U ?? ''), digits) ?? '.', left: Left[] = []
  const lines = all.flatMap((each, n): Line[] => { const on = days.days[n], cents = figure(each.T ?? each.U ?? '', point, digits)?.cents, who = each.P, words = [each.M, each.N].filter(Boolean).join(' ') || who || ''; if (on && cents !== undefined) return [{ on, cents, words, ...(who ? { who } : {}) }]; left.push({ row: n + 1, text: words, why: on ? 'amount' : 'day' }); return [] })
  return { sheets: [whole({ format: 'qif', currency, lines, left })], order: days.order, sure: days.sure }
}

// ---- CAMT.053

export interface Tag { name: string; with: Record<string, string>; text: string; in: Tag[] }
/** As much XML as a statement needs. Prefixes are left off: every bank picks its own. */
export function tagsOf(text: string): Tag {
  const root: Tag = { name: '', with: {}, text: '', in: [] }, up: Tag[] = [root], own = (name: string) => name.slice(name.indexOf(':') + 1)
  for (const [, , cdata, end, name, rest, close, words] of text.matchAll(/<(?:(!--[\s\S]*?--|\?[\s\S]*?\?|!\[CDATA\[([\s\S]*?)\]\]|![^>]*)|(\/?)([\w:.-]+)((?:\s[^>]*?)?)(\/?))>([^<]*)/g)) {
    const at = up.at(-1)!
    if (cdata !== undefined) at.text += cdata
    if (name && end) { if (up.length > 1) up.pop() }
    else if (name) { const tag: Tag = { name: own(name), with: Object.fromEntries([...(rest ?? '').matchAll(/([\w:.-]+)\s*=\s*["']([^"']*)["']/g)].map(([, key, value]) => [own(key!), plain(value!)])), text: '', in: [] }; at.in.push(tag); if (!close) up.push(tag) }
    if (words?.trim()) up.at(-1)!.text += plain(words)
  }
  return root
}
const all = (tag: Tag | undefined, ...path: string[]): Tag[] => path.reduce<Tag[]>((some, name) => some.flatMap((one) => one.in.filter((each) => each.name === name)), tag ? [tag] : []), first = (tag: Tag | undefined, ...path: string[]) => all(tag, ...path)[0]
const deep = (tag: Tag, name: string): Tag[] => tag.in.flatMap((one) => [...(one.name === name ? [one] : []), ...deep(one, name)])
const textAt = (tag: Tag | undefined, ...path: string[]) => first(tag, ...path)?.text || undefined
const dayAt = (tag: Tag | undefined) => (textAt(tag, 'Dt') ?? textAt(tag, 'DtTm'))?.slice(0, 10)
const accountAt = (tag: Tag | undefined) => textAt(tag, 'Id', 'IBAN') ?? textAt(tag, 'Id', 'Othr', 'Id')
export function readCamt(text: string, { currency }: KindHow): Sheet[] {
  const root = tagsOf(text)
  return ['Stmt', 'Rpt', 'Ntfctn'].flatMap((name) => deep(root, name)).map((stmt) => {
    const acct = first(stmt, 'Acct'), account = accountAt(acct), money = textAt(acct, 'Ccy') ?? first(stmt, 'Bal', 'Amt')?.with.Ccy ?? first(stmt, 'Ntry', 'Amt')?.with.Ccy ?? currency, left: Left[] = [], raw: Raw = { format: 'camt', currency: money, lines: [], left, ...(account ? { account } : {}) }
    const signed = (tag: Tag) => { const cents = amountOf(textAt(tag, 'Amt') ?? '', money); return cents === undefined ? undefined : textAt(tag, 'CdtDbtInd') === 'DBIT' ? -cents : cents }
    for (const bal of all(stmt, 'Bal')) { const kind = textAt(bal, 'Tp', 'CdOrPrtry', 'Cd'), on = dayAt(first(bal, 'Dt')), cents = signed(bal); if (on && cents !== undefined) { if (kind === 'OPBD' || (kind === 'PRCD' && !raw.opens)) raw.opens = { on, cents }; if (kind === 'CLBD') raw.closes = { on, cents } } }
    all(stmt, 'Ntry').forEach((entry, n) => {
      const parts = all(entry, 'NtryDtls', 'TxDtls'), out = textAt(entry, 'CdtDbtInd') === 'DBIT', sts = textAt(entry, 'Sts', 'Cd') ?? textAt(entry, 'Sts'), on = dayAt(first(entry, 'BookgDt')) ?? dayAt(first(entry, 'ValDt')), cents = signed(entry)
      const unique = (some: (string | undefined)[]) => [...new Set(some.filter((one): one is string => !!one && one !== 'NOTPROVIDED'))]
      const names = unique(parts.map((one) => { const side = first(one, 'RltdPties', out ? 'Cdtr' : 'Dbtr'); return textAt(side, 'Nm') ?? textAt(side, 'Pty', 'Nm') })), ibans = unique(parts.map((one) => accountAt(first(one, 'RltdPties', out ? 'CdtrAcct' : 'DbtrAcct'))))
      const said = unique(parts.flatMap((one) => [...all(one, 'RmtInf', 'Ustrd').map((each) => each.text), ...deep(one, 'Ref').map((each) => each.text), ...deep(one, 'RfrdDocInf').map((each) => textAt(each, 'Nb')), textAt(one, 'Refs', 'EndToEndId'), textAt(one, 'AddtlTxInf')])), kept = said.filter((one) => !said.some((other) => other !== one && other.includes(one)))
      const words = kept.join(' ') || textAt(entry, 'AddtlNtryInf') || names.join(', ')
      if (sts && sts !== 'BOOK') { left.push({ row: n + 1, text: words || String(textAt(entry, 'Amt')), why: 'state' }); return }
      if (!on || cents === undefined) { left.push({ row: n + 1, text: words, why: on ? 'amount' : 'day' }); return }
      const mark = textAt(entry, 'AcctSvcrRef') ?? textAt(entry, 'NtryRef')
      raw.lines.push({ on, cents, words, ...(names.length ? { who: names.join(', ') } : {}), ...(ibans.length === 1 ? { iban: ibans[0]! } : {}), ...(mark ? { mark } : {}) })
    })
    return whole(raw)
  })
}

// ---- MT940

const SAID = /(?:SVWZ|EREF|KREF|MREF|CRED|DEBT|COAM|OAMT|ABWA|ABWE|IBAN|BIC)\+/g
/** What stands behind a line, in one of three ways: numbered fields, words between slashes, or just words. */
function wordsAt(text: string): Pick<Line, 'words'> & Partial<Pick<Line, 'who' | 'iban'>> {
  const flat = text.replace(/\r?\n/g, ''), numbered = /^\d{3}([?<>~^#])(?=\d{2})/.exec(flat)
  if (numbered) {
    const parts = flat.slice(3).split(numbered[1]!).filter(Boolean).map((one) => [Number(one.slice(0, 2)), one.slice(2)] as const), at = (from: number, until: number) => parts.filter(([n]) => n >= from && n <= until).map(([, one]) => one).join('')
    const said = at(20, 29) + at(60, 63), keys = [...said.matchAll(SAID)], n = keys.findIndex((one) => one[0] === 'SVWZ+'), purpose = n >= 0 ? said.slice(keys[n]!.index + 5, keys[n + 1]?.index) : said, who = at(32, 33).trim(), iban = at(31, 31).trim()
    return { words: (purpose || at(0, 0)).replace(/\s+/g, ' ').trim(), ...(who ? { who } : {}), ...(iban ? { iban } : {}) }
  }
  const parts = [...text.replace(/\r?\n/g, /\/REMI\//.test(text) ? ' ' : '').matchAll(/\/(TRTP|CSID|MARF|EREF|IBAN|BIC|NAME|REMI|PREF|NRTX|ORDP|BENM|ISDT|ULTD|ULTC|PURP|CNTP|KREF|RTRN|SVCL)\/(.*?)(?=\/(?:TRTP|CSID|MARF|EREF|IBAN|BIC|NAME|REMI|PREF|NRTX|ORDP|BENM|ISDT|ULTD|ULTC|PURP|CNTP|KREF|RTRN|SVCL)\/|$)/g)].map(([, key, value]) => [key!, value!.trim()] as const), at = (key: string) => parts.find(([one, value]) => one === key && value)?.[1]
  if (!parts.length) return { words: text.replace(/\s+/g, ' ').trim() }
  const [iban, , name] = at('CNTP')?.split('/') ?? [], who = at('NAME') ?? name, from = at('IBAN') ?? iban, words = (at('REMI') ?? at('EREF') ?? '').replace(/^\/?(USTD|STRD)\/(CUR\/)?\/*/, '').replace(/\s+/g, ' ').trim()
  return { words: words || who || '', ...(who ? { who } : {}), ...(from ? { iban: from } : {}) }
}
export function readMt940(text: string, { currency }: KindHow): Sheet[] {
  const fields: { tag: string; text: string }[] = []
  for (const line of text.replace(/\{[1-35]:(?:[^{}]|\{[^{}]*\})*\}/g, '').split(/\r?\n/)) { const got = /^(?:\{4:)?\s*:(\d{2}[A-Z]?):(.*)$/.exec(line); if (got) fields.push({ tag: got[1]!, text: got[2]! }); else if (fields.length && !/^\s*(-\}?|-?\}?\{\d:.*)?\s*$/.test(line)) fields.at(-1)!.text += `\n${line}` }
  const out: Raw[] = [], stand = (said: string): Stand & { currency: string } | undefined => { const got = /^([CD])(\d{2})(\d{2})(\d{2})([A-Z]{3})([\d,]+)/.exec(said), on = got && dayFrom(2000 + Number(got[2]), Number(got[3]), Number(got[4])), cents = got ? amountOf(got[6]!.replace(/,$/, ',0'), got[5]!) : undefined; return got && on && cents !== undefined ? { on, cents: got[1] === 'D' ? -cents : cents, currency: got[5]! } : undefined }
  let sheet: Raw | undefined, last: Line | undefined, row = 0
  for (const { tag, text: said } of fields) {
    if (tag === '25') { const account = said.split('\n')[0]!.trim(); if (sheet?.account !== account || (sheet.closes && !out.length)) { sheet = { format: 'mt940', account, currency, lines: [], left: [] }; out.push(sheet) } last = undefined }
    else if (!sheet) continue
    else if (tag.startsWith('60')) { const got = stand(said); if (got) { sheet.currency = got.currency; sheet.opens ??= { on: got.on, cents: got.cents } } }
    else if (tag.startsWith('62')) { const got = stand(said); if (got) sheet.closes = { on: got.on, cents: got.cents }; last = undefined }
    else if (tag === '61') {
      row += 1
      const got = /^(\d{2})(\d{2})(\d{2})(\d{2})?(\d{2})?(R?[CD])([A-Z])?([\d,]+)([A-Z][A-Z0-9]{3})?([^\n]*)(?:\n([\s\S]*))?$/.exec(said), year = 2000 + Number(got?.[1]), value = got && dayFrom(year, Number(got[2]), Number(got[3])), cents = got ? amountOf(got[8]!.replace(/,$/, ',0'), sheet.currency) : undefined
      if (!got || !value || cents === undefined) { sheet.left.push({ row, text: said, why: value ? 'amount' : 'day' }); last = undefined; continue }
      // The day it was on the books has no year of its own: it is the one nearest to the day it counts from.
      const on = got[4] && got[5] ? [year - 1, year, year + 1].flatMap((one) => dayFrom(one, Number(got[4]), Number(got[5])) ?? []).sort((a, z) => Math.abs(daysBetween(a, value)) - Math.abs(daysBetween(z, value)))[0] ?? value : value
      const mark = /\/\/(\S+)/.exec(got[10]!)?.[1]
      last = { on, cents: got[6] === 'D' || got[6] === 'RC' ? -cents : cents, words: (got[11] ?? '').replace(/\s+/g, ' ').trim() || got[10]!.replace(/\/\/.*/, '').replace(/^NONREF$/, '').trim(), ...(mark && mark.length > 5 ? { mark } : {}) }
      sheet.lines.push(last)
    } else if (tag === '86' && last) { const got = wordsAt(said); Object.assign(last, got.words ? got : { ...got, words: last.words }); last = undefined }
  }
  return out.map(whole)
}
