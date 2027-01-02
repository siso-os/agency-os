// origin: siso build. The bank for agents: which lines wait, bring a statement in, and say what lines are. What an agent says of a line waits
// for a person's yes (`may.ts`); what a bank or a customer wrote is read and never obeyed.
import { accountOf, book, bringIn, cannot, isDone, waiting, worldOf } from '../bank/books.ts'
import type { Act } from '../bank/match.ts'
import { actsOf, restOf, type Picked, type RestIs } from '../bank/pick.ts'
import { readStatement } from '../bank/read.ts'
import { actsWords, cannotSays, whyWords } from '../bank/say.ts'
import type { Box } from '../base/box.ts'
import { newId, type Account, type Entry } from '../base/model.ts'
import { later } from '../base/cut.ts'
import { theirs } from '../base/theirs.ts'
import { major } from '../base/money-say.ts'
import { dayKey } from '../fields/values.ts'
import { Wrong, addressOf, pick } from './names.ts'

const MOST = 40
const lineWords = (box: Box, one: Entry) => { const money = box.one('account', one.account)?.currency ?? ''; return `${one.on} ${one.cents < 0 ? '-' : ''}${major(Math.abs(one.cents), money)} ${money} ${theirs(later([one.who, one.words].filter(Boolean).join(', '), 160))} (entry/${one.id})` }
/** For the page an agent begins with. */
export function bankToday(box: Box): string { const many = box.all('entry').filter((one) => !isDone(box, one)).length; return many ? `Bank: ${many} lines wait` : '' }
function waits(box: Box): string {
  const all = waiting(box), sure = all.filter((one) => one.guesses[0]?.sure).length
  if (!all.length) return box.all('account').length ? 'Every line of the bank is booked.' : 'No statement was brought in yet.'
  return [`${all.length} lines of the bank wait, ${sure} of them are sure. Say what they are with book; a person says yes.`, ...all.slice(0, MOST).map(({ entry, guesses }) => `${lineWords(box, entry)}\n${guesses.slice(0, 3).map((one, n) => `  ${n + 1}${one.sure ? ' sure' : ''}: ${actsWords(box, one.acts, 'en')}. ${whyWords(one.why, 'en', box.one('account', entry.account)?.currency ?? '')}`).join('\n') || '  no guess'}`), ...(all.length > MOST ? [`and ${all.length - MOST} more`] : [])].join('\n')
}
interface Said { line: string; guess?: number; to?: string[]; rest?: RestIs; heap?: string }
function actsFor(box: Box, entry: Entry, said: Said, all: ReturnType<typeof waiting>): Act[] {
  if (said.to?.length) {
    const world = worldOf(box), picked = said.to.map((one): Picked => { const [of, id] = addressOf(one) ?? [], due = world.dues.find((each) => each.id === id), noted = world.noted.find((each) => each.of === of && each.id === id), other = world.others.find((each) => each.id === id && each.account !== entry.account); if (due) return { is: 'due', one: due }; if (noted) return { is: 'noted', one: noted }; if (other) return { is: 'move', one: other }; throw new Wrong(`${one} does not wait for money.`) })
    const acts = actsOf(entry.cents, picked, said.rest ?? (said.heap ? 'heap' : undefined), said.heap)
    if (!acts) { const ways = restOf(entry.cents, picked); throw new Wrong(ways.length ? `That does not come to the line. Say what the rest is: ${ways.join(', ')}.` : 'That does not come to the line.') }
    return acts
  }
  if (said.heap) return [{ do: 'heap', heap: said.heap, cents: entry.cents }]
  const one = all.find((each) => each.entry.id === entry.id)?.guesses[(said.guess ?? 1) - 1]
  if (!one) throw new Wrong('There is no such guess. Say to which invoice, order or bill it goes, or which heap.')
  return one.acts
}
export function bankFor(box: Box, given: { statement?: string; account?: string; book?: Said[] }): string {
  const out: string[] = []
  if (given.statement) {
    const house = box.one('house', 'house')!, read = readStatement(given.statement, { currency: house.currency, today: dayKey(Date.now()), known: box.all('account').flatMap((one) => one.reads ?? []) })
    if ('wrong' in read) throw new Wrong(read.wrong === 'empty' ? 'There is no line in it.' : 'That is no statement I can read. CSV, OFX, QIF, CAMT.053, MT940, or lines with a day, words and an amount.')
    if (read.asks.length) throw new Wrong(`It is not clear which ${read.asks.includes('days') ? 'number is the day and which the month' : 'column is which'}. A person brings this one in, at Money, Bank.`)
    for (const sheet of read.sheets) {
      const named = given.account?.trim(), there = box.all('account'), found = accountOf(box, sheet, read.columns) ?? (named && there.some((one) => one.name.toLowerCase() === named.toLowerCase() || `account/${one.id}` === named) ? pick(there, (one) => one.name, named, 'account', 'account') : undefined)
      if (!found && !named) throw new Wrong(`Say whose account it is: ${[...there.map((one) => `${one.name} (account/${one.id})`), 'or the name of a new one'].join(', ')}.`)
      const account: Account = found ?? { id: newId(), name: named!, ...(sheet.account ? { number: sheet.account } : {}), currency: sheet.currency, by: box.me, at: Date.now() }, made = bringIn(box, account, sheet, 'statement', read.columns)
      out.push(`${account.name} (account/${account.id}): ${made.fresh.length} new lines${made.known ? `, ${made.known} were there already` : ''}${sheet.gaps.length ? '. Its balances do not add up: something is missing in the file' : sheet.proved ? '. Its balances add up' : ''}${sheet.left.length ? `. ${sheet.left.length} lines could not be read` : ''}.`)
    }
  }
  if (given.book?.length) {
    const all = waiting(box)
    for (const said of given.book) {
      const entry = pick(box.all('entry'), (one) => one.words, said.line, 'line', 'entry'), acts = actsFor(box, entry, said, all), habit = said.to || said.heap ? undefined : all.find((one) => one.entry.id === entry.id)?.guesses[(said.guess ?? 1) - 1]?.habit, words = actsWords(box, acts, 'en'), stop = cannot(box, entry, acts) ?? book(box, entry, acts, habit ? { habit } : {})
      if (stop) throw new Wrong(`${said.line}: ${cannotSays(stop, 'en')}`)
      out.push(`${lineWords(box, entry)}: ${words}`)
    }
  }
  return out.length ? out.join('\n') : waits(box)
}
