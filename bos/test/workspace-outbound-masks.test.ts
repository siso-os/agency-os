// Outbound PII mask coverage & fail-closed allowlist guard for `/api/ask` and staff own-AI `/mcp`,
// plus v13 at-work USD-direct budget, daily per-person cap, Groq 429 fallback, plain Vietnamese errors, and tool trimming.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Bill, type Doc, type House, type Job, type Message, type Person, type Room, type Row, type Table, type Thread, type Turn } from '../workspace/src/base/model.ts'
import { MAY, type App } from '../workspace/src/apps/names.ts'
import { write as writeBlocks } from '../workspace/src/docs/door.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { OWN_AI_TOOL_DEFS } from '../workspace/src/hands/own-ai-tools.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { isOpenForAsk, OUTBOUND_CLOSED_KINDS, OUTBOUND_SPECIAL_VIEWS, OUTBOUND_TESTED_OPEN_KINDS } from '../workspace/src/masks/outbound.ts'
import { openAtWork, type RpcReply } from '../workspace/src/server/at-work.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Values } from '../workspace/src/server/vault.ts'

interface Step { status?: number; body?: unknown; headers?: Record<string, string> }
const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {}) })

async function startFake(steps: Step[]) {
  const queue = [...steps]
  const seen: { path: string; body: Record<string, unknown>; raw: string }[] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: Record<string, unknown> = {}
      try { body = JSON.parse(raw) as Record<string, unknown> } catch { /* ignore */ }
      seen.push({ path: req.url ?? '/', body, raw })
      const next = queue.shift() ?? { status: 200, body: oai('Xong.') }
      res.writeHead(next.status ?? 200, { 'content-type': 'application/json', ...(next.headers ?? {}) })
      res.end(JSON.stringify(next.body ?? {}))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as AddressInfo).port
  cleanups.push(() => new Promise<void>((done) => server.close(() => done())))
  return { url: `http://127.0.0.1:${port}`, seen }
}

const oai = (text: string, calls: { id: string; name: string; input: Record<string, unknown> }[] = [], tokens = { in: 500, out: 100 }) => ({
  id: 'c1',
  choices: [{
    finish_reason: calls.length ? 'tool_calls' : 'stop',
    message: {
      role: 'assistant',
      content: text,
      ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input) } })) } : {}),
    },
  }],
  usage: { prompt_tokens: tokens.in, completion_tokens: tokens.out },
})

const NOW = Date.parse('2027-01-01T02:00:00Z') // 09:00 VN

const GOODS_TABLE: Table = {
  id: 'goods', name: 'Sản phẩm', one: 'món', order: 1,
  sell: { price: 'price', code: 'sku', words: 'note' },
  stock: { cost: 'cost' },
  views: [{ id: 'v1', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
  fields: [
    { id: 'name', name: 'Tên hàng', type: 'text' },
    { id: 'sku', name: 'Mã hàng', type: 'text' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
    { id: 'note', name: 'Ghi chú', type: 'text' },
  ],
} as unknown as Table

const PEOPLE_TABLE: Table = {
  id: 'custs', name: 'Khách hàng', one: 'khách', order: 2,
  views: [{ id: 'v2', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
  fields: [
    { id: 'name', name: 'Họ tên', type: 'text' },
    { id: 'phone', name: 'Điện thoại', type: 'phone' },
    { id: 'email', name: 'Email', type: 'email' },
    { id: 'addr', name: 'Địa chỉ', type: 'text' },
  ],
} as unknown as Table

// Synthetic Vietnamese PII tokens (completely invented for testing only)
const PII = {
  knownCustName: 'Nguyễn Minh Khôi',
  knownCustPhone: '0901234567',
  knownCustEmail: 'minhkhoi.test@example.invalid',
  knownCustAddr: '45 Lê Lợi, Quận 1, TP.HCM',
  unlistedNameA: 'Phạm Thị Thu Thảo',
  unlistedNameB: 'Trần Hoàng Bảo Nam',
  unlistedNameC: 'Lê Đức Kiên',
  unlistedPhone: '0987654321',
  unlistedEmail: 'unlisted.test@example.invalid',
  unlistedStreet: '128 Nguyễn Trãi',
  bareCityHaNoi: 'Hà Nội',
  bareCityDaNang: 'Đà Nẵng',
  bareCityHue: 'Huế',
  bareCityHcm: 'TP.HCM',
  staffName: 'Vũ Quốc Khánh',
  staffPhone: '0912345678',
  staffEmail: 'khanh.staff@example.invalid',
  supplierName: 'Công ty Gốm Gia Bảo',
  buyerToName: 'Đặng Ngọc Ánh',
  buyerToPhone: '0933445566',
  buyerPlace: '89 Cầu Giấy, Hà Nội',
}

async function makeFixture(steps: Step[], extra: { housePart?: Partial<House>; key?: string; model?: string } = {}) {
  const fake = await startFake(steps)
  const folder = mkdtempSync(join(tmpdir(), 'outbound-masks-'))
  cleanups.push(async () => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder)
  cleanups.push(() => keep.close())

  const owner: Person = { id: 'owner1', name: 'Chủ Shop', role: 'CEO', team: 'Quản trị', email: 'owner@example.invalid', phone: '0909000111', access: 'owner' }
  const staff: Person = { id: 'staff1', name: PII.staffName, role: 'Bán hàng', team: 'Kinh doanh', email: PII.staffEmail, phone: PII.staffPhone, access: 'member', about: `Liên hệ ở ${PII.bareCityHaNoi}` }
  const deputy: Person = { id: 'dep1', name: 'Hoàng Gia Huy', role: 'Phó', team: 'Quản trị', email: 'deputy@example.invalid', phone: '0902000222', access: 'member', roles: ['deputy'] }

  const custRow: Row = {
    id: 'c-row-1', table: 'custs', by: 'owner1', at: NOW,
    values: { name: PII.knownCustName, phone: PII.knownCustPhone, email: PII.knownCustEmail, addr: PII.knownCustAddr },
  } as unknown as Row
  const goodRow: Row = {
    id: 'g-row-1', table: 'goods', by: 'owner1', at: NOW, order: 1,
    values: { name: 'Ấm trà gốm Bát Tràng', sku: 'AT-001', price: 250000, cost: 120000, note: `Giao cho ${PII.unlistedNameA} tại ${PII.unlistedStreet}, ${PII.bareCityHaNoi}, sđt ${PII.unlistedPhone}, email ${PII.unlistedEmail}` },
  } as unknown as Row

  const billIn: Bill = {
    id: 'bill-in', way: 'in', number: 'HD-100', who: PII.unlistedNameB, currency: 'VND', tax: '10',
    state: 'sent', sent: '2026-12-30', due: '2027-01-10',
    lines: [{ words: 'Ấm trà gốm', count: 2, price: 250000 }],
    note: `Khách ${PII.unlistedNameA}, giao ${PII.unlistedStreet}, ${PII.bareCityHaNoi}, sđt ${PII.unlistedPhone}, email ${PII.unlistedEmail}`,
    by: 'owner1', at: NOW,
  } as unknown as Bill
  const billOut: Bill = {
    id: 'bill-out', way: 'out', number: 'NCC-200', who: PII.supplierName, currency: 'VND', tax: '0',
    state: 'sent', sent: '2026-12-28', due: '2027-01-05',
    lines: [{ words: 'Lô ấm trà', count: 5, price: 120000 }],
    note: `Người liên hệ ${PII.unlistedNameC} ở ${PII.bareCityDaNang}`,
    by: 'owner1', at: NOW,
  } as unknown as Bill

  const order: Record<string, unknown> = {
    id: 'ord-1', number: 'DH-300', who: PII.unlistedNameB, currency: 'VND', state: 'new', steps: [],
    lines: [{ id: 'l1', words: 'Ấm trà gốm', count: 1, price: 250000, tax: '10' }],
    place: PII.buyerPlace,
    to: { name: PII.buyerToName, phone: PII.buyerToPhone },
    placed: { name: PII.unlistedNameA, phone: PII.unlistedPhone, to: `99 Trần Phú, ${PII.bareCityHue}`, how: 'ship', pay: 'cod' },
    note: `Ghi chú đơn: gọi ${PII.unlistedNameC} tại ${PII.bareCityHcm}`,
    by: 'owner1', at: NOW,
  }

  // Real block-array doc.body via docs/door.ts write()
  const doc: Doc = {
    id: 'doc-1', parent: null, order: 1, title: 'Sổ tay giao hàng', by: 'owner1', at: NOW, made: NOW,
    body: writeBlocks(`# Quy trình\nGiao hàng cho ${PII.unlistedNameA} tại ${PII.unlistedStreet}, ${PII.bareCityHaNoi}\n- SĐT: ${PII.unlistedPhone}\n- Email: ${PII.unlistedEmail}\n- Thành phố khác: ${PII.bareCityDaNang}, ${PII.bareCityHue}, ${PII.bareCityHcm}`),
  }

  const room: Room = { id: 'room-1', kind: 'room', name: 'Giao nhận', about: `Liên hệ ${PII.unlistedNameC} ở ${PII.bareCityHaNoi}`, people: ['owner1', 'staff1'], by: 'owner1', at: NOW } as unknown as Room
  const msg: Message = { id: 'msg-1', room: 'room-1', by: 'staff1', at: NOW, words: `Đã gọi ${PII.unlistedNameA}, ${PII.unlistedPhone}, giao ${PII.unlistedStreet}, ${PII.bareCityHaNoi}`, marks: {} } as unknown as Message

  const thread: Thread = { id: 'thr-1', wire: 'whatsapp', who: { name: PII.unlistedNameB, phone: PII.unlistedPhone }, state: 'open', by: 'owner1', at: NOW, since: NOW } as unknown as Thread
  const turn: Turn = { id: 'turn-1', thread: 'thr-1', way: 'in', by: 'customer', at: NOW, words: `Tôi là ${PII.unlistedNameC}, email ${PII.unlistedEmail}, ở ${PII.unlistedStreet}, ${PII.bareCityHue}` } as unknown as Turn

  const job: Job = {
    id: 'job-1', title: `Kiểm tra giao cho ${PII.unlistedNameA}`, agent: 'owner1', by: 'owner1', state: 'waiting', at: NOW,
    steps: [], lines: [{ by: 'staff1', at: NOW, words: `Gọi ${PII.unlistedNameB} (${PII.unlistedPhone}) ở ${PII.bareCityDaNang}` }],
  } as unknown as Job

  const start = bare({
    name: 'Gốm Test', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh',
    ai: {
      mostUsd: 100,
      dailyQuestions: 30,
      fallbackModel: 'openai/gpt-oss-20b',
      prices: {
        'openai/gpt-oss-120b': { input: 0.15, output: 0.6 },
        'openai/gpt-oss-20b': { input: 0.075, output: 0.3 },
      },
    },
    ...extra.housePart,
  }, owner) as Record<string, unknown>

  const box = new Box(memorySource(), {
    ...start,
    person: [owner, staff, deputy],
    table: [GOODS_TABLE, PEOPLE_TABLE],
    row: [custRow, goodRow],
    bill: [billIn, billOut],
    order: [order],
    doc: [doc],
    room: [room],
    message: [msg],
    thread: [thread],
    turn: [turn],
    job: [job],
    day: [{ id: 'day-1', title: `Gặp ${PII.unlistedNameA}`, place: `${PII.unlistedStreet}, ${PII.bareCityHaNoi}`, about: `SĐT ${PII.unlistedPhone}`, start: NOW, end: NOW + 3600_000, people: ['owner1'], all: false, by: 'owner1', at: NOW }],
    list: [{ id: 'list-1', name: `Checklist ${PII.bareCityHaNoi}`, who: ['owner1'], steps: [{ id: 's1', words: `Gọi ${PII.unlistedNameB}`, ask: 'tick' }], by: 'owner1', at: NOW }],
    round: [],
    deed: [],
    card: [],
    goal: [],
    panel: [],
    screen: [],
    rule: [],
    score: [],
    digest: [],
    alarm: [],
    quest: [],
    file: [],
    duty: [],
    offer: [],
    visit: [{ id: 'vis-1', name: PII.unlistedNameA, phone: PII.unlistedPhone, state: 'asked', at: NOW }],
    site: [],
    slip: [],
    make: [],
    drawer: [],
    rate: [],
    pair: [],
    supply: [],
    stock: [],
    goods: [{ id: 'g-row-1', row: 'g-row-1', sku: 'AT-001', name: 'Ấm trà gốm', description: `Mô tả nội bộ: ${PII.unlistedNameA} ${PII.unlistedPhone} ${PII.unlistedEmail} ${PII.bareCityHaNoi}`, specs: { note: `${PII.unlistedStreet}, ${PII.bareCityDaNang}` }, sellingNotes: [{ kind: 'usp', text: `Khách ${PII.knownCustName} thích mẫu này tại ${PII.bareCityHue}` }], cost: 120000 }],
  } as never)
  box.me = 'owner1'

  const models = await openDoor({ keep, box, now: () => NOW })
  const vault = {
    get: async (id: string): Promise<Values | null> => (
      id === 'ai-custom'
        ? { address: `${fake.url}/v1`, key: extra.key ?? 'sk-fake-groq-test', protocol: 'openai', model: extra.model ?? 'openai/gpt-oss-120b' }
        : null
    ),
  }
  let askDepth = 0
  const readRpc = async (who: string, _hushed: boolean, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> => {
    const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const { request: plain, lost, told } = await models.agent(who, req, true)
    if (lost) return (await lost.json()) as RpcReply
    const prev = box.me
    box.me = who
    askDepth += 1
    box.app = { id: 'ask', name: 'Ask', may: MAY.read, reads: true }
    let res: Response
    try { res = await hands(plain, who, box) } finally { box.me = prev; askDepth -= 1; if (!askDepth) box.app = undefined }
    return (await (await told(res)).json()) as RpcReply
  }
  const atwork = openAtWork({
    box, keep, vault, models,
    rpc: async () => ({ error: { code: -32601, message: 'unused' } }),
    readRpc,
    seatOf: async () => box,
    guardAddress: async () => true,
    now: () => NOW,
    sleep: async () => {},
  })
  return { box, keep, models, fake, readRpc, atwork }
}

const MUST_NOT_LEAK = Object.values(PII)

describe('fail-closed outbound allowlist & PII mask capture', () => {
  it('every openIt case and workspace Kind is registered in OUTBOUND_TESTED_OPEN_KINDS or OUTBOUND_CLOSED_KINDS', () => {
    const toolsSrc = readFileSync(new URL('../workspace/src/hands/tools.ts', import.meta.url), 'utf8')
    const start = toolsSrc.indexOf('function openIt(')
    const end = toolsSrc.indexOf('\nfunction rows(', start)
    const cases = [...new Set([...toolsSrc.slice(start, end).matchAll(/case '([^']+)'/g)].map((m) => m[1]!))]
    const unregisteredCases = cases.filter((c) => !OUTBOUND_TESTED_OPEN_KINDS.has(c))
    expect(unregisteredCases, `openIt cases missing outbound tests: ${unregisteredCases.join(', ')}`).toEqual([])

    const unregisteredKinds = KINDS.filter((k) => !OUTBOUND_TESTED_OPEN_KINDS.has(k) && !OUTBOUND_CLOSED_KINDS.has(k))
    expect(unregisteredKinds, `workspace Kinds missing from outbound registry: ${unregisteredKinds.join(', ')}`).toEqual([])

    const overlap = [...OUTBOUND_TESTED_OPEN_KINDS].filter((k) => OUTBOUND_CLOSED_KINDS.has(k))
    expect(overlap).toEqual([])
  })

  it('refuses closed record kinds on the ask door', async () => {
    const { readRpc } = await makeFixture([])
    for (const kind of ['house', 'login', 'payment', 'buyer', 'wage', 'rate', 'supply', 'payrun', 'remark', 'notice']) {
      expect(isOpenForAsk(kind)).toBe(false)
      const reply = await readRpc('owner1', false, 'tools/call', { name: 'open', arguments: { what: `${kind}/abc` } })
      const text = reply.result?.content?.[0]?.text ?? ''
      expect(reply.result?.isError, `closed kind ${kind} must error`).toBe(true)
      expect(text).toContain('closed to the assistant')
    }
    expect(OUTBOUND_SPECIAL_VIEWS.size).toBeGreaterThanOrEqual(5)
  })

  it('captures zero leaked PII across open(bill in/out, order, doc block-array, room, thread, job, person, row, day, list, visit), find, and look', async () => {
    const calls = [
      { id: 't1', name: 'look', input: {} },
      { id: 't2', name: 'find', input: { words: 'ấm' } },
      { id: 't3', name: 'open', input: { what: 'row/c-row-1' } },
      { id: 't4', name: 'open', input: { what: 'row/g-row-1' } },
      { id: 't5', name: 'open', input: { what: 'bill/bill-in' } },
      { id: 't6', name: 'open', input: { what: 'bill/bill-out' } },
      { id: 't7', name: 'open', input: { what: 'order/ord-1' } },
      { id: 't8', name: 'open', input: { what: 'doc/doc-1' } },
      { id: 't9', name: 'open', input: { what: 'room/room-1' } },
      { id: 't10', name: 'open', input: { what: 'thread/thr-1' } },
      { id: 't11', name: 'open', input: { what: 'job/job-1' } },
      { id: 't12', name: 'open', input: { what: 'person/staff1' } },
      { id: 't13', name: 'open', input: { what: 'day/day-1' } },
      { id: 't14', name: 'open', input: { what: 'list/list-1' } },
      { id: 't15', name: 'open', input: { what: 'visit/vis-1' } },
      { id: 't16', name: 'open', input: { what: 'table/custs' } },
    ]
    const { fake, atwork } = await makeFixture([
      { body: oai('', calls) },
      { body: oai('Đã kiểm tra xong.') },
    ])
    const res = await atwork.askBusiness('owner1', 'Tổng hợp đơn hàng, hoá đơn, tài liệu, phòng chat, khách hàng')
    expect(res?.answer).toBe('Đã kiểm tra xong.')
    expect(fake.seen.length).toBeGreaterThanOrEqual(2)

    const leaks: string[] = []
    for (const [idx, req] of fake.seen.entries()) {
      for (const secret of MUST_NOT_LEAK) {
        if (req.raw.includes(secret)) leaks.push(`req#${idx}:${secret}`)
      }
    }
    expect(leaks).toEqual([])
  })

  it('masks PII and hides cost on staff own-AI /mcp read tools', async () => {
    const { box, models } = await makeFixture([], {
      housePart: {
        ownAi: { on: true, deputyRoles: ['deputy'], contentRoles: [] } as never,
      },
    })
    const app: App = { id: 'own-ai-1', name: 'Deputy AI', may: MAY.read, reads: true, ownAi: true } as unknown as App
    const readTools = OWN_AI_TOOL_DEFS.filter((t) => !t.writes)
    expect(readTools.length).toBeGreaterThan(5)

    const leaks: string[] = []
    let sawRealProduct = false
    for (const tool of readTools) {
      const args = tool.name === 'product.search' || tool.name === 'stock.find'
        ? { query: 'ấm' }
        : tool.name === 'supplier_match.compare'
          ? { seller: 'sup1', code: 'C1', sku: 'AT-001' }
          : (tool.name.includes('sku') || tool.name.startsWith('product.') || tool.name === 'know.selling_notes' || tool.name === 'stock.alternatives')
            ? { sku: 'AT-001' }
            : {}
      const req = new Request('http://local/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool.name, arguments: args } }),
      })
      const { request: plain, lost, told } = await models.agent('dep1', req, true)
      if (lost) continue
      const prev = box.me, prevApp = box.app
      box.me = 'dep1'
      box.app = app
      let out: Response
      try { out = await told(await hands(plain, 'dep1', box)) } finally { box.me = prev; box.app = prevApp }
      const raw = await out.text()
      if (raw.includes('AT-001') || raw.includes('Ấm trà')) sawRealProduct = true
      for (const secret of MUST_NOT_LEAK) {
        if (raw.includes(secret)) leaks.push(`${tool.name}:${secret}`)
      }
      if (/\b120000\b/.test(raw)) leaks.push(`${tool.name}:cost`)
    }
    expect(sawRealProduct).toBe(true)
    expect(leaks).toEqual([])
  })
})

describe('v13 at-work USD caps, daily limits, fallback, plain Vietnamese errors, and tool trimming', () => {
  it('answers on VND house without FX rate, counts usdTotalMicros, and trims stock-only tool list to 3 tools', async () => {
    const { box, fake, atwork } = await makeFixture([{ body: oai('Còn 12 ấm.', [], { in: 1000, out: 100 }) }])
    expect(await atwork.canAsk()).toBe(true)
    const res = await atwork.askBusiness('owner1', 'Tồn kho ấm trà còn bao nhiêu?')
    expect(res?.answer).toBe('Còn 12 ấm.')
    const tools = (fake.seen[0]?.body.tools ?? []) as { function: { name: string } }[]
    expect(tools.map((t) => t.function.name).sort()).toEqual(['find', 'rows', 'sku'])
    const uses = box.one('house', 'house')?.ai?.uses ?? []
    expect(uses[0]?.usdTotalMicros).toBe(1000 * 0.15 + 100 * 0.6)
    expect(box.all('rate')).toHaveLength(0)
  })

  it('enforces $1/mo mostUsd cap and returns plain Vietnamese when exhausted', async () => {
    const { box, fake, atwork } = await makeFixture([{ body: oai('Không nên gọi.') }], {
      housePart: {
        ai: {
          mostUsd: 100,
          prices: { 'openai/gpt-oss-120b': { input: 0.15, output: 0.6 } },
          uses: [{ id: '2027-01:helper', month: '2027-01', kind: 'helper', cents: 0, micros: 0, usdTotalMicros: 1_000_000, many: 10 }],
        },
      },
    })
    expect(await atwork.canAsk()).toBe(false)
    const res = await atwork.askBusiness('owner1', 'Hôm nay bán được gì?')
    expect(fake.seen).toHaveLength(0)
    expect(res?.answer).toContain('Hạn mức chi')
    expect(box.one('house', 'house')?.ai?.uses?.length).toBe(1)
  })

  it('enforces 30 questions per person per day', async () => {
    const steps = Array.from({ length: 32 }, () => ({ body: oai('OK') }))
    const { fake, atwork } = await makeFixture(steps, { housePart: { ai: { mostUsd: 100, dailyQuestions: 2, prices: { 'openai/gpt-oss-120b': { input: 0.15, output: 0.6 } } } } })
    expect((await atwork.askBusiness('owner1', 'Hỏi 1'))?.answer).toBe('OK')
    expect((await atwork.askBusiness('owner1', 'Hỏi 2'))?.answer).toBe('OK')
    const third = await atwork.askBusiness('owner1', 'Hỏi 3')
    expect(third?.answer).toContain('đủ 2 câu')
    expect(fake.seen).toHaveLength(2)
    expect((await atwork.askBusiness('staff1', 'Hỏi khác'))?.answer).toBe('OK')
  })

  it('retries once on fallbackModel for 429 minute-rate, then returns plain Vietnamese', async () => {
    const { fake, atwork } = await makeFixture([
      { status: 429, body: { error: { message: 'Rate limit reached on tokens per minute (TPM)' } } },
      { body: oai('Trả lời từ 20b.') },
    ])
    const res = await atwork.askBusiness('owner1', 'Tồn kho hôm nay?')
    expect(res?.answer).toBe('Trả lời từ 20b.')
    expect(fake.seen.map((s) => s.body.model)).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b'])

    const busy = await makeFixture([
      { status: 429, body: { error: { message: 'Rate limit reached on tokens per minute (TPM)' } } },
      { status: 429, body: { error: { message: 'Rate limit reached on tokens per minute (TPM)' } } },
    ])
    const resBusy = await busy.atwork.askBusiness('owner1', 'Tồn kho hôm nay?')
    expect(resBusy?.answer).toContain('thử lại sau một phút')
    expect(resBusy?.answer).not.toMatch(/rate limit|tpm|429/i)
  })

  it('returns plain Vietnamese and sets canAsk false for billing, day-rate, and auth failures', async () => {
    const billing = await makeFixture([{ status: 400, body: { error: { message: 'Your credit balance is too low to access the Anthropic API.' } } }])
    const rBill = await billing.atwork.askBusiness('owner1', 'Kiểm tra?')
    expect(rBill?.answer).toContain('hết hạn mức thanh toán')
    expect(rBill?.answer).not.toMatch(/anthropic|credit|400/i)
    expect(await billing.atwork.canAsk()).toBe(false)

    const day = await makeFixture([{ status: 429, body: { error: { message: 'Rate limit reached on requests per day (RPD): Limit 100, Used 100' } } }])
    const rDay = await day.atwork.askBusiness('owner1', 'Kiểm tra?')
    expect(rDay?.answer).toContain('hết lượt hỏi trong hôm nay')
    expect(rDay?.answer).not.toMatch(/rpd|rate limit|429/i)
    expect(await day.atwork.canAsk()).toBe(false)

    const auth = await makeFixture([{ status: 401, body: { error: { message: 'Invalid API key provided' } } }])
    const rAuth = await auth.atwork.askBusiness('owner1', 'Kiểm tra?')
    expect(rAuth?.answer).toContain('chưa được kết nối')
    expect(rAuth?.answer).not.toMatch(/api key|401/i)
    expect(await auth.atwork.canAsk()).toBe(false)
  })

  it('masks known customer names containing parentheses and a Vietnamese city whole without leaking the prefix', async () => {
    const { box, readRpc } = await makeFixture([])
    box.put('row', { id: 'c-paren-city', table: 'custs', order: 2, by: 'owner1', at: NOW, values: { name: 'Cửa hàng Nhật Minh (Hà Nội)', phone: '0909888777', addr: '12 Hàng Bài, Hà Nội' } } as never)
    box.put('bill', { id: 'bill-paren', number: 'HD-900', way: 'in', who: 'Cửa hàng Nhật Minh (Hà Nội)', note: 'Giao về Hà Nội, liên hệ Cửa hàng Nhật Minh (Hà Nội)', date: '2026-12-30', currency: 'VND', state: 'sent', lines: [{ id: 'l1', what: 'Ấm', many: 1, each: 100000, tax: '0' }], steps: [] } as never)
    const reply = await readRpc('owner1', false, 'tools/call', { name: 'open', arguments: { what: 'bill/bill-paren' } })
    const text = reply.result?.content?.[0]?.text ?? ''
    expect(text).not.toContain('Nhật Minh')
    expect(text).not.toContain('Cửa hàng Nhật Minh')
    expect(text).not.toContain('Hà Nội')
    expect(text).toMatch(/\[NAME_[2-9A-HJKMNP-TV-Z]{4}\]/)
    expect(text).toMatch(/\[PLACE_[2-9A-HJKMNP-TV-Z]{4}\]/)
  })
})

describe('v13c totals tool, mid-loop 120b->20b fallback, and marketing-only own-AI', () => {
  it('computes accurate sales, comparisons, breakdowns, debts, top debtors and reorder with zero names to the model', async () => {
    const { box, readRpc, fake, atwork } = await makeFixture([
      { body: oai('', [{ id: 'c1', name: 'totals', input: { period: 'month', compare: 'prev', by: 'seller' } }]) },
      { body: oai('Doanh thu tháng này 0 đ; tháng trước person/staff1 bán được 500.000 đ.') },
    ])
    box.put('bill', { id: 'b-dec-1', way: 'in', number: 'HD-DEC-1', who: PII.knownCustName, row: 'c-row-1', seller: 'staff1', currency: 'VND', tax: '0', state: 'paid', sent: '2026-12-20', due: '2026-12-20', lines: [{ id: 'l1', stock: 'g-row-1', words: 'Ấm trà gốm', count: 2, price: 250000 }], by: 'owner1', at: NOW } as never)
    box.put('bill', { id: 'b-jan-1', way: 'in', number: 'HD-JAN-1', who: PII.unlistedNameB, row: 'c-row-1', currency: 'VND', tax: '0', state: 'sent', sent: '2027-01-01', due: '2027-01-10', lines: [{ id: 'l2', stock: 'g-row-1', words: 'Ấm trà gốm', count: 1, price: 250000 }], by: 'owner1', at: NOW } as never)

    const salesRes = await readRpc('owner1', false, 'tools/call', { name: 'totals', arguments: { period: 'month', compare: 'last_month', by: 'seller' } })
    const salesRaw = salesRes.result?.content?.[0]?.text ?? ''
    const sales = JSON.parse(salesRaw)
    expect(sales.sales.money).toBe(250000)
    expect(sales.sales.count).toBe(1)
    expect(sales.sales.bySeller[0].ref).toBe('person/owner1')
    expect(salesRaw).not.toContain(PII.knownCustName)
    expect(salesRaw).not.toContain(PII.unlistedNameB)
    expect(salesRaw).not.toContain(PII.staffName)

    const debtsRes = await readRpc('owner1', false, 'tools/call', { name: 'totals', arguments: { about: 'all', period: 'last_month', by: 'product' } })
    const debtsRaw = debtsRes.result?.content?.[0]?.text ?? ''
    const all = JSON.parse(debtsRaw)
    expect(all.sales.money).toBeGreaterThanOrEqual(500000)
    expect(all.sales.byProduct.some((p: { ref?: string }) => p.ref === 'row/g-row-1')).toBe(true)
    expect(all.debts.customers[0].owed).toBeGreaterThan(0)
    expect(all.debts.suppliers[0].owed).toBe(600000)
    expect(all.topDebtors[0].ref).toBeDefined()
    expect(all.reorder.some((r: { ref?: string }) => r.ref === 'row/g-row-1')).toBe(true)
    expect(debtsRaw).not.toContain(PII.knownCustName)
    expect(debtsRaw).not.toContain(PII.unlistedNameB)
    expect(debtsRaw).not.toContain(PII.supplierName)
    expect(debtsRaw).not.toContain(PII.staffName)
    expect(debtsRaw).not.toContain('120000')

    // Ask trims sales questions to ['find', 'sku', 'totals']
    const asked = await atwork.askBusiness('owner1', 'Doanh thu tháng này so với tháng trước thế nào?')
    expect(asked?.answer).toContain(PII.staffName)
    const sentTools = ((fake.seen[0]?.body.tools ?? []) as { function: { name: string } }[]).map((t) => t.function.name).sort()
    expect(sentTools).toEqual(['find', 'sku', 'totals'])
  })

  it('hides supplierOwed when caller has hideSuppliers', async () => {
    const { box, readRpc } = await makeFixture([])
    box.put('role', { id: 'r-hide', name: 'Hidden', order: 9, tables: {}, parts: {}, opens: [], hideSuppliers: true } as never)
    box.put('person', { id: 'seller1', name: 'NV Bán', role: 'Bán hàng', team: 'KD', email: 's@example.invalid', access: 'member', roles: ['r-hide'] } as never)
    const res = await readRpc('seller1', false, 'tools/call', { name: 'totals', arguments: { about: 'debts' } })
    const parsed = JSON.parse(res.result?.content?.[0]?.text ?? '{}')
    expect(parsed.debts.suppliers).toBeUndefined()
  })

  it('falls back to 20b mid-loop (step > 0) on 429 without losing tool results or double-counting cost', async () => {
    const { box, fake, atwork } = await makeFixture([
      { body: oai('', [{ id: 'c1', name: 'totals', input: { period: 'month' } }], { in: 400, out: 50 }) },
      { status: 429, body: { error: { message: 'Rate limit reached for model openai/gpt-oss-120b on tokens per minute (TPM): Limit 8000, Requested 8500. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing' } } },
      { body: oai('Doanh thu tháng này là 0 đ.', [], { in: 500, out: 40 }) },
    ])
    const res = await atwork.askBusiness('owner1', 'Doanh thu tháng này bao nhiêu?')
    expect(res?.answer).toBe('Doanh thu tháng này là 0 đ.')
    expect(fake.seen.map((s) => s.body.model)).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'])
    const thirdBody = fake.seen[2]!.raw
    expect(thirdBody).toContain('"sales"')
    const uses = box.one('house', 'house')?.ai?.uses ?? []
    const expected = Math.round(400 * 0.15 + 50 * 0.6 + 500 * 0.075 + 40 * 0.3)
    expect(uses[0]?.usdTotalMicros).toBe(expected)
  })

  it('restricts r-marketing own-AI strictly to content tools with zero supplier, price, stock, cost or PII exposure', async () => {
    const { box, models } = await makeFixture([], {
      housePart: {
        ownAi: { on: true, deputyRoles: ['r-deputy'], contentRoles: ['r-product', 'r-marketing'], contentTools: ['product.edit', 'product.flag_issue', 'content.article_done', 'content.submit'], deputyDirect: true, productCap: 500, priceBandPct: 10 } as never,
      },
    })
    box.put('role', { id: 'r-marketing', name: 'Marketing', order: 5, apps: true, hideSuppliers: true, tables: { goods: { sees: 'all', add: true, change: true, money: 'read', columns: { cost: 'hidden' } } }, parts: {}, opens: [] } as never)
    box.put('person', { id: 'mkt1', name: 'NV Mkt', role: 'Marketing', team: 'Mkt', email: 'mkt@example.invalid', access: 'member', roles: ['r-marketing'] } as never)
    const app: App = { id: 'own-ai-mkt', name: 'Muse', may: { rows: 'alone', pages: 'alone', talk: 'never', customers: 'never', days: 'never', money: 'never', setup: 'never', people: 'never', delete: 'never' }, reads: false, ownAi: true } as unknown as App
    const call = async (method: string, params: Record<string, unknown> = {}) => {
      const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
      const { request: plain, lost, told } = await models.agent('mkt1', req, true)
      if (lost) return lost
      const prev = box.me, prevApp = box.app
      box.me = 'mkt1'; box.app = app
      try { return await told(await hands(plain, 'mkt1', box)) } finally { box.me = prev; box.app = prevApp }
    }
    const listJson = await (await call('tools/list')).json() as { result: { tools: { name: string }[] } }
    const names = listJson.result.tools.map((t) => t.name).sort()
    expect(names).toEqual(['content.article_done', 'content.article_queue', 'content.submit', 'know.selling_notes', 'product.edit', 'product.facts', 'product.flag_issue', 'product.profile', 'product.search', 'undo'])

    for (const blocked of ['supplier_lines.unmatched_in_stock', 'price.change', 'price.sku', 'stock.sku', 'stock.find', 'stock.alternatives']) {
      const r = await (await call('tools/call', { name: blocked, arguments: { sku: 'AT-001', price: 100000 } })).json() as { result: { isError?: boolean } }
      expect(r.result.isError, `${blocked} must be refused for marketing`).toBe(true)
    }

    const profRaw = await (await call('tools/call', { name: 'product.profile', arguments: { sku: 'AT-001' } })).text()
    expect(profRaw).toContain('AT-001')
    expect(profRaw).not.toContain('120000')
    for (const secret of MUST_NOT_LEAK) expect(profRaw).not.toContain(secret)
  })

  it('counts distinct invoices (not lines) in totals by brand', async () => {
    const { box, readRpc } = await makeFixture([])
    const table = box.one('table', 'goods')!
    box.put('table', {
      ...table,
      fields: [...table.fields, { id: 'brand', name: 'Hãng', type: 'text' }],
      sell: { ...table.sell, brand: 'brand' },
    } as never)
    box.put('row', { id: 'p-wmf-1', table: 'goods', order: 10, values: { name: 'Nồi 1', code: 'WMF-1', brand: 'WMF', price: 100000 } } as never)
    box.put('row', { id: 'p-wmf-2', table: 'goods', order: 11, values: { name: 'Nồi 2', code: 'WMF-2', brand: 'WMF', price: 200000 } } as never)
    box.put('bill', {
      id: 'b-brand-1', number: 'HD-B1', way: 'in', state: 'paid', currency: 'VND', sent: '2026-12-10', at: Date.parse('2026-12-10T02:00:00Z'), by: 'owner1', who: 'K1',
      lines: [
        { id: 'l1', stock: 'p-wmf-1', words: 'Nồi 1', count: 1, price: 100000, tax: '0' },
        { id: 'l2', stock: 'p-wmf-2', words: 'Nồi 2', count: 2, price: 200000, tax: '0' },
      ],
    } as never)
    const res = await readRpc('owner1', false, 'tools/call', { name: 'totals', arguments: { from: '2026-12-01', until: '2026-12-31', by: 'brand' } })
    const parsed = JSON.parse(res.result?.content?.[0]?.text ?? '{}')
    const wmf = parsed.sales.byBrand.find((one: { brand: string }) => one.brand === 'WMF')
    expect(wmf).toEqual({ brand: 'WMF', qty: 3, money: 500000, count: 1 })
  })

  it('isolates retry-after pauses per model so 120b 429 never blocks 20b across 3 burst questions', async () => {
    const { fake, atwork } = await makeFixture([
      { body: oai('Trả lời 1', [], { in: 100, out: 10 }) },
      { status: 429, headers: { 'retry-after': '60' }, body: { error: { message: 'Rate limit reached for model openai/gpt-oss-120b on TPM' } } },
      { body: oai('Trả lời 2 trên 20b', [], { in: 100, out: 10 }) },
      { body: oai('Trả lời 3 trên 20b', [], { in: 100, out: 10 }) },
    ])
    const a1 = await atwork.askBusiness('owner1', 'Câu 1?')
    const a2 = await atwork.askBusiness('owner1', 'Câu 2?')
    const a3 = await atwork.askBusiness('owner1', 'Câu 3?')
    expect(a1?.answer).toBe('Trả lời 1')
    expect(a2?.answer).toBe('Trả lời 2 trên 20b')
    expect(a3?.answer).toBe('Trả lời 3 trên 20b')
    expect(fake.seen.map((s) => s.body.model)).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-20b'])
  })
})
