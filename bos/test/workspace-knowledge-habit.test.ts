import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Doc, Held } from '../workspace/src/base/model.ts'
import { makeDoc } from '../workspace/src/docs/pages.ts'
import { findDocs } from '../workspace/src/docs/passages.ts'
import { addSellingNote, looksLikeCustomerPii, sellingNotesFor, setSellingNoteHidden, toggleUsefulVote } from '../workspace/src/docs/selling.ts'
import { writes as docWrites } from '../workspace/src/docs/server.ts'
import { write } from '../workspace/src/docs/write.ts'
import { dayStart } from '../workspace/src/base/words.ts'
import { editionOf } from '../workspace/src/paper/edition.ts'

function shop() {
  const held: Held = bare({ name: 'Cửa Hàng Mẫu', lang: 'vi' }, { id: 'owner', name: 'Anh Minh', access: 'owner' })
  held.house![0]!.work = { days: [1, 2, 3, 4, 5, 6, 7], from: 8 * 60, until: 18 * 60 }
  held.role = [
    { id: 'deputy', name: 'Phó CEO', order: 1, opens: ['docs'], tables: {}, parts: { docs: { sees: 'all', add: true, change: true } } } as never,
    { id: 'seller', name: 'Bán hàng', order: 2, opens: ['docs'], tables: {}, parts: { docs: { sees: 'all', add: true, change: true } } } as never,
  ]
  held.person!.push(
    { id: 'deputy', name: 'Chị Hải', role: 'Phó CEO', team: 'Quản lý', email: '', access: 'member', roles: ['deputy'], boss: 'owner' },
    { id: 'seller', name: 'Lan', role: 'Bán hàng', team: 'Bán lẻ', email: '', access: 'member', roles: ['seller'], boss: 'deputy' },
  )
  held.doc = []
  const source = memorySource(held)
  const box = new Box(source, held)
  box.whole = true
  box.me = 'owner'
  return box
}

describe('Knowledge OS: morning summary & product selling notes', () => {
  it('shows only the caller’s own saves from yesterday in the morning summary', () => {
    const box = shop()
    const now = dayStart(Date.now()) + 9 * 3_600_000
    const yesterday = dayStart(now) - 10 * 3_600_000
    const lastWeek = dayStart(now) - 5 * 86_400_000

    box.me = 'owner'
    makeDoc(box, { title: 'Ghi chú riêng hôm qua', body: write('Xem lại kệ đèn gốm.'), only: ['owner'], made: yesterday, at: yesterday })
    makeDoc(box, { title: 'Trang công ty hôm qua', body: write('Cập nhật giờ mở cửa.'), made: yesterday + 1_000, at: yesterday + 1_000 })
    makeDoc(box, { title: 'Ghi chú hôm nay', body: write('Vừa tạo sáng nay.'), made: now - 1_000, at: now - 1_000 })
    makeDoc(box, { title: 'Ghi chú tuần trước', body: write('Cũ rồi.'), made: lastWeek, at: lastWeek })
    makeDoc(box, { title: 'Không gian kho', space: true, body: write(''), made: yesterday, at: yesterday })
    makeDoc(box, { title: 'Ghi chú bán hàng', selling: { row: 'sp-1', kind: 'key_ban', votes: {} }, body: write('Bán chạy'), made: yesterday, at: yesterday })

    box.me = 'seller'
    makeDoc(box, { title: 'Ghi chú riêng của Lan', body: write('Mẹo đóng gói.'), only: ['seller'], made: yesterday, at: yesterday })
    makeDoc(box, { title: 'Ghi chú chung của Lan', body: write('Khách hay hỏi bóng LED.'), made: yesterday + 2_000, at: yesterday + 2_000 })

    // Owner sees ONLY owner's own 2 docs from yesterday (never Lan's private OR public docs, never today, never old, never space/selling).
    box.me = 'owner'
    const ownerEd = editionOf(box, now)
    expect(ownerEd.savedYesterday.map((d) => d.title)).toEqual(['Trang công ty hôm qua', 'Ghi chú riêng hôm qua'])
    expect(ownerEd.savedYesterdayTotal).toBe(2)

    // Seller sees ONLY Lan's own 2 docs from yesterday.
    box.me = 'seller'
    const sellerEd = editionOf(box, now)
    expect(sellerEd.savedYesterday.map((d) => d.title)).toEqual(['Ghi chú chung của Lan', 'Ghi chú riêng của Lan'])
  })

  it('stores selling notes as Docs, blocks customer PII, sorts by useful votes, blocks self-vote, and hides instead of deleting', () => {
    const box = shop()
    const rowId = 'row-den-01'

    // Customer PII rejected cleanly.
    expect(looksLikeCustomerPii('Gọi anh Nam 0912 345 678 nhé')).toBe('phone')
    expect(looksLikeCustomerPii('Liên hệ ' + '+84' + '988' + '111222')).toBe('phone')
    expect(looksLikeCustomerPii('Gửi mail ' + 'khach' + '@' + 'example.test')).toBe('email')
    expect(looksLikeCustomerPii('Giao ở số nhà 12 ngõ 45 Lê Lợi')).toBe('address')
    expect(looksLikeCustomerPii('Giao đường Nguyễn Trãi 88')).toBe('address')
    expect(looksLikeCustomerPii('Bóng LED vàng dùng bền 2 năm, 2 lớp xốp khi giao')).toBeNull()

    box.me = 'seller'
    const rejected = addSellingNote(box, rowId, 'cau_hoi', 'Khách hỏi số 0912345678', 'vi')
    expect(rejected.ok).toBe(false)

    const n1 = addSellingNote(box, rowId, 'key_ban', 'Chao gốm men rạn hợp phòng khách tối giản', 'vi')
    expect(n1.ok).toBe(true)
    if (!n1.ok) return

    box.me = 'deputy'
    const n2 = addSellingNote(box, rowId, 'usp', 'Bóng LED vàng đi kèm dùng bền 2 năm', 'vi')
    expect(n2.ok).toBe(true)
    if (!n2.ok) return

    // Searchable in Knowledge OS directly with zero extra index.
    const hits = findDocs(box, ['chao', 'gom', 'men', 'ran'])
    expect(hits.some((h) => h.doc.id === n1.doc.id)).toBe(true)

    // Self-vote denied.
    box.me = 'seller'
    expect(toggleUsefulVote(box, box.one('doc', n1.doc.id)!)).toBe(false)

    // Deputy and owner vote n1 useful -> n1 ranks above newer n2!
    box.me = 'deputy'
    expect(toggleUsefulVote(box, box.one('doc', n1.doc.id)!)).toBe(true)
    box.me = 'owner'
    expect(toggleUsefulVote(box, box.one('doc', n1.doc.id)!)).toBe(true)
    const sorted = sellingNotesFor(box, rowId, box.one('person', 'seller'))
    expect(sorted.map((d) => d.id)).toEqual([n1.doc.id, n2.doc.id])

    // Server write rule allows own vote, blocks self-vote and blocks tampering with another person's vote.
    const seller = box.one('person', 'seller')!
    const currentN1 = box.one('doc', n1.doc.id)!
    const currentN2 = box.one('doc', n2.doc.id)!
    const ctx = {
      here: box,
      same: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b),
      only: (was: Doc, now: Doc, keys: string[]) => [...new Set([...Object.keys(was), ...Object.keys(now)])].every((k) => keys.includes(k) || JSON.stringify((was as never)[k]) === JSON.stringify((now as never)[k])),
      ownKey: () => true,
      touched: () => true,
      saysMore: () => false,
    }
    expect(docWrites.doc({ ...ctx, me: seller, was: currentN2, now: { ...currentN2, selling: { ...currentN2.selling!, votes: { ...currentN2.selling!.votes, seller: 123 } } } } as never)).toBe(true)
    expect(docWrites.doc({ ...ctx, me: seller, was: currentN1, now: { ...currentN1, selling: { ...currentN1.selling!, votes: { ...currentN1.selling!.votes, seller: 123 } } } } as never)).toBe('pen')
    expect(docWrites.doc({ ...ctx, me: seller, was: currentN2, now: { ...currentN2, selling: { ...currentN2.selling!, votes: { deputy: 999 } } } } as never)).toBe('pen')

    // Hide rights: seller cannot hide deputy's note; owner can hide it (kept on shelf, never deleted).
    box.me = 'seller'
    expect(setSellingNoteHidden(box, currentN2, true)).toBe(false)
    box.me = 'owner'
    expect(setSellingNoteHidden(box, currentN2, true)).toBe(true)
    const afterHide = box.one('doc', n2.doc.id)!
    expect(afterHide.selling?.hiddenBy).toBe('owner')
    expect(afterHide.shelf).toBeTruthy()
    expect(sellingNotesFor(box, rowId, box.one('person', 'seller')).map((d) => d.id)).toEqual([n1.doc.id])
    expect(sellingNotesFor(box, rowId, box.one('person', 'owner')).map((d) => d.id)).toEqual([n1.doc.id, n2.doc.id])
  })
})
