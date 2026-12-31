// A pause before a new action starts another task. A pause in a name or a shopping list stays a pause.
import { readLine, type Known, type Read } from './read.ts'

const action = /^(?:call|ask|buy|order|send|email|text|book|check|pick up|clean|review|finish|print|pay|write|schedule|meet|prepare|bring|replenish|update|confirm|we need|i need|gọi|hỏi|nhờ|mua|đặt|gửi|kiểm tra|lấy|dọn|in|trả|viết|hẹn|chuẩn bị|mang|cần|chúng ta cần)(?:\s|$)/iu
const correction = /^(?:no,?\s+make it|make that|không,?\s+(?:đổi|sửa) (?:thành|sang))\s+/iu
type Now = Parameters<typeof readLine>[1]
/** Some browsers omit punctuation. Only split a bare action after an explicit day or time. */
function unpunctuated(text: string, now: Now) {
  const pieces: string[] = []
  let start = 0
  for (const gap of text.matchAll(/\s+/g)) {
    const next = gap.index + gap[0].length
    if (!action.test(text.slice(next))) continue
    const before = text.slice(start, gap.index), read = readLine(before, now, [], false, true)
    const end = read.marks.at(-1)
    if (read.title && end?.until === before.length && (end.is === 'day' || end.is === 'time')) {
      pieces.push(before); start = next
    }
  }
  pieces.push(text.slice(start))
  return pieces
}
function parts(text: string, now: Now) {
  const lines: string[] = []
  for (const raw of text.normalize('NFC').split(/[\r\n;]+|(?<!\d)[.!?]\s+(?=\p{Lu})/u)) {
    let line = ''
    for (const piece of raw.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '').split(/(?=(?<!\bno)(?<!không),(?!\d)|(?<!,)\s+(?:and then|then|and|rồi|sau đó|và|no,? make it|không,? đổi)\s+)/iu)) {
      const next = piece.replace(/^,?\s*(?:(?:and then|then|and|rồi|sau đó|và)\s+)?/iu, '')
      if (line && (action.test(next) || correction.test(next) || /^(?:,\s*)?(?:then|rồi|sau đó)\s+/iu.test(piece.trim()))) {
        lines.push(line.trim()); line = next
      } else line += piece
    }
    if (line.trim()) lines.push(line.trim())
  }
  return lines.flatMap(line => unpunctuated(line.replace(/^Mai (?=\d{1,2}(?:h| giờ|:))/u, 'mai '), now))
}

/** All three inputs use the quick-line reader. Only explicit assignments count. Asking somebody for a thing is work for the speaker. */
export function readTasks(text: string, now: Now, known: Known[]): Read[] {
  const people = known.filter(one => one.is === 'who'), tasks: Read[] = []
  for (const line of parts(text, now)) {
    const prior = tasks.at(-1), fix = prior && correction.test(line)
    const input = (fix ? line.replace(correction, '') : line).replace(/[.!]$/, '')
    const read = readLine(input, now, people, false, true)
    // Another day or time still in the title means we cannot safely choose. Preserve the original words.
    const day = read.marks.find(one => one.is === 'day' && !input.slice(one.from, one.until).match(/^(not before|không)/iu))
    const rest = day || read.time !== undefined ? readLine(read.title, now, [], false, true) : undefined
    const uncertain = day && (/^(?:next (?:week|month)|tuần (?:sau|tới)|tháng (?:sau|tới))$/iu.test(input.slice(day.from, day.until)) ||
      /\b(?:maybe|perhaps|possibly)\b|có thể|chưa chắc|(?:^|\s)(?:or|hoặc|hay)\s/iu.test(input) ||
      /(?:^|\s)(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|1[0-2])(?:\/|\s|$)/u.test(input))
    if (uncertain || rest?.day || rest?.time !== undefined || read.again || read.notBefore || read.until !== undefined) {
      const marks = read.marks.filter(one => one.is === 'who')
      const title = marks.reduceRight((title, mark) => title.slice(0, mark.from) + title.slice(mark.until), input).replace(/\s+/g, ' ').trim()
      tasks.push({ title: title || line, who: read.who, which: read.which, values: {}, marks }); continue
    }
    if (fix && prior && !read.title && (day || read.time !== undefined || read.who.length || read.which)) {
      if (day) prior.day = read.day
      if (read.time !== undefined) { prior.time = read.time; prior.until = read.until }
      if (read.who.length || read.which) { prior.who = read.who; prior.which = read.which }
      continue
    }
    if (fix || !read.title) tasks.push({ title: line, who: [], values: {}, marks: [] })
    else tasks.push(read)
  }
  for (const task of tasks) task.title = task.title.replace(/^\p{Ll}(?!\p{Lu})/u, initial => initial.toUpperCase())
  return tasks
}

/** What turns a sentence into something to do: it starts with the deed, asks for one, or says that one is needed. */
const asks = [
  /\?$|^(?:is|are|do|does|did|when|where|what|who|how|why|which)\s|\b(?:please|pls|can you|could you|would you|will you|can we|could we|can someone|need to|needs? (?:a|an|the|new|more)|must|have to|don['’]t forget|remember to|let['’]s|make sure)\b/iu,
  /(?:^|\s)(?:giúp|làm ơn|vui lòng|cần|phải|hãy|nhớ|đừng quên|được không|được ko)(?=\s|$)/iu,
]
const notDeed = /^in\s+(?:the|a|an|my|our|your|case|fact|general|[a-z]+ing)\s/iu
const lead = /^(?:quick (?:one|question)|one (?:more )?(?:thing|question)|question|by the way|btw|also|hi|hello|hey|à|chào|cho (?:em|mình|tôi) hỏi)(?:\s[^\s:,.!?]+){0,2}\s*[:,]\s*/iu
const polite = /^(?:(?:please|pls)\s+|(?:can|could|would|will) you\s+(?:please\s+)?)/iu, soft = /(?:,?\s+please|\s+(?:được|đc) (?:không|ko)(?:\s+(?:ạ|anh|chị|em|bạn))*|\s+(?:nhé|nha|ạ))\s*\??$/iu
export type Found = Read & { /** Its place in the message, so one taken away is offered again. */ nth: number }

/** A message is mostly talk around one wish: "Here it is. Can you change it before I pay?" Only what asks for something becomes a task at once, a list becomes all of
 *  its lines, and the rest is offered for one press. A message that asks for nothing still gives its longest sentence, because somebody pressed "Make a task". */
export function messageTasks(text: string, now: Now, known: Known[]): { asked: Found[]; rest: Found[] } {
  const found = text.split(/[\r\n]+/).flatMap((line) => readTasks(line, now, known).map((read) => {
    const said = read.title.replace(lead, ''), wish = said.replace(polite, '').replace(polite.test(said) ? /\s*\?$/u : /$^/u, '').replace(soft, '').trim()
    return { read, asks: /^\s*(?:[-*•]|\d+[.)])\s+/.test(line) || (action.test(said) && !notDeed.test(said)) || asks.some((one) => one.test(said)), title: (wish || read.title).replace(/^\p{Ll}(?!\p{Lu})/u, (one) => one.toUpperCase()) }
  }))
  const longest = found.reduce((best, one, n) => (one.title.length > (found[best]?.title.length ?? 0) ? n : best), 0), any = found.some((one) => one.asks)
  const all = found.map((one, nth) => ({ ...one.read, title: one.title, nth, on: any ? one.asks : nth === longest }))
  const pick = (on: boolean) => all.filter((one) => one.on === on).map(({ on: _, ...one }) => one)
  return { asked: pick(true), rest: pick(false) }
}

/** The day a line of a page asks for, and its words without it. Two things to do in one line, or a day nobody is sure of: the line stays as it is. */
export function dayFrom(line: string, now: Now): Pick<Read, 'title' | 'day'> {
  const read = readTasks(line, now, [])
  return read.length === 1 && read[0]!.day && read[0]!.time === undefined && !read[0]!.again ? { title: read[0]!.title, day: read[0]!.day } : { title: line.replace(/^\p{Ll}(?!\p{Lu})/u, initial => initial.toUpperCase()) }
}
