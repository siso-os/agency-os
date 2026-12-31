// origin: siso build. Something is not right: it reaches an owner and nobody else, once however often it happens, and whoever said it
// hears what came of it.
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksFor } from '../workspace/src/asks.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Held, Person, Snag } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { again, decideReport, handOn, isOpen, menders, noticed, same, say, settle, snagsOf, submitReport } from '../workspace/src/snags/snags.ts'
import { classifyReport, queueCounts, queueOf, staleTriageCount, weeklySummary } from '../workspace/src/snags/risk.ts'
import { mayWrite, sees } from '../workspace/src/server/sight.ts'

beforeAll(() => setLocale('en'))
const person = (id: string, name: string, part: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: '', access: 'member', ...part })
const HELD = (): Held => ({ house: [{ ...bare().house![0]!, me: 'ann' }], person: [person('ann', 'Ann Lee', { access: 'owner' }), person('bob', 'Bob Ray'), person('cy', 'Cy Moss'), person('scout', 'Scout', { agent: true }), person('rust', 'Rust', { agent: true, off: true })] })
const open = (me = 'ann') => { const box = new Box({ read: async () => ({}), write: async () => {} }, HELD()); box.me = me; return box }

describe('what is not right', () => {
  it('is said on the page where it is, waits on Home for an owner, and is seen by nobody it is not for', () => {
    const box = open('bob'), one = say(box, { words: 'The date jumps back', page: '#/calendar/x', title: 'Calendar' }); expect(one).toMatchObject({ how: 'said', by: 'bob', state: 'new' }); expect(asksFor('en').snags(box)).toEqual([])
    box.me = 'ann'; expect(asksFor('en').snags(box)).toMatchObject([{ title: 'The date jumps back', by: 'bob', href: `#/problems/${one.id}` }]); expect(['ann', 'bob', 'cy', 'scout'].map((id) => sees(box, id, 'snag', one))).toEqual([true, true, false, false])
  })
  it('is one line with a number when a page breaks again and again', () => {
    const box = open('bob'), now = Date.now(), fault = (n: number) => `TypeError: Cannot read properties of undefined (reading 'x${n}')\n at y.js:${n}`
    noticed(box, 'broke', '#/tables/a', fault(1), 'Tables', 'bob', now); noticed(box, 'broke', '#/tables/a', fault(2), 'Tables', 'bob', now + 1_000); expect(box.all('snag')).toHaveLength(1); expect(box.all('snag')[0]!.many).toBeUndefined()
    noticed(box, 'broke', '#/tables/b', fault(3), 'Tables', 'bob', now + 90_000); expect(box.all('snag')).toMatchObject([{ many: 2, page: '#/tables/b' }]); noticed(box, 'broke', '#/money', fault(3), 'Money', 'bob', now + 91_000); expect(box.all('snag')).toHaveLength(2)
    expect(same('Error: no row "k3j2" at https://x.example/assets/a-9f.js:1:2')).toBe(same('Error: no row "zz" at https://x.example/assets/b-11.js:4:20')); box.me = 'ann'; expect(asksFor('en').snags(box)).toMatchObject([{ title: '2 pages broke', line: 'Tables, Money' }])
    for (let n = 0; n < 60; n += 1) noticed(box, 'outside', `/o${n}`, `Error: ${'abcdefghij'[n % 10]}${'klmnopqrst'[Math.floor(n / 10)]}`, undefined, '', now); expect(box.all('snag').length).toBeLessThanOrEqual(40)
  })
  it('is given to an agent with where it was and what the page said', () => {
    const box = open(), one = say(box, { words: 'The date jumps back', page: '#/calendar/x', title: 'Calendar', error: 'RangeError: bad' }); expect(menders(box).map((each) => each.id)).toEqual(['scout']); handOn(box, one, box.one('person', 'scout')!)
    const now = box.one('snag', one.id)!, job = box.one('job', now.job)!; expect(now.state).toBe('on'); expect(job).toMatchObject({ agent: 'scout', state: 'waiting' }); for (const words of ['The date jumps back', '#/calendar/x', 'RangeError: bad', 'change nothing']) expect(job.lines[0]!.words).toContain(words)
  })
  it('is closed with an answer that goes to whoever said it, and lets the picture go', () => {
    const box = open('bob'), one = say(box, { words: 'The date jumps back', page: '#/calendar', shot: 'data:image/webp;base64,AA' }); box.me = 'ann'; settle(box, one, 'done', 'It was the time zone.'); expect(box.one('snag', one.id)).toMatchObject({ state: 'done', answer: 'It was the time zone.' }); expect(box.one('snag', one.id)!.shot).toBeUndefined()
    expect(box.all('notice')).toMatchObject([{ to: 'bob', by: 'ann', words: 'It is right again: “The date jumps back” It was the time zone.' }]); expect(asksFor('en').snags(box)).toEqual([]); again(box, box.one('snag', one.id)!); expect(isOpen(box.one('snag', one.id)!)).toBe(true); expect(snagsOf(box)).toHaveLength(1)
  })
  it('is said in nobody else’s name, and only an owner says what came of it', () => {
    const box = open(), mine: Snag = { id: 's', how: 'said', by: 'bob', at: 1, words: 'x', page: '#/home', state: 'new' }, edit = (who: string, was: Snag | null, now: Snag | null) => mayWrite(box, who, { id: 'c', of: 'snag', item: 's', was, now, by: who, at: 1 } as Change)
    expect(edit('bob', null, mine)).toBe(true); expect(edit('cy', null, mine)).not.toBe(true); expect(edit('bob', null, { ...mine, how: 'outside' })).not.toBe(true); box.put('snag', mine)
    expect(edit('bob', mine, { ...mine, words: 'xy' })).toBe(true); expect(edit('bob', mine, { ...mine, state: 'done' })).not.toBe(true); expect(edit('cy', mine, { ...mine, words: 'z' })).not.toBe(true); expect(edit('ann', mine, { ...mine, state: 'done', answer: 'ok' })).toBe(true)
  })
})

describe('staff ideas and complaints triage desk (item 10)', () => {
  it('classifies diacritic-safely: risky/empty wait for owner, UI fixes go to team, quantity never folds to salary', () => {
    expect(classifyReport('Fix typo on filter button')).toEqual({ cls: 'safe_auto', code: 'ui_copy' })
    expect(classifyReport('Nút lọc bị lệch trên điện thoại')).toEqual({ cls: 'safe_auto', code: 'ui_copy' })
    // "số lượng" (quantity) must NOT falsely fold to "lương" (salary)
    expect(classifyReport('Nút hiển thị số lượng bị lệch trên trang')).toEqual({ cls: 'safe_auto', code: 'ui_copy' })
    // Risky & unclear/empty wait for owner
    expect(classifyReport('Change discount rule on orders')).toEqual({ cls: 'needs_approval', code: 'money_price' })
    expect(classifyReport('Tính lương nhân viên bị sai')).toEqual({ cls: 'needs_approval', code: 'money_price' })
    expect(classifyReport('Grant admin permission to sales')).toEqual({ cls: 'needs_approval', code: 'permissions' })
    expect(classifyReport('Delete all old customer orders')).toEqual({ cls: 'needs_approval', code: 'delete' })
    expect(classifyReport('')).toEqual({ cls: 'needs_approval', code: 'unclear' })
  })

  it('routes reports to 3 queues, enforces owner-only one-time decision, requires decline reason, and notifies the sender', () => {
    const box = open('bob')
    const now = Date.parse('2026-12-27T12:00:00Z')
    const r1 = submitReport(box, { words: 'Change discount rule on checkout', page: '#/orders/secret-id?q=customer', title: 'Orders', shot: 'data:image/jpeg;base64,AA' }, now)
    const r2 = submitReport(box, { words: 'Fix typo on filter button', page: '#/goods?search=abc', title: 'Goods' }, now)
    expect(r1.ok && r2.ok).toBe(true)
    if (!r1.ok || !r2.ok) return
    // Query string stripped from route pattern
    expect(r1.snag.page).not.toContain('?')
    expect(queueOf(r1.snag)).toBe('waiting_owner')
    expect(queueOf(r2.snag)).toBe('team')
    expect(queueCounts(box.all('snag'))).toEqual({ waiting_owner: 1, team: 1, settled: 0 })

    // Non-owner cannot decide
    expect(decideReport(box, r1.snag.id, { choice: 'approve' }, now + 1000)).toEqual({ ok: false, stop: 'owner' })

    // Owner cannot decline without reason
    box.me = 'ann'
    expect(decideReport(box, r1.snag.id, { choice: 'decline', reason: '  ' }, now + 1000)).toEqual({ ok: false, stop: 'reason' })

    // Owner declines with reason -> settled, screenshot cleared, sender notified, cannot re-decide
    expect(decideReport(box, r1.snag.id, { choice: 'decline', reason: 'Keep current pricing policy' }, now + 2000)).toEqual({ ok: true })
    expect(box.one('snag', r1.snag.id)).toMatchObject({ state: 'no', answer: 'Keep current pricing policy', shot: undefined, decision: { choice: 'decline', by: 'ann' } })
    expect(box.all('notice').at(-1)).toMatchObject({ to: 'bob', by: 'ann' })
    expect(box.all('notice').at(-1)!.words).toContain('Keep current pricing policy')
    expect(decideReport(box, r1.snag.id, { choice: 'approve' }, now + 3000)).toEqual({ ok: false, stop: 'already' })

    // Server refuses changing an existing decision or declining without reason
    const decided = box.one('snag', r1.snag.id)!
    expect(mayWrite(box, 'ann', { id: 'c1', of: 'snag', item: decided.id, was: decided, now: { ...decided, decision: { choice: 'approve', by: 'ann', at: now + 4000 } }, by: 'ann', at: now + 4000 } as Change)).not.toBe(true)
    expect(mayWrite(box, 'ann', { id: 'c2', of: 'snag', item: r2.snag.id, was: r2.snag, now: { ...r2.snag, decision: { choice: 'decline', reason: '', by: 'ann', at: now + 4000 } }, by: 'ann', at: now + 4000 } as Change)).not.toBe(true)
  })

  it('caps at 30 reports per person per 24h, builds PII-free weekly summary, and detects stale triage >24h', () => {
    const box = open('bob')
    const now = Date.parse('2026-12-27T12:00:00Z')
    const aged = now - 30 * 3_600_000
    for (let i = 0; i < 3; i += 1) {
      submitReport(box, { words: `Need approval for cost report ${i}`, page: '#/money', title: 'Money' }, aged)
    }
    expect(staleTriageCount(box.all('snag'), now)).toBe(3)
    const week = weeklySummary(box.all('snag'), now)
    expect(week).toMatchObject({ received: 3, waitingOwner: 3, topScreens: [{ screen: 'Money', count: 3 }] })
    expect(JSON.stringify(week)).not.toContain('bob')
    expect(JSON.stringify(week)).not.toContain('cost report')

    // Approving one silences stale triage watchdog because triage happened within 24h
    box.me = 'ann'
    const firstId = box.all('snag')[0]!.id
    expect(decideReport(box, firstId, { choice: 'approve' }, now - 3_600_000)).toEqual({ ok: true })
    expect(staleTriageCount(box.all('snag'), now)).toBe(0)

    // 30 reports/24h cap per person
    box.me = 'cy'
    for (let i = 0; i < 30; i += 1) {
      expect(submitReport(box, { words: `Button typo ${i}`, page: '#/home', title: 'Home' }, now - 1000).ok).toBe(true)
    }
    expect(submitReport(box, { words: 'Button typo 31', page: '#/home', title: 'Home' }, now)).toEqual({ ok: false, stop: 'rate_limit' })
  })
})
