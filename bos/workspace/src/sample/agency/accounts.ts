// origin: siso build. The same people as the rest of Paper Moon. No credentials.
import type { Agency } from './open.ts'
import type { Held, Login } from '../../base/model.ts'
import type { AccountsRecord } from '../../accounts/kinds.ts'
import type { Cost } from '../../accounts/contract.ts'

const shared: [string, string, string, string, string[], number, number, number][] = [
  ['studio', 'Gmail', 'Luna Records', 'iris', ['mateo', 'june'], 8, 2, 0],
  ['edits', 'Frame.io', 'North Street', 'clara', ['hugo'], 24, 4, 72],
  ['design', 'Figma', 'Paper Moon', 'clara', ['leila'], 32, 8, 1],
  ['receipts', 'Gmail', 'Paper Moon', 'bruno', [], 8, 9, 1],
  ['sound', 'Soundstripe', 'Luna Records', 'hugo', ['clara'], 12, 12, 60],
  ['production', 'Dropbox', 'North Street', 'mateo', ['june'], 16, 18, 3],
  ['bookings', 'Gmail', 'Glass House', 'dara', ['iris'], 8, 22, 4],
]
const plans = ['Claude', 'ChatGPT', 'Gemini', 'API'] as const
export function accountsOf({ people, at, now, on }: Agency): Held {
  const login: Login[] = [], accounts: AccountsRecord[] = []
  const add = (id: string, name: string, client: string, by: string, who: string[], days: number, seat?: AccountsRecord['seat']) => {
    login.push({ id, name, by, who, kind: 'other', user: (seat ? by : id) + '@papermoon.example', at: at(-120) })
    accounts.push({ id, by, client, at: at(-120), last: days ? now - days * 86400000 : now,
      ...(seat?.unit === 'money' ? {} : { commitment: 'pm-' + id }), ...(seat ? { seat } : {}) })
  }
  for (const [id, name, client, by, who, , , days] of shared) add(id, name, client, by, who, days)
  people.filter(person => !person.agent && !person.left && person.access !== 'guest').forEach((person, i) => {
    const budget = i % 4 === 3
    add('ai-' + person.id, plans[i % 4]!, 'Paper Moon', person.id, [], i % 6,
      { employee: person.id, month: on(0).slice(0, 7), unit: budget ? 'money' : 'messages', used: budget ? 350 + 60 * i : (342 + i * 73) % 500, limit: budget ? 2500 : 500 })
  })
  accounts[0]!.request = { id: 'sample-echo', agent: 'echo', job: 'morning', state: 'waiting', at: now, until: now + 300000 }
  return { accounts, login }
}

/** A sample Spend projection, outside the synchronised login records. */
export function sampleCosts(rows: AccountsRecord[], now: number): Cost[] {
  const price = (key: string, pounds: number, days: number) => ({ id: 'pm-' + key, monthly: pounds * 100, currency: 'GBP', renew: new Date(now + days * 86400000).toISOString().slice(0, 10) })
  return [...shared.map(([id, , , , , pounds, days]) => price(id, pounds, days)),
    ...rows.filter(row => row.seat?.unit === 'messages').map((row, i) => price(row.id, 20, 5 + i))]
}
