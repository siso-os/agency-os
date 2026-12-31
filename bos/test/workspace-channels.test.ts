// origin: siso build. Tests for Item 2: zero-AI 4-channel copy from recorded public facts with per-fact HTTPS source citations,
// B4 competitor/source-site suppression, N1 source floor, L1 channel lengths, strict two-person rule (K-hai), stale fingerprint
// rejection, and separation from product writes/publishing (K-rieng).
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Copy, Person, Row, Table } from '../workspace/src/base/model.ts'
import {
  CHANNELS, approveChannelDraft, checkChannelDraft, createChannelDraft,
  proposeChannelDraft, publicRecordOf, rejectChannelDraft, type ExternalProvenance,
} from '../workspace/src/marketing/copy/channels.ts'
import { wrongCopy } from '../workspace/src/marketing/may.ts'
import { sample } from '../workspace/src/sample.ts'

const NOW = Date.parse('2026-12-27T12:00:00Z')

function openBox() {
  const held = sample()
  const wares: Table = {
    id: 'wares', name: 'Wares', icon: 'box', one: 'ware', order: 1, views: [], by: 'u', at: 1,
    sell: { price: 'price', words: 'about', facts: ['brand', 'origin', 'power', 'capacity', 'warranty'] },
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'price', name: 'Price', type: 'money', currency: 'GBP' },
      { id: 'cost', name: 'Cost', type: 'number' },
      { id: 'supplier', name: 'Supplier', type: 'text' },
      { id: 'about', name: 'About', type: 'long' },
      { id: 'brand', name: 'Brand', type: 'text' },
      { id: 'origin', name: 'Origin', type: 'text' },
      { id: 'power', name: 'Power', type: 'text' },
      { id: 'capacity', name: 'Capacity', type: 'text' },
      { id: 'warranty', name: 'Warranty', type: 'text' },
      { id: 'maker_url', name: 'Maker URL', type: 'text' },
    ],
  } as Table
  const rows: Row[] = [
    {
      id: 'k1', table: 'wares', by: 'u', at: 1, made: 1, order: 1,
      values: {
        name: 'Electric Kettle 1.7L', price: 8900, cost: 4200, supplier: 'Secret Wholesale Ltd',
        about: 'Stainless steel electric kettle designed for quick daily boiling with concealed element and removable limescale filter.',
        brand: 'NordicBrew', origin: 'Germany', power: '2400 W', capacity: '1.7 L', warranty: '24 months',
        maker_url: 'https://nordicbrew.example/kettle-17',
      },
    } as unknown as Row,
    {
      id: 'k2', table: 'wares', by: 'u', at: 1, made: 1, order: 2,
      values: { name: 'Rival Toaster', price: 4900, brand: 'OtherMaker' },
    } as unknown as Row,
  ]
  held.table = [wares]
  held.row = rows
  held.copy = []
  held.file = []
  return new Box(memorySource(), held)
}

describe('zero-AI cited channel copy builder (item 2)', () => {
  it('excludes cost/supplier fields, cites verified HTTPS sources per fact, and builds all 4 channels cleanly', () => {
    const box = openBox()
    const prov: ExternalProvenance[] = [
      { fieldId: 'power', value: '2400 W', originKind: 'field_ref', url: 'https://specs.nordicbrew.example/k1', label: 'NordicBrew spec sheet' },
      { fieldId: 'capacity', value: '1.7 L', originKind: 'competitor', url: 'https://www.rivalstore.com.vn/kettle', label: 'Rival store' },
      { fieldId: 'origin', value: 'Germany', originKind: 'supplier', url: 'https://supplier.example/sheet.pdf', label: 'Supplier sheet' },
      { fieldId: 'warranty', value: '12 months', originKind: 'field_ref', url: 'https://stale.example/old', label: 'Old warranty page' },
    ]
    const rec = publicRecordOf(box, 'k1', prov)!
    // Private cost/supplier never enter public record
    expect(rec.facts.some((f) => f.fieldId === 'cost' || f.fieldId === 'supplier')).toBe(false)
    // Competitor, supplier, and stale-value field_ref URLs are excluded from citations
    expect(rec.sources.map((s) => s.url)).toEqual(['https://nordicbrew.example/kettle-17', 'https://specs.nordicbrew.example/k1'])
    // Power fact carries its exact verified field source
    expect(rec.facts.find((f) => f.fieldId === 'power')?.source?.url).toBe('https://specs.nordicbrew.example/k1')
    // B4 captures other brands and competitor host root ("rivalstore"), NOT maker's own brand site
    expect(rec.forbiddenNames).toEqual(expect.arrayContaining(['OtherMaker', 'rivalstore']))
    expect(rec.forbiddenNames.some((n) => n.toLowerCase().includes('nordicbrew'))).toBe(false)

    // All 4 channels build and pass deterministic gates cleanly
    for (const ch of CHANNELS) {
      const built = createChannelDraft(box, 'k1', ch, { provenance: prov, now: NOW })
      expect(built.ok).toBe(true)
      if (!built.ok) continue
      expect(built.issues.filter((i) => i.stops)).toEqual([])
      expect(built.draft.sources?.length).toBe(2)
    }
  })

  it('blocks unsourced drafts (N1) and competitor/other-brand names (B4)', () => {
    const box = openBox()
    // Remove maker_url so k1 has zero verified HTTPS sources
    const row = box.one('row', 'k1')!
    box.patch('row', 'k1', { values: { ...row.values, maker_url: '' } })
    const prov: ExternalProvenance[] = [
      { originKind: 'competitor', url: 'https://www.rivalstore.com.vn/kettle', label: 'Competitor' },
    ]
    const rec = publicRecordOf(box, 'k1', prov)!
    expect(rec.sources).toEqual([])

    const draft = createChannelDraft(box, 'k1', 'social', {
      text: 'Electric Kettle 1.7L from NordicBrew beats OtherMaker and rivalstore with 2400 W heating and 1.7 L capacity.',
      provenance: prov,
      now: NOW,
    })
    expect(draft.ok).toBe(true)
    if (!draft.ok) return
    expect(draft.issues.map((i) => i.gate)).toEqual(expect.arrayContaining(['N1', 'B4']))
    // Proposing is strictly blocked
    expect(proposeChannelDraft(box, draft.draft.id, prov)).toMatchObject({ ok: false, stop: 'stops' })
  })

  it('lets a solo owner approve with one yes by default (two-person off), while non-owners still need someone else, and never writes to product row (K-rieng)', () => {
    const box = openBox()
    const owner = box.one('person', box.me)!
    const staff: Person = { ...owner, id: 'p-staff', name: 'Staff Writer', access: 'member', roles: ['m'] }
    box.put('person', staff)
    // Default setting: house.posts?.second is off (undefined)
    expect(box.one('house', 'house')?.posts?.second).toBeUndefined()

    const beforeAbout = box.one('row', 'k1')!.values.about
    const created = createChannelDraft(box, 'k1', 'short_desc', { now: NOW })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(proposeChannelDraft(box, created.draft.id)).toEqual({ ok: true })

    // Solo owner can approve their own draft in one yes (server rule + client helper agree)
    const proposed = box.one('copy', created.draft.id)!
    expect(wrongCopy(owner, proposed, { ...proposed, state: 'yes', said: { by: owner.id, at: NOW + 100 } }, box)).toBeUndefined()
    expect(approveChannelDraft(box, created.draft.id, { now: NOW + 100 })).toEqual({ ok: true })
    expect(box.one('copy', created.draft.id)!.state).toBe('yes')
    expect(box.one('row', 'k1')!.values.about).toBe(beforeAbout)

    // Non-owner staff still cannot self-approve even when two-person-for-owners is off
    box.me = staff.id
    const staffDraft = createChannelDraft(box, 'k1', 'social', { now: NOW + 200 })
    expect(staffDraft.ok).toBe(true)
    if (!staffDraft.ok) return
    expect(proposeChannelDraft(box, staffDraft.draft.id)).toEqual({ ok: true })
    const staffProposed = box.one('copy', staffDraft.draft.id)!
    expect(approveChannelDraft(box, staffDraft.draft.id, { now: NOW + 300 })).toEqual({ ok: false, stop: 'own' })
    expect(wrongCopy(staff, staffProposed, { ...staffProposed, state: 'yes', said: { by: staff.id, at: NOW + 300 } }, box)).toBe('own')
    // Owner can approve the staff draft
    box.me = owner.id
    expect(approveChannelDraft(box, staffDraft.draft.id, { now: NOW + 400 })).toEqual({ ok: true })
  })

  it('enforces two-person rule when enabled (house.posts.second = true), stale-record fingerprint rejection, and never writes to product row (K-rieng)', () => {
    const box = openBox()
    box.patch('house', 'house', { posts: { second: true } })
    const owner = box.one('person', box.me)!
    const reviewer: Person = { ...owner, id: 'p-colleague', name: 'Colleague' }
    box.put('person', reviewer)

    const created = createChannelDraft(box, 'k1', 'short_desc', { now: NOW })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(proposeChannelDraft(box, created.draft.id)).toEqual({ ok: true })

    // With two-person rule ON, creator/proposer (even owner!) cannot approve their own draft -> 'own'
    expect(approveChannelDraft(box, created.draft.id, { now: NOW + 100 })).toEqual({ ok: false, stop: 'own' })
    const proposed = box.one('copy', created.draft.id)!
    expect(wrongCopy(owner, proposed, { ...proposed, state: 'yes', said: { by: owner.id, at: NOW + 100 } }, box)).toBe('own')

    // Edit product fact after proposal -> colleague approval rejected as 'stale'
    const beforeAbout = box.one('row', 'k1')!.values.about
    box.patch('row', 'k1', { values: { ...box.one('row', 'k1')!.values, power: '2200 W' } })
    box.me = reviewer.id
    expect(approveChannelDraft(box, created.draft.id, { now: NOW + 200 })).toEqual({ ok: false, stop: 'stale' })

    // Rebuild fresh draft as owner, propose, then colleague approves -> approved without modifying product row
    box.me = owner.id
    const fresh = createChannelDraft(box, 'k1', 'short_desc', { now: NOW + 300 })
    expect(fresh.ok).toBe(true)
    if (!fresh.ok) return
    expect(proposeChannelDraft(box, fresh.draft.id)).toEqual({ ok: true })

    box.me = reviewer.id
    expect(approveChannelDraft(box, fresh.draft.id, { now: NOW + 400 })).toEqual({ ok: true })
    expect(box.one('copy', fresh.draft.id)!.state).toBe('yes')
    expect(box.one('row', 'k1')!.values.about).toBe(beforeAbout)

    // Rejecting requires a reason
    box.me = owner.id
    const social = createChannelDraft(box, 'k1', 'social', { now: NOW + 500 })
    expect(social.ok).toBe(true)
    if (!social.ok) return
    expect(proposeChannelDraft(box, social.draft.id)).toEqual({ ok: true })
    expect(rejectChannelDraft(box, social.draft.id, '  ')).toBe(false)
    expect(rejectChannelDraft(box, social.draft.id, 'Tighten opening line')).toBe(true)
    expect(box.one('copy', social.draft.id)?.said?.no).toBe('Tighten opening line')
  })
})
