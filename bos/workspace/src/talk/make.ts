// origin: siso build. What a line in a room can become instead of words: "/" and one of these. The line is read as it is typed, sent
// it is the thing itself, and the message carries it.
import { short } from '../base/cut.ts'
import type { Box } from '../base/box.ts'
import { newId, type Message, type Person, type Room } from '../base/model.ts'
import { giveJob } from '../agents/jobs.ts'
import { plan } from '../calendar/change.ts'
import { HOUR, MINUTE, dayIn, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { makeDoc } from '../docs/pages.ts'
import { write } from '../docs/door.ts'
import { readLine, type Mark, type Read } from '../mine/read.ts'
import { jot, knownIn, nowIn, tasksTable } from '../mine/work.ts'
import { orderOf } from '../fields/values.ts'
import { insideOf } from './rooms.ts'
import { brief } from '../base/brief.ts'

/** Longer than anybody reads in a room. */
export const isLong = (words: string) => words.length > 1_400 || words.split('\n').length > 24
/** All of it as a page: called what its first line says, and carried by a message. */
export function pageOf(box: Box, words: string): Pick<Message, 'carries'> {
  const [head = '', ...rest] = words.trim().split('\n'), whole = head.length <= 80, title = head.replace(/^#+\s*|[*`]/g, '').trim()
  return { carries: { of: 'doc', id: makeDoc(box, { title: whole ? title : short(title, 70), icon: 'FileText:info', body: write(whole && rest.length ? rest.join('\n').trim() : words.trim()) }).id } }
}
export const MAKES = ['task', 'meet', 'vote', 'job', 'page'] as const
export type Make = (typeof MAKES)[number]
type Said = Partial<Message> & { words: string }

export const readTask = (box: Box, line: string, literal?: Mark[]): Read => { const mdy = orderOf([]) === 'mdy', now = nowIn(box), tasks = tasksTable(box.all('table')), first = readLine(line, now, knownIn(box, tasks), mdy, literal), other = box.one('table', first.table); return other ? { ...readLine(line, now, knownIn(box, other), mdy, literal), table: other.id } : first }

const human = (box: Box, id: string) => { const one = box.one('person', id); return !!one && !one.agent && !one.left }
/** Nobody named: everybody in the room. No day: today, or tomorrow once the hour is over; no hour: the next full one. */
export function readMeet(box: Box, room: Room, line: string): { title: string; start: number; end: number; people: string[] } {
  const said = readLine(line, nowIn(box), knownIn(box, undefined), orderOf([]) === 'mdy'), zone = zoneOf(box), now = Date.now(), next = Math.ceil(now / HOUR) * HOUR
  const day = said.day ?? dayIn(said.time === undefined ? next : now, zone), at = (minute: number) => fromWall(wallOf(day) + minute * MINUTE, zone)
  let start = said.time !== undefined ? at(said.time) : said.day ? at(10 * 60) : next
  if (!said.day && start < now) start += 24 * HOUR
  const end = said.until !== undefined && said.time !== undefined && said.until > said.time ? start + (said.until - said.time) * MINUTE : start + HOUR
  return { title: said.title, start, end, people: [...new Set([box.me, ...(said.who.length ? said.who : insideOf(box, room).filter((id) => human(box, id)))])] }
}
/** "Where do we eat? Pho, pizza or salad". Without anything to choose from it is yes or no. */
export function readVote(line: string, lang: 'en' | 'vi'): { question: string; options: string[] } {
  const lines = brief(line).split('\n').map((one) => one.trim()).filter(Boolean), mark = lines[0]?.indexOf('?') ?? -1, question = mark >= 0 ? lines[0]!.slice(0, mark + 1) : (lines[0] ?? ''), rest = mark >= 0 ? [lines[0]!.slice(mark + 1), ...lines.slice(1)] : lines.slice(1)
  const options = [...new Set(rest.flatMap((one) => one.replace(/^[-*•]\s*/, '').split(/\s*[,;/]\s*|\s+(?:or|hoặc|hay)\s+/i)).map((one) => one.trim().replace(/[.?]$/, '')).filter(Boolean))].slice(0, 12)
  return { question: question.trim(), options: options.length > 1 ? options.map((one) => one[0]!.toUpperCase() + one.slice(1)) : lang === 'vi' ? ['Có', 'Không'] : ['Yes', 'No'] }
}
/** The agent that is named, else the one you are talking to, else one in the room, else any. The name does not stand in the job. */
export function readJob(box: Box, room: Room, said: string): { agent?: Person; words: string } {
  const agents = box.all('person').filter((one) => one.agent && !one.left && !one.off), named = [...said.matchAll(/@\[person:([^\]]+)\]/g)].map((one) => agents.find((each) => each.id === one[1])).find(Boolean)
  return { agent: named ?? agents.find((one) => room.people.includes(one.id)) ?? agents[0], words: (named ? said.replace(`@[person:${named.id}]`, '') : said).replace(/\s+/g, ' ').trim() }
}
/** `line` is as typed, `said` with every name as its token. Nothing comes back when there is not enough to make it. */
export function makeOf(box: Box, room: Room, make: Make, line: string, said: string, literal?: Mark[]): Said | undefined {
  const lang = box.one('house', 'house')?.lang ?? 'en'
  if (make === 'task') { const row = jot(box, readTask(box, line, literal)); return row && { words: '', carries: { of: 'row', id: row.id } } }
  if (make === 'meet') { const { title, ...rest } = readMeet(box, room, line); if (!title) return; const day = plan(box, { id: newId(), title, ...rest, tone: 'action', by: box.me }); return { words: '', carries: { of: 'day', id: day.id } } }
  if (make === 'vote') { const { question, options } = readVote(said, lang); return question ? { words: question, vote: { options } } : undefined }
  if (make === 'job') { const { agent, words } = readJob(box, room, said); if (!agent || !words) return; const job = giveJob(box, agent.id, words, { of: 'room', id: room.id }); return { words: '', carries: { of: 'job', id: job.id } } }
  const doc = said.trim() && makeDoc(box, { title: line.trim() })
  return doc ? { words: '', carries: { of: 'doc', id: doc.id } } : undefined
}
/** Taking one gives up the other, unless more than one may be taken. */
export function takeVote(box: Box, message: Message, option: number) {
  const now = box.one('message', message.id); if (!now?.vote || now.vote.shut) return
  const key = `vote.${option}`, on = !(now.marks[key] ?? []).includes(box.me), marks = { ...now.marks }
  for (const one of Object.keys(marks)) if (one.startsWith('vote.') && (one === key || !now.vote.many)) marks[one] = marks[one]!.filter((id) => id !== box.me)
  if (on) marks[key] = [...(marks[key] ?? []), box.me]
  box.patch('message', message.id, { marks })
}

/** Expand the editor's person tokens before giving a message to the same reader as My Day. */
export const taskWords = (box: Box, words: string) => words.replace(/@\[person:([^\]]+)\]/g, (token, id: string) => {
  const person = box.one('person', id)
  return person ? '@' + person.name : token
}).replace(/\*\*(.+?)\*\*/g, '$1')
