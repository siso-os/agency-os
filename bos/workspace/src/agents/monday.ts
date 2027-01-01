// origin: siso build. One owner-reviewed internal note per linked client each Monday.
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import type { House, Person, Turn } from '../base/model.ts'
import { isBlown } from '../hands/fuse.ts'
import { leashOf } from '../hands/may.ts'

const JOB = 'monday-client-status-draft'
const SHOP_PLACES = new Set(['goods', 'supply', 'stock', 'buying'])
export const isShopHouse = (house: Pick<House, 'places'> | undefined): boolean => !!house?.places?.some((one) => SHOP_PLACES.has(one))
export const isShopWorkspace = (box: Pick<Box, 'one' | 'all'>): boolean =>
  isShopHouse(box.one('house', 'house')) || box.all('table').some((one) => !!one.stock)
export const isAgencyOnlyAgent = (person: Pick<Person, 'id'> | undefined): boolean => person?.id === JOB
export const mondayAgent = (boss: string): Person => ({
  id: JOB, name: 'Monday status', role: 'Client status drafts', team: '', email: '', access: 'member', agent: true, boss,
  trust: { on: Date.now() },
  may: { talk: 'asks', customers: 'never', rows: 'never', pages: 'never', days: 'never', money: 'never', setup: 'never', people: 'never', delete: 'never' },
})

export function mondayDrafts(box: Box, now: number): number {
  const house = box.one('house', 'house'), agent = box.one('person', JOB)
  if (!house || isShopWorkspace(box) || house.still || !agent?.agent || agent.off || agent.left || leashOf(agent, 'talk', house.agentMay) === 'never') return 0
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: house.zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  if (new Date(day + 'T00:00:00Z').getUTCDay() !== 1 || isBlown(box, agent, undefined, now)) return 0
  let count = 0
  const threads = box.all('thread').filter(t => t.row && !t.stop && t.state !== 'done').sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
  for (const thread of threads) {
    const row = box.one('row', thread.row)
    if (!row || row.bin) continue
    const id = [JOB, day, encodeURIComponent(row.id)].join('-')
    if (box.one('deed', id)) continue
    const bills = box.all('bill').filter(b => b.row === row.id && b.way === 'out' && b.state === 'sent')
    const words = [`Monday update · ${day}`, thread.state === 'open' ? 'Your latest message is awaiting our reply.' : thread.state === 'waiting' ? 'We are waiting for your reply.' : 'Your conversation is scheduled for follow-up.',
      ...bills.map(b => `Invoice ${b.number} is marked sent, due ${b.due}.`)].join('\n')
    const why = [to('inbox', thread.id), to('tables', row.table, 'row', row.id), ...bills.map(b => to('money', b.id))].join(' ')
    // Even an approved draft can only become a private note. No outbound turn, transport or send permission.
    const note: Turn = { id, thread: thread.id, way: 'note', words, by: JOB, at: now }
    box.put('deed', { id, tool: JOB, by: JOB, at: now, state: 'asks', to: 'owner', told: `${thread.who.name} · ${words}`, why,
      changes: [{ id, item: id, of: 'turn', was: null, now: note, by: JOB, at: now }] })
    count++
  }
  return count
}
