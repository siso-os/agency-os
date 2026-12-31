// origin: siso build. Tests for Item 4: customer & model consent releases, restricted vault isolation, inclusive expiry,
// PII-free expiry notices, cascading withdrawal holding clips/posts/reviews, and server-side publish enforcement.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Clip, Kept, Order, Person, Pitch } from '../workspace/src/base/model.ts'
import type { Consent } from '../workspace/src/files/kinds.ts'
import {
  canPublishItem, consentState, expiringConsents, neutralConsentFilename,
  putConsentFile, recordConsent, usagesOf, withdrawConsent,
} from '../workspace/src/files/consent.ts'
import { sees as fileSees, writes as fileWrites } from '../workspace/src/files/server.ts'
import { heardIn } from '../workspace/src/found/heard.ts'
import { sample } from '../workspace/src/sample.ts'
import { writes as studioWrites } from '../workspace/src/studio/server.ts'

const DAY = '2026-12-27'
const NOW = Date.parse(`${DAY}T12:00:00Z`)

function openBox() {
  const held = sample()
  held.consent = []
  return new Box(memorySource(), held)
}

describe('consent vault, expiry and cascading withdrawal (item 4)', () => {
  it('stores restricted release files with neutral filenames hidden from non-managers (C-file)', () => {
    const box = openBox()
    const owner = box.one('person', box.me)!
    const staff: Person = { ...owner, id: 'p-sales', role: 'Sales', access: 'member', roles: [] }
    const agent: Person = { ...owner, id: 'a-bot', agent: { about: '' } } as unknown as Person
    box.put('person', staff)

    const release = putConsentFile(box, { id: 'cf-1', originalName: 'Jane Doe Signed Form.pdf', type: 'application/pdf', size: 1200 }, NOW)!
    expect(release.name).toBe('consent-file-cf-1.pdf')
    expect(neutralConsentFilename('99', 'Customer Name.PNG')).toBe('consent-file-99.png')
    expect(release.of).toBe('consent/cf-1')

    const ctx = { here: box, inside: (p: Person) => p.access !== 'guest', sees: () => true } as never
    expect(fileSees.file(owner, release, ctx)).toBe(true)
    expect(fileSees.file(staff, release, ctx)).toBe(false)
    expect(fileSees.file(agent, release, ctx)).toBe(false)
    expect(fileSees.consent(owner, {} as Consent, ctx)).toBe(true)
    expect(fileSees.consent(staff, {} as Consent, ctx)).toBe(false)
    expect(fileSees.consent(agent, {} as Consent, ctx)).toBe(false)
  })

  it('enforces inclusive expiry (C-end) and blocks publishing customer feedback without live consent (C-need)', () => {
    const box = openBox()
    const owner = box.one('person', box.me)!
    const feedback: Kept = box.put('file', { id: 'fb-1', name: 'ugc.jpg', folder: null, type: 'image/jpeg', size: 500, by: owner.id, at: NOW, scope: 'customer_feedback', shelf: 'shoot_final' })

    // No consent yet -> blocked from publishing (even with valid final_posts link metadata)
    expect(canPublishItem(box, 'file:fb-1', 'social', DAY)).toEqual({ ok: false, reason: 'missing' })
    expect(fileWrites.file({
      me: owner,
      was: feedback,
      now: { ...feedback, shelf: 'final_posts', source: 'link', url: 'https://social.example/post/1', channel: 'Facebook' },
      here: box,
    } as never)).toBe('unready')

    // Past expiry date rejected on record
    expect(recordConsent(box, { who: 'Release #1', method: 'signed_doc', uses: ['social'], until: '2026-12-26', items: ['file:fb-1'] }, NOW)).toEqual({ ok: false, stop: 'past_expiry' })

    // Inclusive end date = today -> valid today, expired tomorrow
    const rec = recordConsent(box, { who: 'Release #1', method: 'signed_doc', uses: ['social'], until: DAY, items: ['file:fb-1'] }, NOW)
    expect(rec.ok).toBe(true)
    expect(canPublishItem(box, 'file:fb-1', 'social', DAY)).toEqual({ ok: true })
    expect(canPublishItem(box, 'file:fb-1', 'ads', DAY)).toEqual({ ok: false, reason: 'wrong_use' })
    expect(canPublishItem(box, 'file:fb-1', 'social', '2026-12-28')).toEqual({ ok: false, reason: 'expired' })
    expect(consentState(rec.ok ? rec.consent : ({} as Consent), DAY)).toBe('soon')
    expect(consentState(rec.ok ? rec.consent : ({} as Consent), '2026-12-28')).toBe('expired')
  })

  it('cascades withdrawal across shared release file, lists everything using it, and holds clips, posts and reviews (C-out)', () => {
    const box = openBox()
    const owner = box.one('person', box.me)!
    const release = putConsentFile(box, { id: 'cf-shared', originalName: 'Signed.pdf', type: 'application/pdf', size: 800 }, NOW)!
    const pic = box.put('file', { id: 'f-ugc', name: 'review-pic.jpg', folder: null, type: 'image/jpeg', size: 500, by: owner.id, at: NOW, scope: 'customer_feedback', shelf: 'final_posts', channel: 'instagram', url: 'https://social.example/p/1' })

    const clip: Clip = box.put('clip', {
      id: 'clip-1', title: 'Customer story reel', kind: 'short', ratio: '9:16', state: 'out',
      shots: [{ id: 's1', order: 1, label: 'Opening', frame: 'close', file: pic.id }],
      versions: [], remarks: [], approvals: [],
      posted: [{ id: 'p1', outlet: 'TikTok', url: 'https://tiktok.example/@shop/1' }],
      by: owner.id, at: NOW, made: NOW,
    })
    const post: Pitch = box.put('pitch', {
      id: 'pitch-1', words: 'Real customer feedback', form: 'post', theme: 'story', state: 'yes',
      files: [pic.id], to: [{ outlet: 'fb', state: 'waits' }], by: owner.id, at: NOW,
    } as unknown as Pitch)
    const order: Order = box.put('order', {
      id: 'ord-rev-1', who: 'Customer A', lines: [{ stock: 'item-1', price: 1000, count: 1, name: 'Item 1' }],
      asked: { got: NOW, score: 5, may: true, words: 'Love it!', photos: [`kept:${pic.id}`], show: { yes: true, by: owner.id, at: NOW } },
      by: owner.id, at: NOW,
    } as unknown as Order)

    const c1 = recordConsent(box, { id: 'c-1', who: 'Release A', method: 'signed_doc', fileId: release.id, uses: ['social', 'review'], items: [`file:${pic.id}`, `clip:${clip.id}`] }, NOW)
    const c2 = recordConsent(box, { id: 'c-2', who: 'Release A (review)', method: 'signed_doc', fileId: release.id, uses: ['review'], items: [`order:${order.id}`] }, NOW)
    expect(c1.ok && c2.ok).toBe(true)

    const usages = usagesOf(box, (c1 as { ok: true; consent: Consent }).consent)
    expect(usages.clips.map((c) => c.id)).toEqual(['clip-1'])
    expect(usages.posts.map((p) => p.id)).toEqual(['pitch-1'])
    expect(usages.reviews.map((r) => r.id)).toEqual(['ord-rev-1'])
    expect(usages.liveUrls.map((u) => u.url)).toEqual(expect.arrayContaining(['https://social.example/p/1', 'https://tiktok.example/@shop/1']))

    // Withdraw c-1 -> cascades to c-2 sharing release.id and holds clip, post, and review atomically
    const res = withdrawConsent(box, 'c-1', 'Person asked to remove', NOW + 1000)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.result.withdrawnIds.sort()).toEqual(['c-1', 'c-2'])
    expect(res.result.heldClips).toEqual(['clip-1'])
    expect(res.result.heldPosts).toEqual(['pitch-1'])
    expect(res.result.heldReviews).toEqual(['ord-rev-1'])
    expect(box.one('clip', 'clip-1')!.state).toBe('check')
    expect(box.one('pitch', 'pitch-1')!.state).toBe('draft')
    expect(box.one('order', 'ord-rev-1')!.asked?.show?.yes).toBe(false)

    // Server refuses re-publishing the clip while consent is withdrawn
    const heldClip = box.one('clip', 'clip-1')!
    expect(studioWrites.clip({ me: owner, was: heldClip, now: { ...heldClip, state: 'out' }, here: box, isOwner: () => true, same: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b) } as never)).toBe('unready')

    // Customer review also stays hidden in heardIn even if show.yes were still true
    const heard = heardIn(box, { of: new Map([['item-1', { id: 'item-1' } as never]]) }, DAY)
    expect(heard.get('item-1')?.shown).toHaveLength(0)
    expect(heard.get('item-1')?.held).toBe(1)

    // Audit trail: server forbids deleting consent records
    expect(fileWrites.consent({ me: owner, was: box.one('consent', 'c-1')!, now: null, here: box, same: () => false } as never)).toBe('fixed')
  })

  it('surfaces PII-free expiry notices within notice window and past expiry while live (H-who/H-when)', () => {
    const box = openBox()
    const owner = box.one('person', box.me)!
    box.patch('house', 'house', { consentNoticeDays: 10 })
    const fLive = box.put('file', { id: 'f-live', name: 'post.jpg', folder: null, type: 'image/jpeg', size: 100, by: owner.id, at: NOW, shelf: 'final_posts', url: 'https://social.example/live' })
    const fIdle = box.put('file', { id: 'f-idle', name: 'idle.jpg', folder: null, type: 'image/jpeg', size: 100, by: owner.id, at: NOW })

    // Expires in 5 days -> inside 10-day notice window
    recordConsent(box, { id: 'c-soon', who: 'Secret Person Name', method: 'form', uses: ['social'], until: '2027-01-01', items: [`file:${fIdle.id}`] }, NOW)
    // Expires in 25 days -> outside 10-day window
    recordConsent(box, { id: 'c-far', who: 'Far Person', method: 'form', uses: ['social'], until: '2027-01-21', items: [`file:${fIdle.id}`] }, NOW)
    // Expired yesterday, still live on channel -> must alert
    box.put('consent', { id: 'c-past-live', who: 'Past Live', method: 'form', uses: ['social'], until: '2026-12-26', items: [`file:${fLive.id}`], by: owner.id, at: NOW })
    // Expired yesterday, NOT live anywhere -> must NOT alert
    box.put('consent', { id: 'c-past-idle', who: 'Past Idle', method: 'form', uses: ['social'], until: '2026-12-26', items: [`file:${fIdle.id}`], by: owner.id, at: NOW })

    const notices = expiringConsents(box, owner, DAY)
    expect(notices.noticeDays).toBe(10)
    expect(notices.items.map((i) => i.consentId)).toEqual(['c-past-live', 'c-soon'])
    // Strictly PII-free: no 'who' or fileId leaked in notice object
    expect(JSON.stringify(notices)).not.toContain('Secret Person Name')
  })
})
