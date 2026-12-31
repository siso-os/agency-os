// origin: siso build. One line each about who a customer is, on their page.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { shortDay } from '../debts/say.ts'
import { dayKey } from '../fields/values.ts'
import { numbered } from '../till/said.ts'
import type { FirmT } from './firm-say.ts'
import { kindOf, lacksOf, namesFirm } from './kind.ts'
import { peopleOf } from './people.ts'
import { buyerOf } from './price.ts'
import { fill } from './say.ts'
import { areOn, openOf } from './sent.ts'

const onDay = (at: number) => shortDay(dayKey(at))
export type WhoAt = 'kind' | 'people' | 'sent' | 'partner'
export function whoLines(box: Box, t: FirmT, row: string): [WhoAt, string, string, string, boolean?][] {
  const buyer = buyerOf(box, row), kind = kindOf(box, row), names = namesFirm(kind.is), people = peopleOf(buyer), sent = openOf(buyer), { partner } = buyer ?? {}, short = names && lacksOf(buyer?.firm).length > 0
  return [
    ['kind', t.is, t[`i_${kind.is}`], short ? t.missing : names ? buyer!.firm!.name : kind.says === 'group' ? t.byGroup : kind.says === 'own' ? '' : t.nobody, short],
    ...(kind.is !== 'person' || people.length ? [['people', t.people, !people.length ? t.peopleNone : people.length === 1 ? people[0]!.name : fill(t.peopleN, { n: numbered(people.length) }), people.length > 1 ? people[0]!.name : people[0]?.does ?? ''] as [WhoAt, string, string, string]] : []),
    ['sent', t.sent, sent ? (sent.row ? rowName(box, sent.row) : sent.words!) : t.sentNone, sent ? fill(t.since, { day: onDay(sent.at) }) : ''],
    ...(areOn(box) && (partner || kind.is === 'seller' || kind.is === 'dealer') ? [['partner', t.partner, !partner ? t.p_off : partner.until === undefined ? fill(t.p_on, { n: numbered(partner.bps / 100) }) : fill(t.p_ended, { day: onDay(partner.until) }), ''] as [WhoAt, string, string, string]] : []),
  ]
}
