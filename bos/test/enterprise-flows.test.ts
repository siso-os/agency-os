// Made-up people, clients and money. Every rule is shown working, then shown refusing what was planted against it.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { clientScope, consentGate, offboarding, payouts, purposeUploads, Refusal, settlement } from '../workspace/src/enterprise/index.ts'

const code = (act: () => unknown): string => {
  try { act() } catch (error) { if (error instanceof Refusal) return error.code; throw error }
  return 'went through'
}
const NOW = 1_800_000_000_000, HOUR = 3_600_000

describe('a team sees only the clients it is given', () => {
  const rows: { id: string; clients: string[]; shared?: boolean; text: string; amount: bigint; currency: string }[] = [
    { id: 'r1', clients: ['north'], text: 'Bread order', amount: 100n, currency: 'EUR' },
    { id: 'r2', clients: ['south'], text: 'Bread order, secret merger', amount: 9000n, currency: 'EUR' },
    { id: 'r3', clients: ['north', 'south'], text: 'Bread for both', amount: 70n, currency: 'EUR' },
    { id: 'r4', clients: ['south'], text: 'Phở order', amount: 5n, currency: 'CHF' },
    { id: 'r5', clients: [], text: 'Bread nobody claimed', amount: 1n, currency: 'EUR' },
    { id: 'r6', clients: [], shared: true, text: 'Bread day for the team', amount: 2n, currency: 'EUR' },
    { id: 'r7', clients: ['north'], text: 'Bread again', amount: 30n, currency: 'EUR' },
  ]
  const text = (row: { text: string }) => row.text, money = (row: { amount: bigint; currency: string }) => ({ amountMinor: row.amount, currency: row.currency })
  const assigned = [{ member: 'bo', client: 'north', from: 0 }, { member: 'cy', client: 'south', from: 0, until: NOW }]
  const bo = clientScope.scopeOf({ id: 'bo', active: true }, assigned, NOW), boss = clientScope.scopeOf({ id: 'an', active: true, all: true }, [], NOW)

  it('in lists, counts and totals, with a row of two clients hidden unless both are theirs', () => {
    expect(clientScope.visible(bo, rows).map(row => row.id)).toEqual(['r1', 'r6', 'r7'])
    expect(clientScope.count(bo, rows)).toBe(3); expect(clientScope.count(boss, rows)).toBe(7)
    expect([...clientScope.totals(bo, rows, money)]).toEqual([['EUR', 132n]])
    expect([...clientScope.totals(boss, rows, money).keys()]).toEqual(['EUR', 'CHF'])
  })
  it('leaks nothing through a search: not its total, its pages, its cursor or its words', () => {
    const with_ = clientScope.search(bo, rows, 'bread', text, { limit: 2 }), without = clientScope.search(bo, clientScope.visible(boss, rows).filter(row => !row.clients.includes('south')), 'bread', text, { limit: 2 })
    expect(with_).toEqual(without); expect(with_).toMatchObject({ total: 3, next: 'r6' })
    expect(clientScope.search(bo, rows, 'bread', text, { limit: 2, after: 'r6' })).toMatchObject({ hits: [{ id: 'r7' }], total: 3, next: null })
    expect(clientScope.search(bo, rows, 'secret merger', text)).toEqual(clientScope.search(bo, rows, 'no such words', text))
    const probe = (after: string) => code(() => clientScope.search(bo, rows, 'bread', text, { after }))
    expect([probe('r2'), probe('r99')]).toEqual(['BAD_CURSOR', 'BAD_CURSOR'])
    expect(clientScope.search(boss, rows, 'PHO', text).hits.map(row => row.id)).toEqual(['r4'])
  })
  it('gives a hidden row and one that never was the same answer', () => {
    expect([clientScope.open(bo, rows, 'r2'), clientScope.open(bo, rows, 'r99')]).toEqual([null, null]); expect(clientScope.open(bo, rows, 'r1')?.id).toBe('r1')
  })
  it('keeps hidden clients out of the news and off its badge', () => {
    const news = [{ id: 'n1', clients: ['north'], at: 1 }, { id: 'n2', clients: ['south'], at: 3 }, { id: 'n3', clients: ['north', 'south'], at: 4 }, { id: 'n4', clients: ['north'], at: 2, read: true }]
    expect(clientScope.feed(bo, news)).toMatchObject({ items: [{ id: 'n4' }, { id: 'n1' }], unread: 1 })
  })
  it('ends with the assignment, and shows somebody who left nothing at all', () => {
    expect(clientScope.count(clientScope.scopeOf({ id: 'cy', active: true }, assigned, NOW - 1), rows)).toBe(3)
    expect(clientScope.visible(clientScope.scopeOf({ id: 'cy', active: true }, assigned, NOW), rows).map(row => row.id)).toEqual(['r6'])
    expect(clientScope.count(clientScope.scopeOf({ id: 'an', active: false, all: true }, assigned, NOW), rows)).toBe(0)
  })
})

describe('somebody leaves', () => {
  const store = () => {
    const kept = new Map<string, string>(), locked: string[] = []
    return { kept, locked, port: {
      read: async (person: string) => kept.get(person) ?? null,
      commit: async (person: string, ledger: string) => { kept.set(person, ledger); locked.push(person) },
      save: async (person: string, ledger: string) => { kept.set(person, ledger) },
    } }
  }
  const input = { person: 'bo', by: 'an', at: NOW, services: ['chat', 'files', 'mail'] }

  it('sign-in is off in the same step, and no page can say "everywhere" while one service is still open', async () => {
    const { port, locked } = store(), ledger = await offboarding.leave(port, input)
    expect(locked).toEqual(['bo'])
    expect(offboarding.statusOf(ledger)).toMatchObject({ signIn: 'disabled', everywhere: false, pending: ['chat', 'files', 'mail'] })
    let up = false
    const revokers = { chat: async () => 'chat-1', files: async () => { if (!up) throw new Error('no answer'); return 'files-1' } }
    const after = await offboarding.carryOn(port, 'bo', revokers, () => NOW + 1), status = offboarding.statusOf(after)
    expect(status).toMatchObject({ everywhere: false, revoked: ['chat'], failed: ['files', 'mail'], pending: [] })
    expect(status.words).toBe('Sign-in here is off. Did not work yet, will be tried again: files, mail.')
    up = true
    // Too soon: nothing is asked again. Later, after a restart, it goes on from what was stored.
    expect(offboarding.statusOf(await offboarding.carryOn(port, 'bo', revokers, () => NOW + 2)).failed).toEqual(['files', 'mail'])
    const all = await offboarding.carryOn(port, 'bo', { ...revokers, mail: async () => 'mail-1' }, () => NOW + HOUR)
    expect(offboarding.statusOf(all)).toMatchObject({ everywhere: true, words: 'Signed out everywhere.' })
  })
  it('a service that answers without proof has not let go, and a proof stands against a late failure', async () => {
    const { port } = store(); await offboarding.leave(port, { ...input, services: ['chat'] })
    const empty = await offboarding.carryOn(port, 'bo', { chat: async () => ' ' }, () => NOW)
    expect(offboarding.statusOf(empty).failed).toEqual(['chat'])
    expect(code(() => offboarding.answered(empty, 'chat', { at: NOW, receipt: '' }))).toBe('NO_RECEIPT')
    const done = offboarding.answered(empty, 'chat', { at: NOW, receipt: 'c-1' })
    expect(offboarding.answered(done, 'chat', { at: NOW + 1, why: 'late' })).toBe(done)
    expect(code(() => offboarding.answered(done, 'door', { at: NOW, receipt: 'x' }))).toBe('UNKNOWN_SERVICE')
  })
  it('a second press shuts sign-in again and forgets no answer; a stop halfway loses nothing', async () => {
    const { port, locked } = store(); await offboarding.leave(port, input)
    const cut = { ...port, save: async (person: string, text: string) => { await port.save(person, text); throw new Error('power cut') } }
    await expect(offboarding.carryOn(cut, 'bo', { chat: async () => 'chat-1' }, () => NOW)).rejects.toThrow('power cut')
    expect(offboarding.statusOf(await offboarding.leave(port, input))).toMatchObject({ revoked: ['chat'], pending: ['files', 'mail'] }); expect(locked).toEqual(['bo', 'bo'])
  })
  it('a stored ledger that claims more than it can prove is refused', () => {
    const forged = (services: unknown) => JSON.stringify({ person: 'bo', by: 'an', at: NOW, signIn: 'disabled', services })
    expect(code(() => offboarding.restore(forged([{ service: 'chat', state: 'revoked', tries: 1, at: NOW }])))).toBe('NO_RECEIPT')
    expect(code(() => offboarding.restore(forged([{ service: 'chat', state: 'fine', tries: 1 }])))).toBe('BAD_LEDGER')
    expect(code(() => offboarding.restore('{'))).toBe('BAD_LEDGER')
    expect(code(() => offboarding.offboard({ ...input, by: 'BO' }))).toBe('SELF_OFFBOARD')
  })
})

describe('a file over 25 MB, for a named purpose', () => {
  const MB = 1024 * 1024, sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
  const file = (head: number[] | string, size: number, tail = '') => { const bytes = Buffer.alloc(size, 7); bytes.set(typeof head === 'string' ? Buffer.from(head, 'latin1') : head); bytes.write(tail, size - tail.length, 'latin1'); return bytes }
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], MP4 = '\0\0\0\x18ftypisom', ZIP_END = 'PK\x05\x06' + '\0'.repeat(18)
  const plan = (purpose: string, type: string, bytes: Uint8Array, over = {}) => purposeUploads.planUpload({ purpose, type, name: 'a.bin', size: bytes.length, sha256: sha(bytes), ...over })
  const send = (purpose: string, type: string, bytes: Uint8Array) => {
    const p = plan(purpose, type, bytes), gate = new purposeUploads.UploadGate(p)
    for (let n = 0; n < p.pieces; n++) gate.piece(n, bytes.subarray(n * p.pieceBytes, (n + 1) * p.pieceBytes))
    return gate.finish()
  }

  it('comes in pieces and is whole at the end', () => {
    const film = file(MP4, 30 * MB)
    expect(plan('video', 'video/mp4', film)).toMatchObject({ pieces: 4, pieceBytes: 8 * MB })
    expect(send('video', 'video/mp4', film)).toEqual({ type: 'video/mp4', size: 30 * MB, sha256: sha(film) })
    expect(send('avatar', 'image/png', file(PNG, 900)).size).toBe(900)
    expect(send('document', 'text/csv', Buffer.from('name,sum\nBánh mì,3\n')).type).toBe('text/csv')
    expect(send('document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', file('PK\x03\x04', 5000, ZIP_END)).size).toBe(5000)
    expect(send('evidence', 'application/pdf', file('%PDF-1.7 /RC (<body xmlns="x"><script>)', 5000)).size).toBe(5000)
  })
  it('is refused before a byte is sent: purpose, type, size and name', () => {
    const small = file(PNG, 100)
    expect(code(() => plan('anything', 'image/png', small))).toBe('UNKNOWN_PURPOSE'); expect(code(() => plan('constructor', 'image/png', small))).toBe('UNKNOWN_PURPOSE')
    for (const type of ['image/svg+xml', 'text/html', '', 'application/pdf']) expect(code(() => plan('avatar', type, small)), type).toBe('TYPE_NOT_ALLOWED')
    expect(code(() => plan('avatar', 'image/png', small, { size: 5 * MB + 1 }))).toBe('TOO_LARGE'); expect(code(() => plan('avatar', 'image/png', small, { size: 5 * MB }))).toBe('went through')
    for (const size of [0, -1, 1.5, NaN]) expect(code(() => plan('avatar', 'image/png', small, { size }))).toBe('BAD_SIZE')
    expect(code(() => plan('avatar', 'image/png', small, { name: '../a.png' }))).toBe('BAD_NAME')
  })
  it('is refused when its first bytes are something else, whatever it is called', () => {
    for (const [type, bytes] of [['image/png', file('MZ', 500)], ['image/png', file([0xff, 0xd8, 0xff], 500)], ['image/jpeg', file('<html>', 500)], ['image/webp', file('RIFF\0\0\0\0WAVE', 500)]] as const) expect(code(() => send('avatar', type, bytes))).toBe('TYPE_MISMATCH')
    expect(code(() => send('video', 'video/mp4', file('\0\0\0\x18ftypheic', 500)))).toBe('TYPE_MISMATCH')
    expect(code(() => send('document', 'text/csv', Buffer.from('a,b\0c')))).toBe('TYPE_MISMATCH')
  })
  it('is refused when it is two things at once, also where two pieces meet', () => {
    expect(code(() => send('avatar', 'image/png', file(PNG, 5000, ZIP_END)))).toBe('POLYGLOT')
    expect(code(() => send('avatar', 'image/png', file(PNG, 5000, '<script>steal()</script>')))).toBe('POLYGLOT')
    expect(code(() => send('avatar', 'image/png', file(Buffer.concat([Buffer.from(PNG), Buffer.from('  %PDF-1.4')]).toString('latin1'), 5000)))).toBe('POLYGLOT')
    expect(code(() => send('avatar', 'image/png', file(Buffer.concat([Buffer.from(PNG), Buffer.from('<!DOCTYPE html>')]).toString('latin1'), 5000)))).toBe('POLYGLOT')
    // 25 MB and ten bytes more: the last piece is short, and the archive's closing record lies across the cut before it.
    expect(code(() => send('video', 'video/mp4', file(MP4, 32 * MB + 10, ZIP_END)))).toBe('POLYGLOT')
  })
  it('stops at the first byte too many, at a piece out of turn and at a changed file, and stays stopped', () => {
    const film = file(MP4, 26 * MB), p = plan('video', 'video/mp4', film), gate = () => new purposeUploads.UploadGate(p), first = film.subarray(0, p.pieceBytes)
    const long = gate(); expect(code(() => long.piece(0, film.subarray(0, p.pieceBytes + 1)))).toBe('TOO_LARGE'); expect(code(() => long.piece(0, first))).toBe('TOO_LARGE')
    expect(code(() => gate().piece(1, first))).toBe('PIECE_ORDER'); expect(code(() => gate().piece(0, first.subarray(1)))).toBe('PIECE_SHORT')
    const twice = gate(); twice.piece(0, first); expect(code(() => twice.piece(0, first))).toBe('PIECE_ORDER')
    const early = gate(); early.piece(0, first); expect(code(() => early.finish())).toBe('INCOMPLETE')
    const small = file(PNG, 100), other = new purposeUploads.UploadGate(plan('avatar', 'image/png', small, { sha256: 'a'.repeat(64) })); other.piece(0, small); expect(code(() => other.finish())).toBe('DIGEST_MISMATCH')
  })
})

describe('staff are paid for what they can show', () => {
  const A = 'a'.repeat(64), B = 'b'.repeat(64)
  const said = { id: 'c1', kind: 'sale' as const, staff: 'bo', by: 'bo', amountMinor: 12_50n, currency: 'EUR', evidence: [{ uri: 'files/abc', sha256: A }], at: NOW }
  const yes = { by: 'an', at: NOW + 1, saw: [A] }

  it('declared, looked at by somebody else, payable, paid', () => {
    const claim = payouts.declare(said); expect(claim.state).toBe('declared'); expect(code(() => payouts.assertPayable(claim))).toBe('NOT_PAYABLE')
    const ready = payouts.approve(claim, yes); expect(ready.state).toBe('payable')
    const fix = payouts.approve(payouts.declare({ ...said, id: 'c2', kind: 'adjustment', amountMinor: -50n, note: 'Counted twice', evidence: [{ uri: 'https://files.example/x.png', sha256: B }] }, [ready]), { ...yes, saw: [B] })
    expect([...payouts.payableTotals([ready, fix, payouts.declare({ ...said, id: 'c3' })])].map(([who, sums]) => [who, [...sums]])).toEqual([['bo', [['EUR', 1200n]]]])
    expect(payouts.paid(ready, { at: NOW + 2, receipt: 'bank-1' }).state).toBe('paid')
    expect(code(() => payouts.paid(payouts.paid(ready, { at: NOW, receipt: 'x' }), { at: NOW, receipt: 'x' }))).toBe('NOT_PAYABLE')
  })
  it('nobody says yes to their own, however they spell themselves', () => {
    for (const by of ['bo', 'BO', 'ｂｏ']) expect(code(() => payouts.approve(payouts.declare(said), { ...yes, by })), by).toBe('SELF_APPROVAL')
    const forFriend = payouts.declare({ ...said, by: 'cy' })
    expect(code(() => payouts.approve(forFriend, { ...yes, by: 'cy' }))).toBe('SELF_APPROVAL'); expect(code(() => payouts.approve(forFriend, { ...yes, by: 'bo' }))).toBe('SELF_APPROVAL')
    expect(code(() => payouts.approve(payouts.declare(said), { ...yes, by: 'bo ' }))).toBe('BAD_ID')
  })
  it('no picture, a picture used before, or one that was swapped is no claim', () => {
    expect(code(() => payouts.declare({ ...said, evidence: [] }))).toBe('NO_EVIDENCE')
    for (const uri of ['javascript:alert(1)', 'data:image/png;base64,AA', 'http://plain.example/a', '/etc/passwd', 'files/../key']) expect(code(() => payouts.declare({ ...said, evidence: [{ uri, sha256: A }] })), uri).toBe('BAD_EVIDENCE')
    const claim = payouts.declare(said)
    expect(code(() => payouts.declare({ ...said, id: 'c9' }, [claim]))).toBe('EVIDENCE_REUSED')
    const no = payouts.refuse(claim, { by: 'an', at: NOW, why: 'Too dark to read' }); expect(code(() => payouts.declare({ ...said, id: 'c9' }, [no]))).toBe('went through')
    for (const saw of [[], [B], [A, A]]) expect(code(() => payouts.approve(claim, { ...yes, saw }))).toBe('EVIDENCE_CHANGED')
  })
  it('the word payable in a row is not believed', () => {
    const row = { ...payouts.declare(said), state: 'payable' as const }
    expect(code(() => payouts.assertPayable({ ...row, approved: { by: 'bo', at: NOW, saw: [A] } }))).toBe('SELF_APPROVAL')
    expect(code(() => payouts.assertPayable({ ...row, evidence: [], approved: { by: 'an', at: NOW, saw: [] } }))).toBe('NO_EVIDENCE')
    expect(code(() => payouts.assertPayable({ ...row, approved: undefined } as never))).toBe('NOT_PAYABLE')
    for (const amountMinor of [0n, -1n, 12.5 as never]) expect(code(() => payouts.declare({ ...said, amountMinor }))).toBe('BAD_MONEY')
  })
})

describe('an invoice in several currencies', () => {
  const quote = { quoteId: 'q1', baseCurrency: 'EUR', quoteCurrency: 'USD', rateNumerator: 11n, rateDenominator: 10n, asOfMs: NOW - HOUR, source: 'bank' }
  const sale = (saleId: string, currency: string, netAmountMinor: bigint) => ({ saleId, settledAtMs: NOW - 2 * HOUR, status: 'settled' as const, currency, netAmountMinor })
  const input = { invoiceId: 'i1', partnerId: 'p1', period: { startMs: NOW - 24 * HOUR, endMs: NOW }, issuedAtMs: NOW, invoiceCurrency: 'USD', shareBps: 2000, sales: [sale('s1', 'EUR', 1001n), sale('s2', 'USD', 999n)], fxQuotes: [quote], fxPolicy: { maxAgeMs: 2 * HOUR } }

  it('is whole minor units from the first sale to the settlement', () => {
    const invoice = settlement.invoicePeriodShare(input), settled = settlement.settleInvoice(invoice, { settledAtMs: NOW, maxAgeMs: 2 * HOUR })
    // 1001 at 11/10 is 1101.1, so 1101; with 999 that is 2100, and a fifth of it 420.
    expect(settled).toMatchObject({ amountMinor: 420n, currency: 'USD', quoteIds: ['q1'] })
  })
  it('refuses an old rate when it is made, and again when it is settled', () => {
    const at = (asOfMs: number) => code(() => settlement.invoicePeriodShare({ ...input, fxQuotes: [{ ...quote, asOfMs }] }))
    expect([at(NOW - 2 * HOUR), at(NOW - 2 * HOUR - 1)]).toEqual(['went through', 'STALE_FX_RATE'])
    const invoice = settlement.invoicePeriodShare(input), settle = (settledAtMs: number) => code(() => settlement.settleInvoice(invoice, { settledAtMs, maxAgeMs: 2 * HOUR }))
    expect([settle(NOW + HOUR), settle(NOW + HOUR + 1), settle(NOW - 1)]).toEqual(['went through', 'STALE_FX_RATE', 'BAD_CLOCK'])
    expect(settlement.staleQuotes([quote], NOW + HOUR + 1, 2 * HOUR)).toEqual([quote])
  })
  it('has no rate, no invoice; and lines that were changed do not settle', () => {
    expect(code(() => settlement.invoicePeriodShare({ ...input, fxQuotes: [] }))).toBe('FX_RATE_MISSING')
    const invoice = settlement.invoicePeriodShare(input)
    expect(code(() => settlement.settleInvoice({ ...invoice, totalShareMinor: 421n }, { settledAtMs: NOW, maxAgeMs: 2 * HOUR }))).toBe('TOTAL_MISMATCH')
    const same = settlement.invoicePeriodShare({ ...input, sales: [sale('s2', 'USD', 999n)], fxQuotes: [] })
    expect(settlement.settleInvoice(same, { settledAtMs: NOW + 999 * HOUR, maxAgeMs: 0 }).amountMinor).toBe(200n)
  })
})

describe('a yes is asked for again right before it is used', () => {
  const floor = { DE: 'double_opt_in', VN: 'opt_in', XX: 'blocked' } as const
  const job = { id: 'j1', person: 'kim', purpose: 'offers', queuedAt: NOW }, given = { level: 'double_opt_in' as const, purposes: ['offers'], givenAt: NOW - HOUR }
  const live = (consent: () => consentGate.Consent | null, region = 'DE' as string | null) => ({ consent: async () => consent(), region: async () => region, now: () => NOW + HOUR })

  it('goes when it still stands, and stops in the middle when it is taken back', async () => {
    const sent: string[] = []; let now: consentGate.Consent = given
    const steps = ['one', 'two', 'three'].map(word => async () => { sent.push(word); if (word === 'two') now = { ...given, revokedAt: NOW + 5 } })
    expect(await consentGate.runGated(job, steps, live(() => now), floor)).toEqual({ job: 'j1', state: 'aborted', why: 'revoked', retry: false, steps: 2 })
    expect(sent).toEqual(['one', 'two'])
    expect(await consentGate.runGated(job, [async () => {}], live(() => given), floor)).toEqual({ job: 'j1', state: 'done', steps: 1 })
  })
  it('a planted yes in the job itself is not read, and nothing runs after a no that came while it waited', async () => {
    let ran = 0
    const out = await consentGate.runGated({ ...job, consent: given } as never, [async () => { ran += 1 }], live(() => ({ ...given, revokedAt: NOW + 1 })), floor)
    expect([out.state, ran]).toEqual(['aborted', 0])
  })
  it('names each reason, and an unknown place is a closed one', () => {
    const why = (consent: consentGate.Consent | null, region: string | null = 'DE') => { const said = consentGate.judge(job, { consent, region, now: NOW + HOUR }, floor); return said.go ? 'go' : said.why }
    expect([why(given), why(null), why({ ...given, purposes: ['news'] }), why({ ...given, expiresAt: NOW + HOUR })]).toEqual(['go', 'no_consent', 'wrong_purpose', 'expired'])
    expect([why({ ...given, level: 'opt_in' }), why({ ...given, level: 'opt_in' }, 'VN'), why(given, 'XX'), why(given, 'ZZ'), why(given, 'toString'), why(given, null)]).toEqual(['below_floor', 'go', 'region_blocked', 'region_blocked', 'region_blocked', 'region_unknown'])
    // No, then yes again, both after this was queued: the new yes is not for this one.
    expect(why({ ...given, revokedAt: NOW + 1, givenAt: NOW + 2 })).toBe('revoked'); expect(why({ ...given, givenAt: NOW + 2 })).toBe('given_after_queue')
    // No and yes again before it was queued is a yes.
    expect(why({ ...given, revokedAt: NOW - 2 * HOUR, givenAt: NOW - HOUR })).toBe('go')
  })
  it('when nobody can say, it does not go, and may be tried later; an error of the step is its own', async () => {
    const dark = { ...live(() => given), consent: async () => { throw new Error('store is away') } }
    expect(await consentGate.recheck(job, dark, floor)).toEqual({ go: false, why: 'unreadable', retry: true })
    await expect(consentGate.runGated(job, [async () => { throw new Error('mail is down') }], live(() => given), floor)).rejects.toThrow('mail is down')
  })
})
