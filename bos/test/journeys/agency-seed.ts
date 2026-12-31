// Made-up creative agency ("Northstar Creative") for fresh-app real-browser journeys.
// Copied into a fresh generated Agency OS app's `src/first.ts` so every journey boots
// with invented data in an empty folder — zero client names or real data.
import type { Account, Doc, Flow, Held, Person, Role, Terms } from '../../workspace/src/base/model.ts'
import type { HelpPage, HelpShelf } from '../../workspace/src/help/kinds.ts'
import { write } from '../../workspace/src/docs/write.ts'
import { FULL } from '../../workspace/src/roles/things.ts'
import { AGENCY_OPS_PLACES, agencyOps } from '../../workspace/src/sample/agency-ops.ts'

export const AGENCY_NAME = 'Northstar Creative'

export function first(now = Date.now()): Held {
  const base = agencyOps({
    name: AGENCY_NAME,
    lang: 'en',
    currency: 'GBP',
    zone: 'UTC',
    look: 'harbour',
    mode: 'light',
    me: 'claire',
    places: [...AGENCY_OPS_PLACES, 'talent', 'help', 'flow', 'numbers', 'studio', 'files'],
    payto: {
      holder: 'Northstar Creative Ltd',
      bank: 'Barclay Test Bank',
      number: '20-00-00 12345678',
    },
    asks: { days: 0 },
  })

  const financeRole: Role = {
    id: 'r-finance',
    name: 'Finance & Ops',
    icon: 'Landmark',
    order: 1,
    by: 'claire',
    at: now,
    opens: [...AGENCY_OPS_PLACES, 'talent', 'help', 'flow', 'numbers', 'studio', 'files'],
    parts: {
      orders: FULL,
      bills: FULL,
      wages: FULL,
      numbers: FULL,
      plan: FULL,
      customers: FULL,
      docs: FULL,
      files: FULL,
      days: FULL,
      checks: FULL,
      hours: FULL,
      outside: FULL,
    },
    tables: {},
    rest: FULL,
  }

  const people: Person[] = [
    {
      id: 'claire',
      name: 'Claire Bennett',
      role: 'Director',
      team: 'Leadership',
      email: 'claire@northstar-agency.test',
      access: 'owner',
      hours: 40,
      toured: 1,
    },
    {
      id: 'owen',
      name: 'Owen Park',
      role: 'Finance & Ops Manager',
      team: 'Operations',
      email: 'owen@northstar-agency.test',
      access: 'member',
      boss: 'claire',
      roles: ['r-finance'],
      hours: 40,
      toured: 1,
    },
    {
      id: 'maya',
      name: 'Maya Patel',
      role: 'Senior Designer',
      team: 'Design',
      email: 'maya@northstar-agency.test',
      access: 'member',
      boss: 'claire',
      hours: 40,
      toured: 1,
    },
  ]

  // Keep enrolled agents if present in base.person
  const agents = (base.person ?? []).filter((p) => p.agent).map((p) => ({ ...p, boss: 'claire' }))

  // Rewrite `by` on seeded records from default 'me' to 'claire'
  const remap = <T extends { by?: string }>(list: T[] | undefined) =>
    (list ?? []).map((item) => (item.by === 'me' ? { ...item, by: 'claire' } : item))

  const helpShelf: HelpShelf = {
    id: 'hs-billing',
    name: 'Billing & Retainers',
    order: 1,
    by: 'claire',
    at: now,
  }

  const helpDoc: Doc = {
    id: 'doc-help-retainer',
    title: 'How retainer billing and revisions work',
    icon: 'FileText:info',
    parent: null,
    order: 1,
    body: write(
      'Your monthly retainer covers agreed hours each month. Extra hours are billed only at the agreed overage rate, and every deliverable includes revision rounds before final sign-off.',
    ),
    by: 'claire',
    at: now,
    made: now,
  }

  const helpPage: HelpPage = {
    id: 'hp-retainer',
    slug: 'retainer-billing',
    docs: { en: helpDoc.id },
    shelf: helpShelf.id,
    order: 1,
    on: true,
    by: 'claire',
    at: now,
  }

  const supportFlow: Flow = {
    id: 'fl-support-sla',
    name: 'Client Support SLA',
    icon: 'LifeBuoy:warn',
    order: 1,
    line: 'Timed triage, escalation and resolution for urgent client requests.',
    opens: [],
    by: 'claire',
    at: now,
    steps: [
      {
        id: 'st-triage',
        words: 'Triage and reproduce client issue',
        help: 'Confirm impact, assign priority, and draft the root-cause note.',
        who: ['owen', 'claire'],
        hours: 4,
        late: { after: 30, tell: '*above', takeover: 'claire' },
        fill: [
          { id: 'f-priority', ask: 'choice', words: 'Priority', choices: ['P1 Urgent', 'P2 Standard'] },
          { id: 'f-notes', ask: 'words', words: 'Resolution summary' },
        ],
        returnToLastDoer: false,
      },
      {
        id: 'st-confirm',
        words: 'Verify fix and update client',
        who: ['claire', 'owen'],
        hours: 8,
        fill: [{ id: 'f-verified', ask: 'tick', words: 'Client notified with fix' }],
        returnToLastDoer: false,
      },
    ],
  }

  const bankAccount: Account = {
    id: 'acc-main',
    name: 'Main Business Account',
    number: 'GB29NWBK60161331926819',
    currency: 'GBP',
    opens: { on: '2026-10-01', cents: 500_000 },
    by: 'claire',
    at: now,
  }

  const payTerms: Terms[] = [
    {
      id: 'pt-maya',
      who: 'maya',
      from: '2026-01-01',
      is: 'hour',
      cents: 5_000,
      by: 'claire',
      at: now,
    },
  ]

  // Keep owner & house references aligned to 'claire'
  const house = { ...base.house![0]!, me: 'claire' }
  const lists = (base.list ?? []).map((l) => ({ ...l, by: 'claire', who: ['claire'] }))
  // The room of everyone holds everyone.
  const rooms = (base.room ?? []).map((room) => ({ ...room, people: people.map((one) => one.id) }))

  return {
    ...base,
    house: [house],
    person: [...people, ...agents],
    role: [financeRole],
    table: remap(base.table),
    doc: [...remap(base.doc), helpDoc],
    list: lists,
    room: rooms,
    helpshelf: [helpShelf],
    helppage: [helpPage],
    flow: [supportFlow],
    account: [bankAccount],
    terms: payTerms,
  }
}
