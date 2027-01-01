import { performance } from 'node:perf_hooks'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Doc, Kept, Held, Past } from '../workspace/src/base/model.ts'
import { docsFinds } from '../workspace/src/docs/find-kind.tsx'
import { makeDoc } from '../workspace/src/docs/pages.ts'
import { findDocs, findKnowledgeFiles, personal } from '../workspace/src/docs/passages.ts'
import { readableDocs } from '../workspace/src/docs/readable.ts'
import { privacyOf, setPrivacy } from '../workspace/src/docs/share.ts'
import { write } from '../workspace/src/docs/write.ts'
import { opens, sees, whyWords } from '../workspace/src/server/sight.ts'
import { searchHandbook } from '../workspace/src/ways/passages.ts'

function shop() {
  const held: Held = bare({ name: 'Cửa Hàng Mẫu', lang: 'vi' }, { id: 'owner', name: 'Chủ shop', access: 'owner' })
  held.role = [
    { id: 'deputy', name: 'Phó quản lý', order: 1, opens: ['docs'], parts: { docs: { sees: 'all', add: true, change: true } } } as never,
    { id: 'seller', name: 'Bán hàng', order: 2, opens: ['docs'], parts: { docs: { sees: 'all', add: true, change: true } } } as never,
    { id: 'marketing', name: 'Marketing', order: 3, opens: ['docs'], parts: { docs: { sees: 'all', add: true, change: true } } } as never,
  ]
  held.person!.push(
    { id: 'deputy', name: 'Phó', role: 'Phó quản lý', team: 'Quản lý', email: '', access: 'member', roles: ['deputy'] },
    { id: 'seller', name: 'Bán', role: 'Bán hàng', team: 'Bán lẻ', email: '', access: 'member', roles: ['seller'] },
    { id: 'mkt', name: 'Mkt', role: 'Marketing', team: 'Marketing', email: '', access: 'member', roles: ['marketing'] },
  )
  held.doc = []
  held.file = []
  held.past = []
  const source = memorySource(held)
  const asUser = (id: string) => {
    const b = new Box(source, held)
    b.me = id
    return b
  }
  return { held, source, asUser }
}

describe('Knowledge OS: one place, one search, strict privacy', () => {
  it('hides private notes (including owner notes and staff notes) from every door', () => {
    const { held, asUser } = shop()
    const owner = asUser('owner')
    const seller = asUser('seller')

    const ownerSecret = makeDoc(owner, {
      title: 'Kế hoạch mở chi nhánh bí mật',
      body: write('Dự kiến thuê mặt bằng ở đường Hai Bà Trưng với giá tốt.'),
      only: ['owner'],
      capture: {
        kind: 'photo',
        status: 'done',
        fileId: 'f-secret',
        fileName: 'hop-dong-mat.png',
        extracted: 'Bản nháp đặt cọc mặt bằng 500 triệu',
      },
    })
    const sellerSecret = makeDoc(seller, {
      title: 'Ý tưởng riêng của nhân viên bán lẻ',
      body: write('Ghi chú cá nhân về cách trưng bày ấm chén gốm.'),
      only: ['seller'],
    })
    const secretFile: Kept = {
      id: 'f-secret',
      name: 'hop-dong-mat.png',
      type: 'image/png',
      size: 1234,
      at: Date.now(),
      by: 'owner',
      of: `doc/${ownerSecret.id}`,
    } as Kept
    const secretPast: Past = {
      id: 'p-secret',
      doc: ownerSecret.id,
      at: Date.now(),
      who: ['owner'],
      had: { by: 'owner', at: Date.now() },
      title: 'Kế hoạch mở chi nhánh bí mật',
      body: [],
    }
    owner.put('file', secretFile)
    held.past!.push(secretPast)

    // Even owners cannot read a staff member's private note.
    expect(sees(owner, 'owner', 'doc', sellerSecret)).toBe(false)
    expect(findDocs(owner, ['am', 'chen', 'gom'])).toEqual([])
    expect(readableDocs(owner).some(d => d.id === sellerSecret.id)).toBe(false)

    // Nobody else can see the owner's private note, extracted photo text, history, or attached file.
    for (const viewerId of ['deputy', 'seller', 'mkt']) {
      const box = asUser(viewerId)
      expect(sees(box, viewerId, 'doc', ownerSecret)).toBe(false)
      expect(sees(box, viewerId, 'file', secretFile)).toBe(false)
      expect(opens(box, viewerId, secretFile.id)).toBe(false)
      expect(sees(box, viewerId, 'past', secretPast)).toBe(false)
      expect(readableDocs(box).some(d => d.id === ownerSecret.id)).toBe(false)
      expect(findDocs(box, ['chi', 'nhanh', 'bi', 'mat'])).toEqual([])
      expect(findDocs(box, ['dat', 'coc', '500'])).toEqual([])
      expect(searchHandbook(box, 'chi nhanh bi mat')).toEqual([])
      expect(docsFinds('vi', (_en, vi) => vi).find!(box, ['hai', 'ba', 'trung'])).toEqual([])
      expect(findKnowledgeFiles(box, ['hop-dong-mat'])).toEqual([])
      expect(personal(readableDocs(box), viewerId, box).private).toEqual([])
    }

    // Error text stays generic and reveals no private title or content.
    const msg = whyWords(owner, 'gone')
    expect(msg).not.toContain('chi nhánh')
    expect(msg).not.toContain('Hai Bà Trưng')

    // Uploader revokes access to doc -> even if file.by === uploader, doc privacy governs the file.
    const movedFile: Kept = { ...secretFile, id: 'f-moved', by: 'seller' }
    expect(sees(seller, 'seller', 'file', movedFile)).toBe(false)

    // Owner sees their own private note and extracted photo text.
    expect(sees(owner, 'owner', 'file', secretFile)).toBe(true)
    expect(findDocs(owner, ['dat', 'coc', '500']).map(h => h.doc.id)).toEqual([ownerSecret.id])
  })

  it('supports three clear sharing levels and closes public links when switched to private', () => {
    const { asUser } = shop()
    const owner = asUser('owner')
    const deputy = asUser('deputy')
    const seller = asUser('seller')

    const doc = makeDoc(owner, {
      title: 'Quy trình kiểm kho cuối tháng',
      body: write('Kiểm đếm từng kệ hàng gốm sứ.'),
      web: { key: 'abcdefghijklmnopqrstuvwx', by: 'owner', at: Date.now() },
    })
    expect(privacyOf(doc, 'owner')).toBe('all')
    expect(sees(seller, 'seller', 'doc', doc)).toBe(true)

    setPrivacy(owner, doc, 'roles', ['deputy'])
    const roleDoc = owner.one('doc', doc.id)!
    expect(privacyOf(roleDoc, 'owner')).toBe('roles')
    expect(sees(deputy, 'deputy', 'doc', roleDoc)).toBe(true)
    expect(sees(seller, 'seller', 'doc', roleDoc)).toBe(false)

    setPrivacy(owner, roleDoc, 'me')
    const privateDoc = owner.one('doc', doc.id)!
    expect(privacyOf(privateDoc, 'owner')).toBe('me')
    expect(privateDoc.web).toBeUndefined()
    expect(sees(deputy, 'deputy', 'doc', privateDoc)).toBe(false)
    expect(sees(seller, 'seller', 'doc', privateDoc)).toBe(false)
  })

  it('searches notes, company pages, handbook, and captured files with or without accents and returns source + date', () => {
    const { held, asUser } = shop()
    const owner = asUser('owner')
    const now = Date.now()

    makeDoc(owner, {
      title: 'Ghi chú ý tưởng bộ trà',
      body: write('Thử làm hộp quà gỗ cho bộ ấm trà men ngọc.'),
      only: ['owner'],
      at: now - 10_000,
    })
    makeDoc(owner, {
      title: 'Chính sách bảo hành gốm sứ',
      body: write('Đổi mới trong 7 ngày nếu có lỗi nung.'),
      way: '',
      at: now - 5_000,
    })
    makeDoc(owner, {
      title: 'Ảnh báo giá lọ hoa',
      body: [],
      capture: {
        kind: 'photo',
        status: 'done',
        fileName: 'bao-gia-lo-hoa.jpg',
        extracted: 'Lọ hoa men hỏa biến cao 35cm',
      },
      at: now - 2_000,
    })
    owner.put('file', {
      id: 'f-loose',
      name: 'Hướng dẫn trưng bày gốm.pdf',
      type: 'application/pdf',
      size: 2048,
      at: now,
      by: 'owner',
    } as Kept)

    const handbookHits = findDocs(owner, ['chinh', 'sach', 'bao', 'hanh'])
    expect(handbookHits).toHaveLength(1)
    expect(handbookHits[0]!.source).toBe('handbook')
    expect(handbookHits[0]!.at).toBe(now - 5_000)

    const noteHits = findDocs(owner, ['am', 'tra', 'men', 'ngoc'])
    expect(noteHits).toHaveLength(1)
    expect(noteHits[0]!.source).toBe('note')

    const captureHits = findDocs(owner, ['hoa', 'bien', '35cm'])
    expect(captureHits).toHaveLength(1)
    expect(captureHits[0]!.source).toBe('file')
    expect(captureHits[0]!.line).toContain('35cm')

    const looseFiles = findKnowledgeFiles(owner, ['trung', 'bay', 'gom'])
    expect(looseFiles.map(h => h.file.id)).toEqual(['f-loose'])
  })

  it('searches 5,000 Vietnamese notes in under 300 ms', () => {
    const { held, asUser } = shop()
    const now = Date.now()
    const docs: Doc[] = []
    for (let i = 0; i < 5_000; i++) {
      docs.push({
        id: `n-${i}`,
        parent: null,
        order: i,
        title: `Ghi chú cửa hàng số ${i} về gốm sứ gia dụng`,
        body: write(`Kinh nghiệm bán hàng số ${i}: giữ kệ sạch sẽ, gói chống sốc kỹ trước khi giao khách.`),
        by: 'owner',
        at: now - i * 1_000,
        made: now - i * 1_000,
      })
    }
    docs[4_321]!.title = 'Ghi chú đặc biệt về ấm tử sa Bát Tràng'
    docs[4_321]!.body = write('Khách rất thích nắp khít và quai cầm không nóng tay khi pha trà ô long.')
    held.doc = docs
    const owner = asUser('owner')

    const t0 = performance.now()
    const cold = findDocs(owner, ['tu', 'sa', 'bat', 'trang'])
    const coldMs = performance.now() - t0
    expect(cold.map(h => h.doc.id)).toEqual(['n-4321'])

    const t1 = performance.now()
    const warm = findDocs(owner, ['pha', 'tra', 'o', 'long'])
    const warmMs = performance.now() - t1
    expect(warm.map(h => h.doc.id)).toEqual(['n-4321'])

    const t2 = performance.now()
    const accented = findDocs(owner, ['ấm', 'tử', 'sa'])
    const accentedMs = performance.now() - t2
    expect(accented.map(h => h.doc.id)).toEqual(['n-4321'])

    expect(coldMs).toBeLessThan(300)
    expect(warmMs).toBeLessThan(300)
    expect(accentedMs).toBeLessThan(300)
    console.log(`5,000-note search: cold=${coldMs.toFixed(1)}ms warm=${warmMs.toFixed(1)}ms accented=${accentedMs.toFixed(1)}ms`)
  })
})
