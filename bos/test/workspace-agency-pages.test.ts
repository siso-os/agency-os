// @vitest-environment node
// What the made-up agency does for its clients is written down once: a sale claim is in the pay it leads to, a share invoice stands in Money, a post that
// is out carries its own views, and a room says only what happened. On the first minute of a month, in its middle and on its last day.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayIn, zoneOf } from '../workspace/src/calendar/times.ts'
import type { Held, Kinds } from '../workspace/src/base/model.ts'
import { DEFAULT_ALLOWED_PROOF_MIMES } from '../workspace/src/claims/model.ts'
import { claimStanding } from '../workspace/src/claims/paid.ts'
import { normalizeDrivePath } from '../workspace/src/client-drive/index.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { healthOf, monthOfClient } from '../workspace/src/post-views/look.ts'
import { countMonth, monthOf } from '../workspace/src/pay/run.ts'
import { madeInvoice } from '../workspace/src/revshare/index.ts'
import { billId } from '../workspace/src/revshare/kept.ts'
import { lateOf } from '../workspace/src/revshare/look.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { SAMPLE_BLOBS } from '../workspace/src/sample/agency/clientwork.ts'
import { goingIn, waitsForLook } from '../workspace/src/targets/look.ts'
import { assigned, trainingView } from '../workspace/src/training/rules.ts'

const DAYS = [new Date(2027, 0, 1, 0, 20), new Date(2027, 1, 14, 16, 5), new Date(2026, 11, 31, 23, 40)]
const worldOf = (held: Held) => ({ all: (of: string) => held[of as 'bill'] ?? [], one: (of: string, id: string) => (held[of as 'bill'] ?? []).find((each) => each.id === id) }) as never

describe.each(DAYS.flatMap((when) => [[when, 'en', 'GBP'], [when, 'vi', 'VND']] as const))('on %s in %s, %s', (when, lang, currency) => {
  let held: Held, now: number
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(when); now = Date.now(); held = agency({ lang, currency }, 'https://media.example/os') })
  afterEach(() => { vi.useRealTimers() })
  const states = (of: 'clientpost' | 'driveitem') => new Set((held[of] ?? []).map((one) => one.state))

  it('pays every agreed claim once, with whoever made it, in the first month agreed after it', () => {
    const claims = held.saleclaim!, thisMonth = monthOf(dayIn(now, zoneOf(worldOf(held)))), stands = claims.map((one) => claimStanding(one, held.payrun!))
    const paid = held.payrun!.flatMap((run) => (run.state === 'yes' ? run.lines : countMonth(worldOf(held), run.month, run.once, now).lines).flatMap((line) => line.parts.flatMap((part) => (part.claim ? [{ ...part, who: line.who, due: line.due, month: run.month }] : []))))
    const agreed = claims.filter((one) => one.state === 'approved'), fresh = agreed.filter((one) => monthOf(dayIn(one.yes!.at, zoneOf(worldOf(held)))) === thisMonth)
    // On the first days of a month everything agreed has gone out with the pay of the last one.
    expect([...new Set(stands.map((one) => one.state))].sort()).toEqual([...(fresh.length ? ['approved'] : []), 'paid', 'rejected', 'submitted'])
    expect(paid.map((one) => `${one.claim} ${one.who} ${one.cents}`).sort()).toEqual(agreed.map((one) => `${one.id} ${one.by} ${one.amount}`).sort())
    for (const one of paid) {
      expect(stands.find((each) => each.id === one.claim)?.inPay, one.claim).toBe(one.month === thisMonth ? undefined : one.month)
      expect(held.bill!.find((each) => each.id === `ag-bill-pay-${one.month}`)!.lines.find((each) => each.id === `l-${one.who}`)?.price, one.claim).toBe(one.due)
    }
    // Its slip is a photo the rules take, another one for each, with the number it names.
    for (const one of claims) { const [slip] = one.proofs, file = held.file!.find((each) => each.id === slip!.file)!; expect([DEFAULT_ALLOWED_PROOF_MIMES.includes(slip!.type), file.name, file.size, file.url, file.by]).toEqual([true, `${one.ref}.webp`, slip!.size, SAMPLE_BLOBS[`slip-${one.ref.toLowerCase()}.webp` as keyof typeof SAMPLE_BLOBS].url, one.by]) }
    expect(new Set(claims.map((one) => one.proofs[0]!.sha)).size).toBe(claims.length)
    // One has waited for more than a week.
    expect(claims.some((one) => one.state === 'submitted' && now - one.at > 7 * 86_400_000)).toBe(true)
  })

  it('has one account at the bank, whose statement adds up and is booked but for its last lines, and a cash book from the same day', () => {
    const sheet = held.statement![0]!, lines = held.entry!, book = held.house![0]!.book!, coins = currency === 'VND' ? 25_000 : 100
    expect([held.account!.length, held.statement!.length, sheet.many, lines.every((one) => one.statement === sheet.id)]).toEqual([1, 1, lines.length, true])
    expect([sheet.opens, book.bank, book.on]).toEqual([{ on: book.on, cents: book.bank }, sheet.opens!.cents, held.account![0]!.opens!.on])
    let after = sheet.opens!.cents; for (const one of lines) { after += one.cents; expect(one.after, one.words).toBe(after); expect(one.after!, one.words).toBeGreaterThanOrEqual(12_000 * coins) }
    expect(sheet.closes!.cents).toBe(after)
    // What is booked is a payment or a bill of this very agency; what waits is the last that came in, and three lines nobody has a paper for.
    const kept = new Set([...held.payment!, ...held.bill!].map((one) => one.id)), acts = lines.flatMap((one) => one.did?.acts ?? [])
    expect(acts.length).toBeGreaterThan(8); expect(new Set(acts.map((one) => (one as { id: string }).id)).size).toBe(acts.length); expect(acts.every((one) => kept.has((one as { id: string }).id))).toBe(true)
    expect(lines.filter((one) => !one.did).length).toBe(5)
    // The app has learnt what one of them is.
    expect(lines.some((one) => !one.did && one.words === held.habit![0]!.words)).toBe(true)
  })

  it('shows its money, and hides only what lives off a shelf or a counter', () => {
    const away = held.house![0]!.places!.filter((one) => one.startsWith('-')).map((one) => one.slice(1))
    expect(['money', 'debts', 'cash', 'bank'].filter((one) => away.includes(one))).toEqual([]); expect(away).toEqual(expect.arrayContaining(['till', 'goods', 'stock', 'shop', 'marketing', 'adverts', 'found']))
  })

  it('sends every share invoice as a bill of the same sum, and works each out by the rules', () => {
    const today = dayIn(now, zoneOf(worldOf(held))), late: string[] = []
    for (const one of held.shareinvoice!) {
      const bill = held.bill!.find((each) => each.id === billId(one))!
      expect([bill.way, bill.row, billSum(bill).all, bill.currency, bill.state]).toEqual(['in', one.client, one.share, one.currency, one.state === 'paid' ? 'paid' : 'sent'])
      // A paid one has the money that came for it; one that waits has none.
      expect((held.payment ?? []).filter((each) => each.bill === bill.id).map((each) => [each.dir, each.amount, each.currency])).toEqual(bill.state === 'paid' ? [['in', one.share, one.currency]] : [])
      if (bill.state === 'paid') { const came = held.payment!.find((each) => each.bill === bill.id)!; expect(bill.papers).toEqual(came.papers); expect(held.file!.find((each) => each.id === came.papers![0]!.id)?.of).toBe(`payment/${came.id}`) }
      const { state, closed, ...again } = madeInvoice(held.sharesale!, held.fxrate!.filter((each) => each.asOf <= one.at), one)
      expect(one).toMatchObject(again); expect([state, closed]).toEqual(['issued', undefined])
      if (bill.state === 'sent' && bill.due < today) late.push(one.id)
    }
    expect(late.length).toBe(1); expect(held.shareinvoice!.filter((one) => lateOf(held.bill!, today)(one) > 0).map((one) => one.id)).toEqual(late)
    expect(held.shareinvoice!.map((one) => one.state)).toContain('paid')
    const claimed = held.sharesale!.filter((one) => one.claim)
    expect(claimed.length).toBe(1)
    for (const one of claimed) expect(held.saleclaim!.find((each) => each.id === one.claim)).toMatchObject({ amount: one.net, currency: one.currency, state: 'approved' })
  })

  it('reads only posts that are out, never before they were, and never fewer than before', () => {
    const out = new Map(held.clientpost!.filter((one) => one.state === 'published').map((one) => [one.post!, one])), last = new Map<string, Kinds['viewsnap']>()
    for (const one of held.viewsnap!) {
      const post = out.get(one.post)!, before = last.get(one.post)
      // The list calls it by its words, found by the same account and code.
      expect([post.account, post.on, !!post.words]).toEqual([one.account, one.published, true]); expect(one.taken).toBeGreaterThan(post.on!); expect(one.taken).toBeLessThanOrEqual(now)
      if (before) { expect(one.taken).toBeGreaterThan(before.taken); expect(one.views).toBeGreaterThanOrEqual(before.views) }
      last.set(one.post, one)
    }
    const month = new Date(when.getFullYear(), when.getMonth(), 1).getTime(), sum = monthOfClient(held.viewaccount!, held.viewsnap!, 'cl-juno', month, now)
    expect(sum.totals.views).toBeGreaterThan(0)
    expect([...healthOf(held.viewaccount!, held.viewsnap!, now)].filter(([, one]) => one.stale).map(([id]) => id)).toEqual(['cw-acc-theo'])
    expect([...states('clientpost')].sort()).toEqual(['draft', 'published', 'scheduled'])
    expect(held.clientpost!.filter((one) => waitsForLook(one, held.viewsnap!)).length).toBe(1)
    const going = goingIn(dayIn(now, zoneOf(worldOf(held))).slice(0, 7), held.posttarget!, held.clientpost!, held.viewaccount!, held.viewsnap!, now)
    expect(going.all.length).toBe(4); expect(going.all.map((one) => one.report.pacing?.status)).toContain('met'); expect(going.out).toBeLessThan(going.many)
  })

  it('keeps the example’s own pictures in the drives, each once for a client and under a name every system can keep', () => {
    const prints = new Map(Object.entries(SAMPLE_BLOBS).map(([name, one]) => [one.url, { ...one, name }]))
    // What the sample says of a file is what lies beside it.
    for (const [name, one] of Object.entries(SAMPLE_BLOBS)) { const bytes = readFileSync(new URL(`../workspace/src/sample/agency/drive/${name}`, import.meta.url)); expect([bytes.length, createHash('sha256').update(bytes).digest('hex')], name).toEqual([one.size, one.sha]) }
    expect([...states('driveitem')].sort()).toEqual(['archived', 'new', 'reviewed'])
    for (const one of held.driveitem!) {
      const file = held.file!.find((each) => each.id === one.id)!
      expect([file.of, file.type, file.size, prints.get(file.url!)?.sha]).toEqual([`row/${one.client}`, one.type, one.size, one.sha])
      expect(normalizeDrivePath(one.path)).toBe(one.path); expect(one.path).toMatch(/^[ -~]+$/)
    }
    expect(new Set(held.driveitem!.map((one) => `${one.client} ${one.sha}`)).size).toBe(held.driveitem!.length)
    expect(held.driveitem!.some((one) => one.state === 'new' && one.type === 'video/webm')).toBe(true)
    expect(held.driveitem!.length).toBe([...prints.values()].filter((one) => !one.name.startsWith('slip-')).length)
    expect(held.driveitem!.some((one) => one.state === 'new' && now - one.at > 6 * 86_400_000)).toBe(true)
  })

  it('tells a room only of what happened there', () => {
    expect(held.roomrun!.length).toBeGreaterThan(8)
    for (const run of held.roomrun!) {
      const rule = held.roomrule!.find((each) => each.id === run.rule)!, message = held.message!.find((each) => each.id === run.message)!
      expect([rule.client, rule.room, rule.when, rule.on]).toEqual([run.client, run.room, run.when, true])
      expect([message.room, message.words, message.by, message.at]).toEqual([run.room, run.words, run.by, run.at]); expect(run.words).not.toMatch(/[{}]/); expect(run.at).toBeLessThanOrEqual(now)
      if (run.when === 'file.new') expect(held.driveitem!.find((each) => each.id === run.event)?.client).toBe(run.client)
      if (run.when === 'post.out') expect(held.clientpost!.find((each) => each.id === run.event)).toMatchObject({ client: run.client, state: 'published' })
    }
  })

  it('teaches two short tracks, each lesson done, begun, to read again or not opened by somebody of that team', () => {
    const { traintrack: tracks, trainlesson: lessons, trainattempt: attempts } = held as Required<typeof held>
    expect(tracks.length).toBe(2)
    for (const one of lessons) expect(tracks.map((each) => each.code)).toContain(one.track)
    for (const go of attempts) {
      const lesson = lessons.find((one) => one.code === go.lesson)!, person = held.person!.find((one) => one.id === go.staff)!
      expect(assigned(person, lesson), go.id).toBe(true); expect(go.by).toBe(go.staff); expect(go.version).toBeLessThanOrEqual(lesson.version); expect(go.at).toBeLessThanOrEqual(now)
      // Only who ticked every step has finished, as the page itself asks.
      expect(go.completedAt != null, go.id).toBe(go.checked.length === lesson.steps.length)
    }
    expect(new Set(attempts.map((go) => `${go.staff} ${go.lesson} ${go.version}`)).size).toBe(attempts.length)
    const { matrix } = trainingView({ tracks, lessons, attempts }, held.person!, 'iris')
    expect([...new Set(matrix.flatMap((one) => one.cells.flatMap((cell) => cell.result?.state ?? [])))].sort()).toEqual(['complete', 'new', 'refresh', 'started'])
  })
})
