// origin: siso build. Tests for Item 8: 6-shelf media matrix, missing-pictures tracker for products and client jobs,
// brand-level inheritance, link safety (L-addr), shelf placement guards, cross-filtered facets, and undoable soft-hide.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Clip, Kept, Row, Table } from '../workspace/src/base/model.ts'
import { recordConsent, withdrawConsent } from '../workspace/src/files/consent.ts'
import { writes as fileWrites } from '../workspace/src/files/server.ts'
import {
  addMediaLink, facetCounts, hideMedia, jobShelfMatrix, productShelfMatrix, restoreMedia, sanitizeLink, validateShelfPlacement,
} from '../workspace/src/files/shelves.ts'
import { sample } from '../workspace/src/sample.ts'

const DAY = '2026-12-27'
const NOW = Date.parse(`${DAY}T12:00:00Z`)

function openBox() {
  const held = sample()
  const wares: Table = {
    id: 'wares', name: 'Wares', icon: 'box', one: 'ware', order: 1, views: [], by: 'u', at: 1,
    sell: { price: 'price', picture: 'pic', words: 'about' },
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'sku', name: 'SKU', type: 'text' },
      { id: 'brand', name: 'Brand', type: 'text' },
      { id: 'price', name: 'Price', type: 'money', currency: 'GBP' },
      { id: 'pic', name: 'Picture', type: 'picture' },
      { id: 'about', name: 'About', type: 'long' },
    ],
  } as Table
  const rows: Row[] = [
    { id: 'p1', table: 'wares', values: { name: 'Kettle 1.7L', sku: 'KT-01', brand: 'Nordic' }, by: 'u', at: 1, made: 1, order: 1 } as unknown as Row,
    { id: 'p2', table: 'wares', values: { name: 'Toaster 2-slice', sku: 'TS-02', brand: 'Nordic' }, by: 'u', at: 1, made: 1, order: 2 } as unknown as Row,
    { id: 'p3', table: 'wares', values: { name: 'Oak Tray', sku: 'TR-03', brand: 'Woodcraft' }, by: 'u', at: 1, made: 1, order: 3 } as unknown as Row,
  ]
  held.table = [wares]
  held.row = rows
  held.file = []
  held.clip = []
  held.consent = []
  return new Box(memorySource(), held)
}

describe('6-shelf media matrix and missing pictures tracker (item 8)', () => {
  it('computes per-product missing shelves with brand-level inheritance and consent-aware published counts', () => {
    const box = openBox()
    const me = box.me

    // Brand certificate on Nordic inherits onto BOTH p1 and p2 (not p3)
    box.put('file', { id: 'b-cert', name: 'nordic-ce.pdf', folder: null, type: 'application/pdf', size: 200, by: me, at: NOW, shelf: 'brand_certs', scope: 'brand', brand: 'Nordic' })
    // p1 has product_originals, shoot_final, and a customer_feedback published link with consent
    box.put('file', { id: 'f-orig', name: 'kettle.jpg', folder: null, type: 'image/jpeg', size: 100, by: me, at: NOW, shelf: 'product_originals', shows: ['p1'] })
    box.put('file', { id: 'f-final', name: 'kettle-final.jpg', folder: null, type: 'image/jpeg', size: 100, by: me, at: NOW, shelf: 'shoot_final', shows: ['p1'] })
    const post = addMediaLink(box, { name: 'IG post', url: 'HTTPS://social.example/p1', shelf: 'final_posts', scope: 'customer_feedback', channel: 'instagram', postedOn: DAY, shows: ['p1'] }, NOW)
    expect(post.ok).toBe(true)
    if (!post.ok) return
    expect(post.file.url).toBe('https://social.example/p1')

    // Without consent, customer_feedback final_posts does NOT count as published yet
    const before = productShelfMatrix(box, { required: ['product_originals', 'shoot_final', 'final_posts', 'brand_certs'], todayIso: DAY })
    expect(before.find((r) => r.id === 'p1')!.counts).toMatchObject({ product_originals: 1, shoot_final: 1, final_posts: 0, brand_certs: 1 })
    expect(before.find((r) => r.id === 'p1')!.missing).toEqual(['final_posts'])
    expect(before.find((r) => r.id === 'p2')!.counts.brand_certs).toBe(1)
    expect(before.find((r) => r.id === 'p3')!.counts.brand_certs).toBe(0)

    // Record consent -> p1 becomes complete!
    const rec = recordConsent(box, { id: 'c-p1', who: 'Release #1', method: 'form', uses: ['social'], items: [`file:${post.file.id}`] }, NOW)
    expect(rec.ok).toBe(true)
    const after = productShelfMatrix(box, { required: ['product_originals', 'shoot_final', 'final_posts', 'brand_certs'], todayIso: DAY })
    expect(after.find((r) => r.id === 'p1')!.complete).toBe(true)
    expect(productShelfMatrix(box, { onlyMissing: true, required: ['product_originals', 'shoot_final', 'final_posts', 'brand_certs'], todayIso: DAY }).map((r) => r.id)).toEqual(['p3', 'p2'])

    // Withdraw consent -> p1 immediately drops back to missing final_posts
    withdrawConsent(box, 'c-p1', 'revoked', NOW + 1000)
    const revoked = productShelfMatrix(box, { required: ['product_originals', 'shoot_final', 'final_posts', 'brand_certs'], todayIso: DAY })
    expect(revoked.find((r) => r.id === 'p1')!.counts.final_posts).toBe(0)
  })

  it('tracks missing pictures for agency client jobs (Studio clips) with brand inheritance', () => {
    const box = openBox()
    const me = box.me
    box.put('file', { id: 'ba-1', name: 'logo.svg', folder: null, type: 'image/svg+xml', size: 100, by: me, at: NOW, shelf: 'brand_assets', scope: 'brand', brand: 'Acme Co' })
    box.put('clip', {
      id: 'job-1', title: 'Spring Launch Reel', kind: 'short', ratio: '9:16', state: 'cutting',
      for: { of: 'person', id: 'c1', label: 'Acme Co' },
      shots: [{ id: 's1', order: 1, label: 'Hero', frame: 'wide', file: 'f1' }],
      versions: [], remarks: [], approvals: [], by: me, at: NOW, made: NOW,
    } as Clip)
    box.put('clip', {
      id: 'job-2', title: 'Product Demo', kind: 'video', ratio: '16:9', state: 'out',
      for: { of: 'person', id: 'c1', label: 'Acme Co' },
      shots: [{ id: 's1', order: 1, label: 'Hero', frame: 'wide', file: 'f1' }],
      versions: [{ id: 'v1', label: 'v1', n: 1, file: 'f2', by: me, at: NOW }],
      posted: [{ id: 'po1', outlet: 'YouTube', url: 'https://video.example/1' }],
      remarks: [], approvals: [], by: me, at: NOW, made: NOW,
    } as Clip)

    const all = jobShelfMatrix(box, { required: ['shoot_raw', 'shoot_final', 'final_posts', 'brand_assets'], todayIso: DAY })
    expect(all.find((j) => j.id === 'job-1')!.missing).toEqual(['shoot_final', 'final_posts'])
    expect(all.find((j) => j.id === 'job-1')!.counts.brand_assets).toBe(1)
    expect(all.find((j) => j.id === 'job-2')!.complete).toBe(true)
    expect(jobShelfMatrix(box, { onlyMissing: true, todayIso: DAY }).map((j) => j.id)).toEqual(['job-1'])
  })

  it('enforces link safety (L-addr) and shelf placement rules on client and server', () => {
    const box = openBox()
    const owner = box.one('person', box.me)!

    // Reject javascript: and invisible Unicode format characters (\u200b)
    expect(sanitizeLink('javascript:alert(1)')).toEqual({ ok: false, stop: 'scheme' })
    expect(sanitizeLink('https://example.test/\u200bpost')).toEqual({ ok: false, stop: 'invisible' })
    expect(sanitizeLink('HTTPS://Example.Test/Post')).toEqual({ ok: true, url: 'https://Example.Test/Post' })

    // Raw upload on final_posts blocked; ad without campaign blocked; brand_certs without brand blocked
    expect(validateShelfPlacement({ shelf: 'final_posts', source: 'upload' })).toBe('final_posts_link_only')
    expect(validateShelfPlacement({ shelf: 'brand_certs', scope: 'brand' })).toBe('brand_required')
    expect(validateShelfPlacement({ shelf: 'shoot_final', scope: 'ad' })).toBe('campaign_required')

    const badUpload: Kept = { id: 'f-bad', name: 'raw.jpg', folder: null, type: 'image/jpeg', size: 100, by: owner.id, at: NOW, source: 'upload', shelf: 'final_posts' }
    expect(fileWrites.file({ me: owner, was: null, now: badUpload, here: box } as never)).toBe('fixed')
  })

  it('computes cross-filtered facet counts and reports brand impact on undoable soft-hide', () => {
    const box = openBox()
    const me = box.me
    box.quietly(() => {
      box.put('file', { id: 'f1', name: 'a.jpg', folder: null, type: 'image/jpeg', size: 10, by: me, at: NOW, shelf: 'product_originals', scope: 'product', source: 'upload' })
      box.put('file', { id: 'f2', name: 'b.jpg', folder: null, type: 'image/jpeg', size: 10, by: me, at: NOW, shelf: 'shoot_final', scope: 'product', source: 'upload' })
      box.put('file', { id: 'f3', name: 'c.pdf', folder: null, type: 'application/pdf', size: 10, by: me, at: NOW, shelf: 'brand_certs', scope: 'brand', brand: 'Nordic', source: 'upload' })
    })

    // Filtering by shelf=shoot_final still reports ALL shelf counts (cross-filtered!) while narrowing scope counts
    const facets = facetCounts(box.all('file'), { shelf: 'shoot_final' })
    expect(facets.shelf).toEqual({ product_originals: 1, shoot_final: 1, brand_certs: 1 })
    expect(facets.scope).toEqual({ product: 1 })

    // Soft-hiding Nordic brand cert reports 2 affected Nordic products and is undoable + restorable
    const hidden = hideMedia(box, 'f3', NOW)
    expect(hidden).toEqual({ ok: true, affectedBrandProducts: 2 })
    expect(box.one('file', 'f3')!.bin).toBe(NOW)
    box.undo()
    expect(box.one('file', 'f3')!.bin).toBeUndefined()
    hideMedia(box, 'f3', NOW + 1)
    expect(restoreMedia(box, 'f3')).toBe(true)
    expect(box.one('file', 'f3')!.bin).toBeUndefined()
  })
})
