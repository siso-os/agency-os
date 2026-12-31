// origin: siso build. Tests for selling-platform statement reconciliation, CSV parsing, server release wall, unknown kinds, timezone gate, and discrepancy holds.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Statement } from '../workspace/src/base/model.ts'
import { compareDiscrepancy, holdText, kindOfLine, parsePlatformCsv, parsePlatformStatement, reconcileStatement, releaseHold } from '../workspace/src/bank/statement.ts'
import { mayWrite, sees } from '../workspace/src/server/sight.ts'

describe('platform statement reconciliation', () => {
  it('keeps unknown kinds as other and never folds buyer words into the kind', () => {
    expect(kindOfLine('Tip from alex for private message', 50)).toBe('tip')
    expect(kindOfLine('Private session from alex fee paid', 50)).toBe('private')
    expect(kindOfLine('Sale from bob refund note', 50)).toBe('sale')
    expect(kindOfLine('Mystery bonus', 40)).toBe('other')
    expect(kindOfLine('Sale from bob', -20)).toBe('refund')
    expect(kindOfLine('Platform fee', -15)).toBe('fee')
  })

  it('parses grouped days, names unknown labels, and refuses missing columns', () => {
    expect(parsePlatformStatement([])).toEqual({ ok: false, why: 'empty' })
    expect(parsePlatformStatement([['type', 'units']])).toEqual({ ok: false, why: 'no-date-column' })
    expect(parsePlatformStatement([['date', 'type']])).toEqual({ ok: false, why: 'no-amount-column' })
    const parsed = parsePlatformStatement([
      ['Date', 'Kind', 'Units', 'Amount'],
      ['2026-04-01', 'Sale', '100', '10.00'],
      ['2026-04-01', 'Private session', '50', '5.00'],
      ['2026-04-01', 'Mystery reward', '25', '2.50'],
      ['2026-04-01', 'Chargeback', '-10', '-1.00'],
    ])
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.unknownLabels).toEqual(['Mystery reward'])
    expect(parsed.days.map((d) => ({ action: d.action, units: d.units }))).toEqual([
      { action: 'other', units: 25 },
      { action: 'primary', units: 100 },
      { action: 'private', units: 50 },
      { action: 'refund', units: -10 },
    ])
  })

  it('gates daily verdicts behind timezone verification and separates non-primary totals', () => {
    const stated = [
      { day: '2026-04-01', action: 'primary' as const, units: 100, cents: 1000, kinds: { sale: 100 } },
      { day: '2026-04-01', action: 'private' as const, units: 40, cents: 400, kinds: { private: 40 } },
      { day: '2026-04-01', action: 'other' as const, units: 15, cents: 150, kinds: { other: 15 } },
    ]
    const unverified = reconcileStatement({ source: 's', dayVerified: false, stated, countedByDay: { '2026-04-01': 100 } })
    expect(unverified.verdict).toEqual({ tone: 'pending', text: 'pending_timezone', diff: null })
    expect(unverified.others).toEqual([{ action: 'private', units: 40 }, { action: 'other', units: 15 }])
    expect(unverified.unknownKinds).toBe(true)
    const verified = reconcileStatement({ source: 's', dayVerified: true, stated, countedByDay: { '2026-04-01': 100 } })
    expect(verified.verdict).toEqual({ tone: 'ok', text: 'matches', diff: 0 })
    expect(verified.hold).toBeNull()
  })

  it('holds on differences or missing provider credit, and requires a named person with a reason to release', () => {
    expect(compareDiscrepancy('100.00', { events: 2, units: '100.00' }, { events: 2, nullAmount: 0 })).toBeNull()
    const gap = compareDiscrepancy('0', { events: 2, units: '0' }, { events: 0, nullAmount: 0 })
    expect(gap).toMatchObject({ gap: 'none', events: 2 })
    expect(holdText(gap!, 'en')).toContain('not the same as nothing sold')
    const nullAmt = compareDiscrepancy('100', { events: 1, units: '100' }, { events: 3, nullAmount: 1 })
    expect(nullAmt).toMatchObject({ gap: 'null-amount', gapCount: 1 })
    const diff = compareDiscrepancy('100.10', { events: 2, units: '100.25' })!
    expect(diff.diffUnits).toBe('+0.15')
    expect(releaseHold(diff, '', 'ok')).toEqual({ error: 'person' })
    expect(releaseHold(diff, 'owner', ' ')).toEqual({ error: 'note' })
    expect(releaseHold(diff, 'owner', 'checked pdf', 99)).toMatchObject({ by: 'owner', note: 'checked pdf', at: 99 })
  })

  it('reads CSV text with BOM, sep=, semicolons, quotes, and both decimal marks', () => {
    const eu = '\uFEFFsep=;\nDate;Kind;Units;Amount\n2026-04-01;"Sale; ""priority""";1.200;"1.234,56"\n2026-04-01;"Mystery bonus; promo";25;"12,50"\n'
    const parsedEu = parsePlatformCsv(eu)
    expect(parsedEu.ok).toBe(true)
    if (!parsedEu.ok) return
    expect(parsedEu.unknownLabels).toEqual(['Mystery bonus; promo'])
    expect(parsedEu.days).toEqual([
      { day: '2026-04-01', action: 'other', units: 25, cents: 1250, kinds: { other: 25 } },
      { day: '2026-04-01', action: 'primary', units: 1200, cents: 123456, kinds: { sale: 1200 } },
    ])

    const us = 'Date,Kind,Units,Amount\n2026-04-02,"Tip, morning",100,"1,234.56"\n'
    const parsedUs = parsePlatformCsv(us)
    expect(parsedUs.ok).toBe(true)
    if (!parsedUs.ok) return
    expect(parsedUs.days).toEqual([
      { day: '2026-04-02', action: 'primary', units: 100, cents: 123456, kinds: { tip: 100 } },
    ])
  })

  it('enforces server release wall: only books role, named by, non-empty note, once', () => {
    const owner: Person = { id: 'owner', name: 'Owner', role: '', team: '', email: 'o@x.example', access: 'owner' }
    const member: Person = { id: 'sam', name: 'Sam', role: '', team: '', email: 's@x.example', access: 'member' }
    const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'USD' }), person: [owner, member] })
    const here = { one: box.one.bind(box), all: box.all.bind(box) } as never
    const base: Statement = {
      id: 'st-1',
      account: 'acc-1',
      name: 'Store payout',
      format: 'csv',
      from: '2026-04-01',
      until: '2026-04-01',
      many: 1,
      twice: 0,
      by: 'owner',
      at: 10,
      platform: {
        source: 'Store',
        dayVerified: true,
        stated: [{ day: '2026-04-01', action: 'primary', units: 100, cents: 1000, kinds: { sale: 100 } }],
        countedByDay: { '2026-04-01': 105 },
        unknownLabels: [],
      },
    }
    const released: Statement = { ...base, platform: { ...base.platform!, release: { by: 'owner', note: 'checked pdf', at: 20 } } }
    // Non-books member cannot see or release platform statements.
    expect(sees(here, 'sam', 'statement', base)).toBe(false)
    expect(sees(here, 'owner', 'statement', base)).toBe(true)
    // Creation cannot spoof author or pre-set a release.
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: null, now: { ...base, by: 'sam' } } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: null, now: released } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: null, now: base } as never)).toBe(true)
    // Release requires books role, matching by, non-empty note, no other edits, and may happen only once.
    expect(mayWrite(here, 'sam', { of: 'statement', item: 'st-1', was: base, now: { ...base, platform: { ...base.platform!, release: { by: 'sam', note: 'ok', at: 20 } } } } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: base, now: { ...base, platform: { ...base.platform!, release: { by: 'sam', note: 'ok', at: 20 } } } } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: base, now: { ...base, platform: { ...base.platform!, release: { by: 'owner', note: '   ', at: 20 } } } } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: base, now: { ...released, name: 'Edited' } } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: base, now: { ...released, platform: { ...released.platform!, dayVerified: false } } } as never)).not.toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: base, now: released } as never)).toBe(true)
    expect(mayWrite(here, 'owner', { of: 'statement', item: 'st-1', was: released, now: { ...released, platform: { ...released.platform!, release: { by: 'owner', note: 'changed', at: 30 } } } } as never)).not.toBe(true)
  })
})
