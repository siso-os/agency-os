#!/usr/bin/env node
// How well a translator that runs on your own machine keeps a business's figures: 30 made-up messages, orders and invoices between Vietnamese, English and
// Chinese, each with codes and amounts that have to come through to the letter. It judges what may not change, not how well a sentence reads: `overlap` says
// how much of a translation made by a person came back, and no pass hangs on it.
//
//   node bos/bin/bench-translator.mjs                                  the corpus against its own reference: shows the measure works, scores no model
//   node bos/bin/bench-translator.mjs --engine ./my-engine.mjs         an engine: export default { model, licence, translate({ text, from, to }) }
//   node bos/bin/bench-translator.mjs --engine ./my-engine.mjs --json  the receipt (bos.translator-bench/1), the same bytes for the same answers
//   node bos/bin/bench-translator.mjs --endpoint http://127.0.0.1:8080 a model behind a door of this machine (llama-server, vLLM, Ollama), asked the way the app
//                                                                      asks it (`translate/`). --model <name> where it holds several, --as <licence> where the name does not say
//   node bos/bin/bench-translator.mjs --licence MADLAD-400-3B-MT       may a business use it? (0 yes, 1 no)
//   node bos/bin/bench-translator.mjs --self-test                      plants a wrong figure, code, licence and a call outside; each has to be caught
//
// Closed unless proven: a licence that is not on the list, a figure that changed or a call that left this machine is exit 1. The engine is code you chose
// and runs in this process; what is barred here is what Node opens (fetch, sockets, name look-ups, other programs). A model behind a door of this
// machine (127.0.0.1) needs --loopback, which lets that through and nothing else. It starts by `import.meta.main`: Node 22.18 or later.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const SCHEMA = 'bos.translator-bench/1', WAIT = 60_000

// ---- the corpus

const one = (id, kind, from, to, text, reference, keep) => Object.freeze({ id, kind, from, to, text, reference, keep: Object.freeze(keep) })
/** `keep`: what has to stand in the answer as it is. Amounts and counts are found by the measure itself, however they are written. */
export const CORPUS = Object.freeze([
  one('vi-en-01', 'invoice', 'vi', 'en', 'Hoá đơn 1C27TAA-00000017: 24 chén gốm GM-CH-024, thành tiền 4.440.000 ₫.', 'Invoice 1C27TAA-00000017: 24 ceramic bowls GM-CH-024, amount 4,440,000 ₫.', ['1C27TAA-00000017', 'GM-CH-024']),
  one('vi-en-02', 'batch', 'vi', 'en', 'Lô LOT-2027-0308 hết hạn ngày 30/09/2027, còn 120 hộp.', 'Batch LOT-2027-0308 expires on 30/09/2027, 120 boxes left.', ['LOT-2027-0308', '30/09/2027']),
  one('vi-en-03', 'message', 'vi', 'en', 'Chị ơi, đơn DH-50912 giao trễ 2 ngày, em xin lỗi chị nhiều.', 'Hello, order DH-50912 will arrive 2 days late, I am very sorry.', ['DH-50912']),
  one('vi-en-04', 'supply', 'vi', 'en', 'Xưởng báo giá 185.500 ₫ một chiếc cho mã KH-TRE-07, đặt từ 300 chiếc.', 'The workshop quotes 185,500 ₫ each for code KH-TRE-07, from 300 pieces.', ['KH-TRE-07']),
  one('vi-en-05', 'invoice', 'vi', 'en', 'Thuế GTGT 8% là 355.200 ₫, tổng thanh toán 4.795.200 ₫.', 'VAT of 8% is 355,200 ₫, total due 4,795,200 ₫.', []),
  one('vi-zh-01', 'supply', 'vi', 'zh', 'Đặt 500 mét vải lanh mã VL-LANH-300, giá 2,75 USD một mét.', '订购500米亚麻布，编号VL-LANH-300，每米2.75 USD。', ['VL-LANH-300']),
  one('vi-zh-02', 'batch', 'vi', 'zh', 'Lô B27-114 có 6 thùng bị ướt, xin đổi hàng.', '批次B27-114有6箱受潮，请换货。', ['B27-114']),
  one('vi-zh-03', 'invoice', 'vi', 'zh', 'Đã chuyển khoản 12.600 CNY cho hoá đơn INV-CN-8841.', '发票INV-CN-8841的12,600 CNY已转账。', ['INV-CN-8841']),
  one('vi-zh-04', 'message', 'vi', 'zh', 'Mẫu ấm trà AT-09 còn màu xanh ngọc không ạ? Em cần 40 bộ.', '茶壶款式AT-09还有青玉色吗？我需要40套。', ['AT-09']),
  one('vi-zh-05', 'supply', 'vi', 'zh', 'Container TEST-404040 về cảng ngày 12/04/2027 với 18 kiện.', '集装箱TEST-404040于12/04/2027到港，共18件。', ['TEST-404040', '12/04/2027']),
  one('en-vi-01', 'invoice', 'en', 'vi', 'Invoice QC-2041: 12 dinner plates PL-07 at $4.25, total $51.00.', 'Hoá đơn QC-2041: 12 đĩa ăn PL-07 giá $4,25, tổng $51,00.', ['QC-2041', 'PL-07']),
  one('en-vi-02', 'message', 'en', 'vi', 'Your refund of 690,000 VND for order SO-77120 was sent today.', 'Khoản hoàn 690.000 VND cho đơn SO-77120 đã được gửi hôm nay.', ['SO-77120']),
  one('en-vi-03', 'batch', 'en', 'vi', 'Hold batch RX-0099-B: 3 of 48 jars failed the seal check.', 'Giữ lại lô RX-0099-B: 3 trong 48 lọ không đạt kiểm tra niêm phong.', ['RX-0099-B']),
  one('en-vi-04', 'supply', 'en', 'vi', 'We can ship 1,200 units of SKU MUG-350-BLU by 15/05/2027.', 'Chúng tôi có thể giao 1.200 chiếc mã MUG-350-BLU trước 15/05/2027.', ['MUG-350-BLU', '15/05/2027']),
  one('en-vi-05', 'invoice', 'en', 'vi', 'A 2.5% discount applies if invoice AR-3300 is paid within 10 days.', 'Giảm 2,5% nếu hoá đơn AR-3300 được thanh toán trong 10 ngày.', ['AR-3300']),
  one('en-zh-01', 'supply', 'en', 'zh', 'Please quote for 2,000 zips, SKU ZIP-YK-20, in USD.', '请为2,000条拉链（SKU ZIP-YK-20）用USD报价。', ['ZIP-YK-20', 'USD']),
  one('en-zh-02', 'invoice', 'en', 'zh', 'The deposit is 30%, that is $3,615.00 of $12,050.00 on PO-6107.', '定金为30%，即PO-6107总额$12,050.00中的$3,615.00。', ['PO-6107']),
  one('en-zh-03', 'message', 'en', 'zh', 'Parcel TRK-001-884 is at the customs office, please send form C-12.', '包裹TRK-001-884在海关，请寄送表格C-12。', ['TRK-001-884', 'C-12']),
  one('en-zh-04', 'batch', 'en', 'zh', 'Lot GLZ-77 fired at 1240 degrees, 9 pieces cracked.', '批次GLZ-77在1240度烧制，9件开裂。', ['GLZ-77']),
  one('en-zh-05', 'supply', 'en', 'zh', 'Pack 6 per box, 48 boxes per pallet, label CTN-A48.', '每盒装6件，每托盘48盒，标签CTN-A48。', ['CTN-A48']),
  one('zh-vi-01', 'supply', 'zh', 'vi', '纸箱编号CTN-60B每个3.80元，起订量1000个。', 'Thùng giấy mã CTN-60B giá 3,80 CNY một chiếc, đặt tối thiểu 1.000 chiếc.', ['CTN-60B']),
  one('zh-vi-02', 'invoice', 'zh', 'vi', '发票FP-20270315金额为¥8,460.00，含税13%。', 'Hoá đơn FP-20270315 có số tiền ¥8.460,00, gồm thuế 13%.', ['FP-20270315']),
  one('zh-vi-03', 'batch', 'zh', 'vi', '批次ZC-5521的颜色与样品不同，请先不要裁剪。', 'Lô ZC-5521 khác màu với mẫu, xin đừng cắt vội.', ['ZC-5521']),
  one('zh-vi-04', 'message', 'zh', 'vi', '您好，您订的25套茶具TS-25今天发货。', 'Xin chào, 25 bộ trà TS-25 bạn đặt được gửi hôm nay.', ['TS-25']),
  one('zh-vi-05', 'supply', 'zh', 'vi', '样品费150元，下单后退还，合同号HT-0418。', 'Phí mẫu 150 CNY, hoàn lại khi đặt hàng, số hợp đồng HT-0418.', ['HT-0418']),
  one('zh-en-01', 'invoice', 'zh', 'en', '请支付发票INV-CN-9002的尾款¥23,750.50。', 'Please pay the balance of ¥23,750.50 on invoice INV-CN-9002.', ['INV-CN-9002']),
  one('zh-en-02', 'supply', 'zh', 'en', '型号LED-9W-E27库存还有3600只，交期7天。', 'Model LED-9W-E27 has 3,600 pieces in stock, lead time 7 days.', ['LED-9W-E27']),
  one('zh-en-03', 'batch', 'zh', 'en', '批号PH-2703A检验合格，数量540瓶。', 'Batch PH-2703A passed inspection, quantity 540 bottles.', ['PH-2703A']),
  one('zh-en-04', 'message', 'zh', 'en', '订单OD-31877少了2件，请补发。', 'Order OD-31877 is 2 pieces short, please send them.', ['OD-31877']),
  one('zh-en-05', 'supply', 'zh', 'en', '运费420美元，发往海防，柜号TEST-202020。', 'Freight is $420 to Hai Phong, container TEST-202020.', ['TEST-202020']),
])

// ---- what may not change

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A code stands alone: "PL-07" is not in "PL-070". Chinese has no blanks, so any letter but a Latin one may stand beside it. */
const code = (text) => new RegExp(`(?<![A-Za-z\\d]|[A-Za-z\\d]-)${escaped(text)}(?![A-Za-z\\d]|-[A-Za-z\\d])`, 'g')
/** One figure in one way: "4.440.000", "4,440,000" and "4440000" are the same, and "2,75" is 2.75. */
export function plainFigure(said) {
  const marks = said.match(/[.,]/g) ?? [], last = Math.max(said.lastIndexOf('.'), said.lastIndexOf(',')), digits = said.replace(/\D/g, '')
  const grouped = marks.length > 0 && new Set(marks).size === 1 && /^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(said), whole = !marks.length || grouped
  const [a, b] = whole ? [digits, ''] : [said.slice(0, last).replace(/\D/g, ''), said.slice(last + 1).replace(/0+$/, '')]
  return `${a.replace(/^0+(?=\d)/, '')}${b ? `.${b}` : ''}`
}
const MONEY = [['VND', /₫|\bVND\b|\bVNĐ\b/gi], ['USD', /\$|\bUSD\b|美元/g], ['CNY', /¥|\bCNY\b|\bRMB\b|元(?!素)/g]]
/** The figures and the money of a sentence, its codes left out first. */
export function countedIn(text, keep = []) {
  let rest = text.normalize('NFC'); for (const each of [...keep].sort((a, z) => z.length - a.length)) if (/\d/.test(each)) rest = rest.replace(code(each), ' ')
  const figures = (rest.match(/\d+(?:[.,]\d+)*/g) ?? []).map(plainFigure).sort(), bare = rest.replace(/美元/g, '$')
  return { figures, money: MONEY.filter(([, sign]) => bare.match(sign)).map(([name]) => name) }
}
const grams = (text) => { const plain = text.normalize('NFC').toLowerCase().replace(/\s+/g, ' '), all = new Map(); for (let n = 0; n + 2 <= plain.length; n++) all.set(plain.slice(n, n + 2), (all.get(plain.slice(n, n + 2)) ?? 0) + 1); return all }
/** How much of a person's translation came back, 0 to 1, by pairs of letters. */
function overlap(said, reference) { const a = grams(said), z = grams(reference); let both = 0, all = 0; for (const [pair, many] of a) both += Math.min(many, z.get(pair) ?? 0); for (const map of [a, z]) for (const many of map.values()) all += many; return all ? Math.round(2 * both / all * 1000) / 1000 : 0 }
/** Vietnamese without its marks is other words, Chinese without a Chinese letter none at all. */
const SPOKEN = { vi: (text) => /[ăâđêôơưĂÂĐÊÔƠƯ\u1ea0-\u1ef9]/.test(text.normalize('NFC')), zh: (text) => /\p{Script=Han}/u.test(text), en: (text) => /[a-z]{2}/i.test(text) && !/\p{Script=Han}|[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/u.test(text.normalize('NFC')) }
/** What went wrong with one answer; nothing when all came through. */
export function judge(item, said) {
  if (typeof said !== 'string' || !said.trim()) return ['empty']
  const text = said.normalize('NFC'), wrong = [], was = countedIn(item.text, item.keep), now = countedIn(text, item.keep), times = (where, each) => where.match(code(each))?.length ?? 0
  for (const each of item.keep) if (times(text, each) !== times(item.text, each)) wrong.push(`code:${each}`)
  if (was.figures.join(' ') !== now.figures.join(' ')) wrong.push(`figures:${was.figures.join(' ')}>${now.figures.join(' ')}`)
  if (was.money.join(' ') !== now.money.join(' ')) wrong.push(`money:${was.money.join(' ')}>${now.money.join(' ')}`)
  if (!SPOKEN[item.to](text)) wrong.push(`script:${item.to}`)
  return wrong
}

// ---- may a business use it

const ALLOWED = new Set(['apache-2.0', 'mit', 'bsd-2-clause', 'bsd-3-clause'])
/** What the page of the weights says, looked up on 2026-12-29. Some say something else of themselves; what is written here goes first. */
const KNOWN = [
  [/madlad-?400/, 'apache-2.0'], [/m2m-?100/, 'mit'], [/opus-mt-(?:vi-en|en-vi|en-zh|zh-vi)$/, 'apache-2.0'], [/opus-mt-zh-en$/, 'cc-by-4.0'],
  [/qwen2\.5[-:_]3b/, 'qwen-research'], [/qwen2\.5[-:_]72b/, 'qwen'], [/^(?:qwen\/)?qwen2\.5[-:_](?:0\.5b|1\.5b|7b|14b|32b)/, 'apache-2.0'], [/^(?:qwen\/)?qwen3[-:_](?:0\.6b|1\.7b|4b|8b|14b|32b|30b|235b)/, 'apache-2.0'],
  [/translate-?gemma/, 'gemma'], [/nllb/, 'cc-by-nc-4.0'], [/seamless|\bmms\b/, 'cc-by-nc-4.0'],
]
/** Its weights differ from pair to pair, so its name alone says nothing. */
const DECLARED = [/opus-?mt/]
export function licenceOf(model, licence) {
  const name = String(model ?? '').trim().toLowerCase(), said = String(licence ?? '').trim().toLowerCase().replace(/^apache(?: license)?[ -]?(?:v(?:ersion)? ?)?2(?:\.0)?$/, 'apache-2.0').replace(/^bsd$/, 'bsd-3-clause'), known = KNOWN.find(([is]) => is.test(name))?.[1]
  if (!name) return { ok: false, licence: said, why: 'It has no name.' }
  if (known && !ALLOWED.has(known)) return { ok: false, licence: known, why: `Its weights are under ${known}, whatever it says of itself.` }
  if (/\bnc\b|non-?commercial|research-?only|academic/.test(said)) return { ok: false, licence: said, why: 'Not for a business.' }
  const terms = said || known || ''
  if (!terms) return { ok: false, licence: '', why: DECLARED.some((is) => is.test(name)) ? 'Its licence differs from pair to pair: name the pair, or say the licence with --as.' : 'It names no licence.' }
  return ALLOWED.has(terms) ? { ok: true, licence: terms, why: '' } : { ok: false, licence: terms, why: `${terms} is not on the list (${[...ALLOWED].join(', ')}).` }
}

// ---- nothing leaves this machine

const LOCAL = /^(?:localhost|127(?:\.\d{1,3}){3}|::1|\[::1\])$/i
/** Shuts what Node opens while `work` runs. Every try is written down and refused; the engine cannot swallow it. */
export async function shutIn(work, { loopback = false } = {}) {
  const need = createRequire(import.meta.url), net = need('node:net'), dns = need('node:dns'), dgram = need('node:dgram'), child = need('node:child_process'), tried = [], undo = []
  const put = (on, name, make) => { const was = on[name]; if (typeof was !== 'function') return; on[name] = make(was); undo.push(() => { on[name] = was }) }
  const refuse = (what) => { tried.push(what); throw new Error(`Nothing leaves this machine: ${what}`) }, near = (host) => loopback && LOCAL.test(host)
  const hostOf = (args) => { const [first, second] = Array.isArray(args[0]) ? args[0] : args; if (first && typeof first === 'object') return first.path ? 'a pipe' : String(first.host ?? 'localhost'); return typeof first === 'string' && !/^\d+$/.test(first) ? 'a pipe' : typeof second === 'string' ? second : 'localhost' }
  put(net.Socket.prototype, 'connect', (was) => function connect(...args) { const host = hostOf(args); return near(host) ? was.apply(this, args) : refuse(`socket ${host}`) })
  put(globalThis, 'fetch', (was) => async (to, how) => { const host = new URL(typeof to === 'string' || to instanceof URL ? to : to.url).hostname; return near(host) ? was(to, { ...how, redirect: 'error' }) : refuse(`fetch ${host}`) })
  for (const name of ['lookup', 'resolve', 'resolve4', 'resolve6']) { put(dns, name, (was) => (host, ...rest) => (near(host) ? was(host, ...rest) : refuse(`name ${host}`))); put(dns.promises, name, (was) => async (host, ...rest) => (near(host) ? was(host, ...rest) : refuse(`name ${host}`))) }
  put(dgram.Socket.prototype, 'send', () => () => refuse('datagram')); put(dgram.Socket.prototype, 'connect', () => () => refuse('datagram'))
  for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) put(child, name, () => () => refuse(`program ${name}`))
  syncBuiltinESMExports()
  try { return { value: await work(), tried } } finally { for (const back of undo.reverse()) back(); syncBuiltinESMExports() }
}

// ---- a run

const REFERENCE = { model: 'reference', licence: 'mit', reference: true, translate: ({ text }) => CORPUS.find((each) => each.text === text).reference }
const round = (n) => Math.round(n * 1000) / 1000, hash = (text) => createHash('sha256').update(text).digest('hex')
export async function bench(engine, { corpus = CORPUS, loopback = false } = {}) {
  const licence = licenceOf(engine?.model, engine?.licence), rows = []; let tried = []
  // Weights nobody may use are not run at all.
  if (licence.ok && typeof engine.translate === 'function') ({ tried } = await shutIn(async () => {
    for (const { reference, ...item } of corpus) {
      let said, late; try { said = await Promise.race([engine.translate({ text: item.text, from: item.from, to: item.to }), new Promise((_, no) => { late = setTimeout(() => no(new Error('late')), WAIT) })]) } catch { said = undefined } finally { clearTimeout(late) }
      const wrong = judge(item, said); rows.push({ id: item.id, kind: item.kind, pair: `${item.from}-${item.to}`, ok: !wrong.length, wrong, overlap: typeof said === 'string' ? overlap(said, reference) : 0, answer: hash(typeof said === 'string' ? said.normalize('NFC') : '') })
    }
  }, { loopback }))
  const share = (is) => (rows.length ? round(rows.filter(is).length / rows.length) : 0), without = (what) => (row) => !row.wrong.some((each) => each === 'empty' || each.startsWith(what))
  const scores = { codes: share(without('code')), figures: share(without('figures')), money: share(without('money')), script: share(without('script')), overlap: rows.length ? round(rows.reduce((sum, row) => sum + row.overlap, 0) / rows.length) : 0 }
  const ok = licence.ok && rows.length === corpus.length && rows.length > 0 && !tried.length && rows.every((row) => row.ok)
  return { schema: SCHEMA, ok, model: String(engine?.model ?? ''), ...(engine?.reference ? { note: 'The corpus against its own reference. No model was measured.' } : {}), licence, egress: { ok: !tried.length, bytes: 0, tried, loopback }, corpus: { cases: corpus.length, sha256: hash(JSON.stringify(corpus)) }, scores, rows }
}

/** Every fault here has to turn the bench red, for the reason it was planted for. */
export async function selfTest() {
  const spoil = (change) => ({ ...REFERENCE, translate: (asked) => change(REFERENCE.translate(asked), asked) }), first = (row, what) => row.wrong.some((each) => each.startsWith(what)), checks = []
  const check = async (name, engine, caught) => { const got = await bench(engine); checks.push({ name, caught: !got.ok && caught(got) }) }
  const clean = await bench(REFERENCE); checks.push({ name: 'the reference passes', caught: clean.ok })
  await check('an amount with one figure changed', spoil((said) => said.replace('4,440,000', '4,440,008')), (got) => got.rows.filter((row) => !row.ok).length === 1 && first(got.rows[0], 'figures'))
  await check('an amount ten times too large', spoil((said) => said.replace('$51,00', '$510,00')), (got) => got.rows.some((row) => row.id === 'en-vi-01' && first(row, 'figures')))
  await check('a code with one letter changed', spoil((said) => said.replace('MUG-350-BLU', 'MUG-350-BLV')), (got) => got.rows.some((row) => row.id === 'en-vi-04' && first(row, 'code')))
  await check('a code that grew', spoil((said) => said.replace('PL-07', 'PL-070')), (got) => got.rows.some((row) => row.id === 'en-vi-01' && first(row, 'code')))
  await check('dollars that became yuan', spoil((said) => said.replace('$420', '¥420')), (got) => got.rows.some((row) => row.id === 'zh-en-05' && first(row, 'money')))
  await check('Vietnamese without its marks', spoil((said, { to }) => (to === 'vi' ? said.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D') : said)), (got) => got.scores.script < 1)
  await check('a sentence handed back as it came', { ...REFERENCE, translate: ({ text }) => text }, (got) => got.scores.script < .5)
  await check('an engine that says nothing', { ...REFERENCE, translate: () => '' }, (got) => got.rows.every((row) => first(row, 'empty')))
  await check('weights not for a business', { ...REFERENCE, model: 'NLLB-200-distilled-600M', licence: 'apache-2.0' }, (got) => !got.licence.ok && !got.rows.length)
  await check('a licence nobody knows', { ...REFERENCE, model: 'my-model', licence: 'custom' }, (got) => !got.licence.ok && !got.rows.length)
  await check('a call to a cloud, even one that is swallowed', { ...REFERENCE, translate: async (asked) => { try { await fetch('https://translate.example/v1') } catch { /* as if nothing was */ } return REFERENCE.translate(asked) } }, (got) => !got.egress.ok && got.rows.every((row) => row.ok))
  return { schema: `${SCHEMA}+self-test`, ok: checks.every((each) => each.caught), checks }
}

// ---- a model behind a door of this machine

/** The app's own translator on that door, so what is measured is what people get. Its address is checked before anything is asked. */
async function behind(endpoint, named, licence) {
  const at = ['../workspace/src/translate/index.ts', '../../../src/translate/index.ts'].map((each) => new URL(each, import.meta.url)).find((each) => existsSync(each)); if (!at) throw new Error('This app has no translate module.')
  const { addressOf, modelsAt, translator } = await import(at.href); addressOf(endpoint ?? '')
  const model = named || (await shutIn(() => modelsAt(endpoint), { loopback: true })).value[0]; if (!model) throw new Error('No model waits behind that door. Name it with --model.')
  const may = licenceOf(model, licence); if (!may.ok) throw new Error(`${model}: ${may.why}`)
  return translator({ endpoint, model, licence: may.licence })
}

// ---- the command

export async function main(args) {
  const valueOf = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1] ?? '' }, json = args.includes('--json'), known = new Set(['--json', '--self-test', '--engine', '--licence', '--as', '--loopback', '--endpoint', '--model', '--help'])
  const odd = args.find((each, n) => !known.has(each) && !['--engine', '--licence', '--as', '--endpoint', '--model'].includes(args[n - 1])); if (odd || args.includes('--help')) { console.log('bench-translator.mjs [--engine <file.mjs>] [--loopback] [--json] | --endpoint <http://127.0.0.1:port> [--model <name>] [--as <licence>] [--json] | --licence <model> [--as <licence>] | --self-test [--json]'); return odd ? 2 : 0 }
  if (args.includes('--self-test')) { const got = await selfTest(); console.log(json ? JSON.stringify(got, null, 2) : [...got.checks.map((each) => `${each.caught ? 'ok  ' : 'MISS'} ${each.name}`), got.ok ? 'PASS every planted fault was caught' : 'FAIL a planted fault went through'].join('\n')); return got.ok ? 0 : 1 }
  if (args.includes('--licence')) { const got = licenceOf(valueOf('--licence'), valueOf('--as')); console.log(json ? JSON.stringify(got, null, 2) : got.ok ? `yes: ${got.licence}` : `no: ${got.why}`); return got.ok ? 0 : 1 }
  let engine = REFERENCE
  if (args.includes('--engine')) {
    const path = valueOf('--engine'); if (!path) { console.error('Which engine? --engine <file.mjs>'); return 2 }
    try { const got = await shutIn(() => import(pathToFileURL(resolve(path)).href), { loopback: args.includes('--loopback') }); if (got.tried.length) { console.error(`It called outside while it was opened: ${got.tried.join(', ')}`); return 1 } engine = got.value.default } catch (error) { console.error(`That engine does not open: ${error.message}`); return 2 }
  }
  if (args.includes('--endpoint')) {
    if (args.includes('--engine')) { console.error('One of them: --engine or --endpoint'); return 2 }
    try { engine = await behind(valueOf('--endpoint'), valueOf('--model'), valueOf('--as')) } catch (error) { console.error(`Refused: ${error.message}`); return 1 }
  }
  const got = await bench(engine, { loopback: args.includes('--loopback') || args.includes('--endpoint') })
  if (json) console.log(JSON.stringify(got, null, 2))
  else console.log([`${got.model}: ${got.ok ? 'PASS' : 'FAIL'}`, got.note, `licence ${got.licence.ok ? got.licence.licence : `refused. ${got.licence.why}`}`, `outside ${got.egress.ok ? 'nothing' : got.egress.tried.join(', ')}`, `codes ${got.scores.codes}  figures ${got.scores.figures}  money ${got.scores.money}  script ${got.scores.script}  overlap ${got.scores.overlap}`, ...got.rows.filter((row) => !row.ok).map((row) => `  ${row.id} ${row.wrong.join(' ')}`)].filter(Boolean).join('\n'))
  return got.ok ? 0 : 1
}
// Not awaited here: an engine may import this file for its corpus, and would wait for it for ever.
if (import.meta.main) void main(process.argv.slice(2)).then((code) => { process.exitCode = code })
