import { describe, expect, it } from 'vitest'
import { appOf, type App } from '../workspace/src/apps/names.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Doc, Held, Kept, Past, Remark } from '../workspace/src/base/model.ts'
import { makeDoc } from '../workspace/src/docs/pages.ts'
import { write } from '../workspace/src/docs/write.ts'
import { writes as docWrites } from '../workspace/src/docs/server.ts'
import { speak } from '../workspace/src/hands/mcp.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'

const ownerApp: App = appOf({ id: 'app-owner', person: 'owner', kind: 'key', for: 'all', name: 'Owner AI', reads: false, at: 1, until: Date.now() + 86_400_000 })
const sellerApp: App = appOf({ id: 'app-seller', person: 'seller', kind: 'key', for: 'all', name: 'Seller AI', reads: false, at: 1, until: Date.now() + 86_400_000 })
const mktApp: App = appOf({ id: 'app-mkt', person: 'mkt', kind: 'key', for: 'all', name: 'Marketing AI', reads: false, at: 1, until: Date.now() + 86_400_000 })

function shop() {
  const held: Held = bare({ name: 'Cửa Hàng Mẫu', lang: 'vi' }, { id: 'owner', name: 'Anh Minh', access: 'owner' })
  held.house![0]!.apps = { on: true, from: ['claude'], plain: true }
  held.role = [
    { id: 'deputy', name: 'Phó CEO', order: 1, opens: ['docs'], apps: true, tables: {}, parts: { docs: { sees: 'all', add: true, change: true } } } as never,
    { id: 'seller', name: 'Bán hàng', order: 2, opens: ['docs'], apps: true, tables: {}, parts: { docs: { sees: 'all', add: true, change: true } } } as never,
    { id: 'marketing', name: 'Marketing', order: 3, opens: ['docs'], apps: true, tables: {}, parts: { docs: { sees: 'all', add: true, change: true } } } as never,
  ]
  held.person!.push(
    { id: 'deputy', name: 'Chị Hải', role: 'Phó CEO', team: 'Quản lý', email: '', access: 'member', roles: ['deputy'] },
    { id: 'seller', name: 'Lan', role: 'Bán hàng', team: 'Bán lẻ', email: '', access: 'member', roles: ['seller'] },
    { id: 'mkt', name: 'Vy', role: 'Marketing', team: 'Marketing', email: '', access: 'member', roles: ['marketing'] },
    { id: 'bot', name: 'Trợ lý nội bộ', role: 'AI', team: 'Quản lý', email: '', access: 'member', agent: true, may: { rows: 'alone', pages: 'alone', talk: 'asks', customers: 'never', days: 'alone', money: 'never', setup: 'never', people: 'never', delete: 'never' } },
  )
  held.doc = []
  held.past = []
  held.file = []
  held.remark = []
  const source = memorySource(held)
  const box = new Box(source, held)
  box.whole = true
  box.me = 'owner'
  return { held, box }
}

function rpc(box: Box, who: string, name: string, args: Record<string, unknown>, app?: App) {
  const said = speak({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, box, who, sees, app)
  const body = said.body as { result?: { isError?: boolean; content?: { text: string }[] } }
  return { isError: !!body.result?.isError, text: body.result?.content?.[0]?.text ?? '' }
}

describe('Knowledge OS: /mcp access and "không cho AI đọc" (noAi)', () => {
  it('enforces caller rights and searches/reads captured OCR text over /mcp', () => {
    const { box } = shop()
    const captured = makeDoc(box, {
      title: 'Phiếu kiểm kho gốm',
      body: write('Lưu từ ảnh chụp tại kho.'),
      capture: {
        kind: 'photo',
        status: 'done',
        fileId: 'f-cap',
        fileName: 'kiem-kho.jpg',
        extracted: 'Bình gốm men rạn xanh còn 24 chiếc',
      },
    })
    makeDoc(box, { title: 'Ghi chú riêng chủ shop', body: write('Kế hoạch thưởng Tết bí mật.'), only: ['owner'] })
    makeDoc(box, { title: 'Lịch nội dung Tết', body: write('Chạy quảng cáo đèn bàn tuần 3.'), only: ['@marketing'] })

    const foundCap = rpc(box, 'owner', 'find', { words: 'men ran xanh' }, ownerApp)
    expect(foundCap.isError).toBe(false)
    expect(foundCap.text).toContain(`page/${captured.id}`)

    const openedCap = rpc(box, 'owner', 'open', { what: `page/${captured.id}` }, ownerApp)
    expect(openedCap.isError).toBe(false)
    expect(openedCap.text).toContain('Bình gốm men rạn xanh còn 24 chiếc')

    // Private note visible to owner AI, invisible to seller and marketing AI.
    expect(rpc(box, 'owner', 'find', { words: 'thuong tet bi mat' }, ownerApp).text).toContain('Ghi chú riêng chủ shop')
    expect(rpc(box, 'seller', 'find', { words: 'thuong tet bi mat' }, sellerApp).text).not.toContain('Ghi chú riêng chủ shop')
    expect(rpc(box, 'mkt', 'find', { words: 'thuong tet bi mat' }, mktApp).text).not.toContain('Ghi chú riêng chủ shop')

    // Role-scoped page visible to marketing AI, invisible to seller AI.
    expect(rpc(box, 'mkt', 'find', { words: 'lich noi dung tet' }, mktApp).text).toContain('Lịch nội dung Tết')
    expect(rpc(box, 'seller', 'find', { words: 'lich noi dung tet' }, sellerApp).text).not.toContain('Lịch nội dung Tết')

    // Saving a private note via AI keeps it only for that caller.
    const saved = rpc(box, 'owner', 'write_page', { title: 'Ý tưởng nhập đèn mới', words: 'Xem mẫu gốm Nhật tháng 1.', private: true }, ownerApp)
    expect(saved.isError).toBe(false)
    const id = /page\/([\w-]+)/.exec(saved.text)?.[1]
    expect(id).toBeTruthy()
    expect(box.one('doc', id!)?.only).toEqual(['owner'])
    expect(rpc(box, 'seller', 'find', { words: 'gom nhat' }, sellerApp).text).not.toContain('Ý tưởng nhập đèn mới')
    expect(rpc(box, 'owner', 'find', { words: 'gom nhat' }, ownerApp).text).toContain('Ý tưởng nhập đèn mới')
  })

  it('closes pages marked noAi ("không cho AI đọc") at every AI door while keeping human access intact', () => {
    const { box } = shop()
    const costPage = makeDoc(box, {
      title: 'Bảng giá vốn nhà cung cấp',
      body: write('Giá nhập đèn gốm 185.000 đ từ xưởng Bát Tràng. Công nợ còn 40 triệu.'),
      noAi: true,
    })
    const past: Past = {
      id: 'past-cost-1',
      doc: costPage.id,
      at: Date.now() - 10_000,
      who: ['owner'],
      had: { by: 'owner', at: Date.now() - 20_000 },
      title: 'Bảng giá vốn cũ',
      body: write('Giá nhập cũ 170.000 đ.'),
    }
    const file: Kept = { id: 'file-cost-1', name: 'bao-gia-ncc.pdf', folder: null, type: 'application/pdf', size: 1024, by: 'owner', at: Date.now(), of: `doc/${costPage.id}` }
    const remark: Remark = { id: 'rem-cost-1', on: { of: 'doc', id: costPage.id }, by: 'owner', at: Date.now(), words: 'Chưa chốt chiết khấu 5%.' }
    box.put('past', past)
    box.put('file', file)
    box.put('remark', remark)

    // Humans still see the page, its history, and its attached file.
    expect(sees(box, 'owner', 'doc', costPage)).toBe(true)
    expect(sees(box, 'owner', 'past', past)).toBe(true)
    expect(sees(box, 'owner', 'file', file)).toBe(true)

    // Agents cannot see the page, its history, its comments, or its attached file.
    expect(sees(box, 'bot', 'doc', costPage)).toBe(false)
    expect(sees(box, 'bot', 'past', past)).toBe(false)
    expect(sees(box, 'bot', 'file', file)).toBe(false)
    expect(sees(box, 'bot', 'remark', remark)).toBe(false)

    // Neither the agent nor the owner's own human /mcp app token can find, open, inspect versions, or edit it.
    for (const [who, app] of [['owner', ownerApp], ['bot', undefined]] as const) {
      expect(rpc(box, who, 'find', { words: 'gia von' }, app).text).not.toContain('Bảng giá vốn')
      expect(rpc(box, who, 'find', { words: '185.000' }, app).text).not.toContain('page/' + costPage.id)
      const openDoc = rpc(box, who, 'open', { what: `page/${costPage.id}` }, app)
      expect(openDoc.isError).toBe(true)
      const openVers = rpc(box, who, 'open', { what: `page/${costPage.id}`, versions: true }, app)
      expect(openVers.isError).toBe(true)
      const edit = rpc(box, who, 'write_page', { page: `page/${costPage.id}`, words: 'Thử sửa' }, app)
      expect(edit.isError).toBe(true)
    }

    // An agent cannot clear noAi via judge (sees blocks it as 'gone') or via direct writes.doc ('pen').
    const bot = box.one('person', 'bot')!
    const denied = judge(box, 'bot', { of: 'doc', was: costPage, now: { ...costPage, noAi: false } as Doc })
    expect(denied).toBe('gone')
    const writeDenied = docWrites.doc({
      me: bot,
      was: costPage,
      now: { ...costPage, noAi: false } as Doc,
      here: box,
      same: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b),
      only: () => false,
      ownKey: () => true,
      touched: () => true,
      saysMore: () => false,
    } as never)
    expect(writeDenied).toBe('pen')

    // Owner AI can save a fresh page marked no_ai: true, and it is immediately closed to subsequent AI reads.
    const fresh = rpc(box, 'owner', 'write_page', { title: 'Công nợ xưởng gốm', words: 'Dư nợ 25 triệu.', no_ai: true }, ownerApp)
    expect(fresh.isError).toBe(false)
    const freshId = /page\/([\w-]+)/.exec(fresh.text)?.[1]!
    expect(box.one('doc', freshId)?.noAi).toBe(true)
    expect(rpc(box, 'owner', 'find', { words: 'du no 25 trieu' }, ownerApp).text).not.toContain(freshId)
    expect(rpc(box, 'owner', 'open', { what: `page/${freshId}` }, ownerApp).isError).toBe(true)
  })
})
