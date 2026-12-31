// Engine tests for Outreach (`reach/`): clocks & DST, quiet hours, opt-out server refusal, lint, sequences, fuzzy import, handover, won conversion, and stats.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Chase, type House, type Person, type ReachLead, type Row, type Table, type Thread } from '../workspace/src/base/model.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { callClockState, confirmCallMessage, goodSlots, guessZone, isQuietThere, nextAwakeAt } from '../workspace/src/reach/clock.ts'
import { findOptout, isOptedOut, lintMessage, wrongReach } from '../workspace/src/reach/check.ts'
import { addStep, commitChase, dailySentCount, draftForLead, firstSentence, moveStep, nextStepOf, readyChases, removeStep, renderTemplate, serializeTemplate, splitTemplate, stepCountsOf, updateStep } from '../workspace/src/reach/steps.ts'
import { commitImport, dedupeImport, normalizeName, parseCardText, parseList } from '../workspace/src/reach/import.ts'
import { bookCall, buildDesk, convertWon, handOver, nextUpOf, startReach, statsOf, stopOutreach, togglePitch } from '../workspace/src/reach/queue.ts'

function setup(lang: 'en' | 'vi' = 'en', zone = 'Europe/London') {
  const start = bare({ name: 'Paper Moon', lang, zone, currency: 'GBP' })
  const alice: Person = { id: 'alice', name: 'Alice Chen', role: 'Head', team: 'Outreach', email: 'alice@papermoon.example', access: 'owner' }
  const ben: Person = { id: 'ben', name: 'Ben Hill', role: 'Closer', team: 'Outreach', email: 'ben@papermoon.example', access: 'member', boss: 'alice' }
  const scout: Person = { id: 'scout', name: 'Scout', role: 'Helper', team: 'Agents', email: '', access: 'member', agent: true, boss: 'alice' }
  const leads: Table = {
    id: 'leads', name: 'Leads', one: 'lead', icon: 'Contact', order: 1, by: 'alice', at: 1,
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'phone', name: 'Phone', type: 'phone' },
      { id: 'email', name: 'Email', type: 'email' },
      { id: 'note', name: 'Note', type: 'long' },
    ],
    views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }],
  }
  const box = new Box(memorySource(), { ...start, house: [{ ...start.house![0]!, me: 'alice', lang, zone }], person: [alice, ben, scout], table: [leads], row: [] })
  const addLead = (id: string, name: string, phone?: string, email?: string, note?: string): Row =>
    box.put('row', { id, table: 'leads', order: 1, by: 'alice', at: 1, made: 1, values: { name, ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(note ? { note } : {}) } } as Row)
  return { box, alice, ben, scout, addLead, house: box.one('house', 'house') as House }
}

describe('clocks and DST', () => {
  it('flags multi-zone countries and resolves single-zone countries', () => {
    expect(guessZone('+44 20 7946 0123')).toMatchObject({ zone: 'Europe/London', ambiguous: false })
    expect(guessZone('+1 212 555 0100').ambiguous).toBe(true)
    expect(guessZone('+1 212 555 0100', 'America/New_York')).toMatchObject({ zone: 'America/New_York', ambiguous: false })
  })

  it('wraps quiet hours 21:00–09:00 past midnight', () => {
    // 22:30 UTC in London (winter) is quiet; 08:59 is quiet; 09:00 is awake.
    expect(isQuietThere(Date.parse('2026-01-15T22:30:00Z'), 'Europe/London')).toBe(true)
    expect(isQuietThere(Date.parse('2026-01-15T08:59:00Z'), 'Europe/London')).toBe(true)
    expect(isQuietThere(Date.parse('2026-01-15T09:00:00Z'), 'Europe/London')).toBe(false)
    expect(isQuietThere(Date.parse('2026-01-15T20:59:00Z'), 'Europe/London')).toBe(false)
    const wake = nextAwakeAt(Date.parse('2026-01-15T23:00:00Z'), 'Europe/London')
    expect(new Date(wake).toISOString()).toBe('2026-01-16T09:00:00.000Z')
  })

  it('handles spring DST shift cleanly for New York', () => {
    // On 2026-03-08 US springs forward at 02:00 EST -> 03:00 EDT.
    // 01:30 EST is 06:30 UTC; 09:00 EDT is 13:00 UTC.
    const nightUtc = Date.parse('2026-03-08T06:30:00Z')
    expect(isQuietThere(nightUtc, 'America/New_York')).toBe(true)
    const awakeUtc = nextAwakeAt(nightUtc, 'America/New_York')
    expect(new Date(awakeUtc).toISOString()).toBe('2026-03-08T13:00:00.000Z')
  })

  it('ranks good-for-both call slots first and writes confirmation in their time', () => {
    const { house } = setup('en', 'Europe/London')
    const now = Date.parse('2026-01-15T08:00:00Z')
    const slots = goodSlots(house, 'America/New_York', now, 3)
    expect(slots.length).toBeGreaterThan(0)
    expect(slots[0]!.goodForBoth).toBe(true)
    const msg = confirmCallMessage(Date.parse('2026-01-15T15:00:00Z'), 'America/New_York', 'Europe/London', 'en', 'Maya Patel')
    expect(msg).toContain('Maya')
    expect(msg).toContain('10:00')
    expect(msg).toContain('New York')
    expect(msg).toContain('15:00')
  })

  it('transitions call clock ahead -> now -> needs_outcome -> logged', () => {
    const start = Date.parse('2026-01-15T15:00:00Z')
    const end = start + 30 * 60_000
    expect(callClockState(start, end, false, start - 60_000)).toBe('ahead')
    expect(callClockState(start, end, false, start + 60_000)).toBe('now')
    expect(callClockState(start, end, false, end + 60_000)).toBe('needs_outcome')
    expect(callClockState(start, end, true, end + 60_000)).toBe('logged')
  })
})

describe('opt-out wall and text lint', () => {
  it('blocks empty text, unfilled blanks, and obfuscated promises', () => {
    expect(lintMessage('   ')[0]?.kind).toBe('empty')
    expect(lintMessage('Hi {{name}}, let us talk!')[0]?.kind).toBe('blank')
    expect(lintMessage('Hi [FIRST NAME]')[0]?.kind).toBe('blank')
    expect(lintMessage('We offer guarant33d 1ncome every week!')[0]?.kind).toBe('promise')
    expect(lintMessage('Totally risk-free opportunity')[0]?.kind).toBe('promise')
    expect(lintMessage('Hi Maya, free for 10 minutes on Thursday?')).toEqual([])
  })

  it('enforces server refusal for opted-out people across reach and inbox turn', () => {
    const { box, addLead, alice, ben, scout } = setup()
    addLead('l1', 'Maya Patel', '+44 20 7946 0111', 'maya@example.com')
    const reach = startReach(box, 'l1')
    stopOutreach(box, 'l1', 'Asked not to be contacted')
    expect(isOptedOut(box, { row: 'l1' })).toBe(true)
    expect(findOptout(box, { email: 'MAYA@EXAMPLE.COM' })).toBeTruthy()
    expect(findOptout(box, { phone: '02079460111' })).toBeTruthy()

    const nowReach: ReachLead = {
      ...box.one('reach', 'l1')!,
      log: [{ id: 's1', at: Date.now(), by: ben.id, channel: 'email', opener: 'Hi', words: 'Hi again', status: 'sent' }],
    }
    const here = { one: box.one.bind(box), all: box.all.bind(box) }
    expect(wrongReach(here, ben, box.one('reach', 'l1')!, nowReach)).toBe('stopped')
    expect(wrongReach(here, scout, box.one('reach', 'l1')!, nowReach)).toBe('agent')
    expect(mayWrite(here, ben.id, { of: 'reach', was: box.one('reach', 'l1')!, now: nowReach })).not.toBe(true)

    // Inbox outbound turn to same opted-out person must also be refused by server.
    const th: Thread = box.put('thread', { id: 'th1', wire: 'whatsapp', who: { name: 'Maya', phone: '442079460111' }, row: 'l1', state: 'done', read: {}, at: 1, made: 1 })
    const outTurn = { id: 't1', thread: th.id, way: 'out' as const, by: alice.id, at: Date.now(), words: 'Hey!', state: 'sending' as const }
    expect(mayWrite(here, alice.id, { of: 'turn', was: null, now: outTurn })).not.toBe(true)

    // Opt-out cannot be deleted by agent or non-owner member.
    const oo = box.all('optout')[0]!
    expect(mayWrite(here, scout.id, { of: 'optout', was: oo, now: null })).not.toBe(true)
    expect(mayWrite(here, ben.id, { of: 'optout', was: oo, now: null })).not.toBe(true)
  })
})

describe('steps, drafts, and daily cap', () => {
  it('stops sequence on reply, snooze, or quiet hours and enforces watched->sent', () => {
    const { box, addLead } = setup()
    addLead('l1', 'Sam Lee', '+44 20 7946 0122', 'sam@example.com')
    const chase: Chase = readyChases('en', 'alice', 1)[0]!
    box.put('chase', chase)
    const r = startReach(box, 'l1', { chaseId: chase.id })
    const awakeNow = Date.parse('2026-01-15T12:00:00Z')
    const rEarlier = { ...r, at: awakeNow - 3_600_000 }
    expect(nextStepOf(rEarlier, chase, 'Europe/London', awakeNow)?.dueNow).toBe(true)
    // Quiet hours blocks send.
    const nightNow = Date.parse('2026-01-15T23:00:00Z')
    expect(nextStepOf(rEarlier, chase, 'Europe/London', nightNow)?.quietBlocked).toBe(true)
    // Paused on reply stops sequence immediately.
    expect(nextStepOf({ ...rEarlier, paused: 'replied' }, chase, 'Europe/London', awakeNow)).toBeUndefined()
    // Clearing sent clears watched; watched without sent is refused.
    togglePitch(box, 'l1', 'watched', true)
    expect(box.one('reach', 'l1')?.pitchWatched).toBeUndefined()
    togglePitch(box, 'l1', 'sent', true)
    togglePitch(box, 'l1', 'watched', true)
    expect(box.one('reach', 'l1')?.pitchWatched).toBeTruthy()
    togglePitch(box, 'l1', 'sent', false)
    expect(box.one('reach', 'l1')?.pitchWatched).toBeUndefined()
  })

  it('renders templates, drafts from public info, counts daily sends, and pulls first sentence', () => {
    const { box, addLead, alice } = setup()
    addLead('l1', 'Nina Ortiz', '+44 20 7946 0133', 'nina@example.com', 'Runs indie studio')
    const r = startReach(box, 'l1', { source: 'Partner' })
    const draft = draftForLead({ name: 'Nina Ortiz', source: 'Partner', note: 'Runs indie studio', senderName: alice.name }, 'en')
    expect(draft).toContain('Nina')
    expect(draft).toContain('Partner')
    expect(renderTemplate('Hi {{name}} from {{source}}', { name: 'Nina Ortiz', source: 'Event' })).toBe('Hi Nina from Event')
    expect(firstSentence('Hi Nina! Would you have 10 minutes?')).toBe('Hi Nina!')
    const now = Date.parse('2026-01-15T12:00:00Z')
    box.patch('reach', 'l1', { log: [{ id: newId(), at: now, by: alice.id, channel: 'email', opener: 'Hi Nina!', words: 'Hi Nina!', status: 'sent' }] })
    expect(dailySentCount(box, alice.id, now)).toBe(1)
    expect(r.id).toBe('l1')
  })
})

describe('import, queue order, handover, won conversion, and stats', () => {
  it('detects duplicates written differently, known leads, and stopped contacts', () => {
    const { box, addLead } = setup()
    addLead('known1', 'Trần Minh', '+44 20 7946 0144', 'minh@example.com')
    addLead('stop1', 'Old Lead', '+44 20 7946 0155', 'stop@example.com')
    startReach(box, 'stop1')
    stopOutreach(box, 'stop1', 'no')

    expect(normalizeName('Doe, Jon')).toBe(normalizeName('Jon Doe'))
    expect(normalizeName('Trần Minh')).toBe(normalizeName('Tran Minh'))

    const parsed = parseList('Name,Email,Phone,Source\nJon Doe,jon@example.com,+44 20 7946 0166,Event\n"Doe, Jon",jon2@example.com,+44 20 7946 0177,Event\nTran Minh,,+44 20 7946 0188,Web\nOld Lead,stop@example.com,,Web')
    const checked = dedupeImport(box, parsed)
    expect(checked.map((c) => c.status)).toEqual(['new', 'dup_batch', 'dup_known', 'stopped'])

    const card = parseCardText('Clara Lin\nStudio Producer\nclara@studio.example\n+44 20 7946 0199\n@claralin', 'Expo')
    expect(card).toMatchObject({ name: 'Clara Lin', email: 'clara@studio.example', handle: 'claralin', source: 'Expo' })

    const created = commitImport(box, checked, { source: 'Event' })
    expect(created).toHaveLength(1)
    expect(box.one('reach', created[0]!.id)?.source).toBe('Event')
  })

  it('orders queue: replied first, then outcome, due, quiet 7d, quiet 3d, waiting, closed last', () => {
    const { box, addLead, alice } = setup()
    const now = Date.parse('2026-01-20T12:00:00Z')
    const day = 86_400_000
    for (const [id, name, phone] of [['r1', 'Replied', '+44 20 7946 0101'], ['q3', 'Quiet3', '+44 20 7946 0102'], ['q7', 'Quiet7', '+44 20 7946 0103'], ['w1', 'Wait1', '+44 20 7946 0104'], ['st', 'Stopped', '+44 20 7946 0105']] as const) {
      addLead(id, name, phone, `${id}@example.com`)
      startReach(box, id)
    }
    box.patch('reach', 'r1', { paused: 'replied', log: [{ id: '1', at: now - 1000, by: '', channel: 'email', opener: '', words: 'Yes!', status: 'reply' }] })
    box.patch('reach', 'q3', { log: [{ id: '2', at: now - 4 * day, by: alice.id, channel: 'email', opener: 'Hi', words: 'Hi', status: 'sent' }] })
    box.patch('reach', 'q7', { log: [{ id: '3', at: now - 9 * day, by: alice.id, channel: 'email', opener: 'Hi', words: 'Hi', status: 'sent' }] })
    box.patch('reach', 'w1', { log: [{ id: '4', at: now - 1 * day, by: alice.id, channel: 'email', opener: 'Hi', words: 'Hi', status: 'sent' }] })
    stopOutreach(box, 'st', 'no')

    const desk = buildDesk(box, now)
    expect(desk.map((d) => [d.id, d.bucket])).toEqual([
      ['r1', 'replied'],
      ['q7', 'quiet_7'],
      ['q3', 'quiet_3'],
      ['w1', 'waiting'],
      ['st', 'stopped'],
    ])
  })

  it('hands over with summary, books calendar call, converts Won with start list, and flags small stats', () => {
    const { box, addLead, alice, ben } = setup()
    addLead('l1', 'Kai Sato', '+44 20 7946 0174', 'kai@example.com')
    startReach(box, 'l1', { source: 'Partner' })
    box.patch('reach', 'l1', { log: [{ id: 's1', at: Date.now(), by: alice.id, channel: 'email', opener: 'Hi Kai.', words: 'Hi Kai. Quick note.', status: 'sent' }] })
    togglePitch(box, 'l1', 'sent', true)
    togglePitch(box, 'l1', 'watched', true)
    handOver(box, 'l1', ben.id, 'Interested in spring.')
    expect(box.one('reach', 'l1')?.whose).toBe(ben.id)
    expect(box.one('reach', 'l1')?.handed?.note).toContain('pitch watched')

    const cal = bookCall(box, 'l1', Date.parse('2026-01-22T10:00:00Z'), Date.parse('2026-01-22T10:30:00Z'), 'Call with Kai')
    expect(cal?.id).toBeTruthy()
    expect(box.one('reach', 'l1')?.callDay).toBe(cal?.id)

    const won = convertWon(box, 'l1', 'talent')
    expect(won?.as).toBe('talent')
    const person = box.one('person', won!.refId)
    expect(person?.name).toBe('Kai Sato')
    expect(person?.email).toBe('kai@example.com')
    expect(box.one('stay', won!.refId)?.steps.length).toBeGreaterThan(0)

    const desk = buildDesk(box)
    const stats = statsOf(desk, new Map([[alice.id, alice], [ben.id, ben]]))
    expect(stats.bySource[0]).toMatchObject({ label: 'Partner', written: 1, calls: 1, won: 1, small: true })
    expect(stats.bySender[0]).toMatchObject({ label: 'Alice Chen', written: 1, won: 1, small: true })
    expect(stats.byOpener[0]).toMatchObject({ label: 'Hi Kai.', written: 1, won: 1, small: true })
    expect(stats.overall).toMatchObject({ written: 1, calls: 1, won: 1, rate: 0 })
  })

  it('splits and edits sequence templates without raw braces, tracks per-step counts, and finds nextUp', () => {
    const { box, addLead, alice } = setup()
    const parts = splitTemplate('Hi {{name}}, via {{source}} from {{sender}}.')
    expect(parts.filter((p) => p.kind === 'token').map((p) => p.token)).toEqual(['name', 'source', 'sender'])
    expect(serializeTemplate(parts)).toBe('Hi {{name}}, via {{source}} from {{sender}}.')

    const chase = readyChases('en', alice.id, 100)[0]!
    const added = addStep(chase.steps, 'whatsapp', 'en')
    expect(added).toHaveLength(chase.steps.length + 1)
    const moved = moveStep(added, added.length - 1, 0)
    expect(moved[0]?.id).toBe(added.at(-1)?.id)
    const edited = updateStep(moved, 0, { waitDays: 5, label: 'First ping' })
    expect(edited[0]?.waitDays).toBe(5)
    expect(removeStep(edited, 0)).toHaveLength(chase.steps.length)
    commitChase(box, { ...chase, steps: chase.steps })
    expect(box.one('chase', chase.id)?.name).toBe(chase.name)

    addLead('p1', 'Maya', '+1 212 555 0101', 'm1@example.com')
    addLead('p2', 'Kenji', '+44 20 7946 0175', 'k1@example.com')
    startReach(box, 'p1', { chaseId: chase.id })
    startReach(box, 'p2', { chaseId: chase.id })
    box.patch('reach', 'p1', {
      stepAt: 1,
      log: [
        { id: 's1', at: 100, by: alice.id, channel: 'email', step: chase.steps[0]!.id, opener: 'Hi.', words: 'Hi.', status: 'sent' },
        { id: 'r1', at: 200, by: '', channel: 'email', opener: '', words: 'Sure!', status: 'reply' },
      ],
    })
    const counts = stepCountsOf(chase, box.all('reach'))
    expect(counts[0]).toMatchObject({ standing: 1, answered: 1 })
    expect(counts[1]).toMatchObject({ standing: 1, answered: 0 })

    const next = nextUpOf(buildDesk(box))
    expect(next?.item.id).toBe('p2')
  })
})
