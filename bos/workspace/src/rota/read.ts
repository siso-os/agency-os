// origin: siso build. How many are needed, as somebody says it: "Fri 18:00 to 23:00: 2 bar, 1 kitchen", "T2–T6 9–17: 1 quầy". A page
// shows it as it is understood while it is typed, and an agent hands over the same line.
import { newId, type Lang, type Need, type Post, type Tone } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/words.ts'
import { keyOf, wallOf } from '../calendar/times.ts'
import { timeOf } from './plan.ts'
import { sayDay } from './say.ts'
import { brief } from '../base/brief.ts'

export interface Said { days: number[]; /** A single day instead of every week. */ date?: string; from: string; until: string; needs: { many: number; name: string }[] }
const DAYS: Record<string, number> = { mon: 1, monday: 1, mondays: 1, tue: 2, tues: 2, tuesday: 2, tuesdays: 2, wed: 3, wednesday: 3, wednesdays: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, thursdays: 4, fri: 5, friday: 5, fridays: 5, sat: 6, saturday: 6, saturdays: 6, sun: 7, sunday: 7, sundays: 7, t2: 1, t3: 2, t4: 3, t5: 4, t6: 5, t7: 6, cn: 7 }
const LONG: [RegExp, string][] = [[/thu hai/g, 't2'], [/thu ba/g, 't3'], [/thu tu/g, 't4'], [/thu nam/g, 't5'], [/thu sau/g, 't6'], [/thu bay/g, 't7'], [/thu ([2-7])\b/g, 't$1'], [/chu nhat/g, 'cn'], [/\b(every ?day|daily|moi ngay|ca tuan|hang ngay)\b/g, 'mon-sun'], [/\b(weekdays?|ngay thuong|trong tuan)\b/g, 'mon-fri'], [/\b(weekends?|cuoi tuan)\b/g, 'sat-sun']]
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const TIME = String.raw`(\d{1,2})(?:[:.h](\d{2}))?h?\s*(am|pm)?`, SPAN = new RegExp(String.raw`(?:from|tu)?\s*\b${TIME}\s*(?:-|to|until|till|den)\s*${TIME}(?!\w|:\d)`)
const time = (h: string, m = '0', half?: string) => { const n = Number(h) % (half ? 12 : 25) + (half === 'pm' ? 12 : 0); return n > 24 || Number(m) > 59 ? undefined : timeOf(n * 60 + Number(m)) }

export function readNeeds(words: string, today: string): Said | undefined {
  let said = fold(brief(words)).replace(/[–—]/g, '-').trim(); for (const [long, short] of LONG) said = said.replace(long, short)
  const days: number[] = []; let date = /\b(\d{4}-\d\d-\d\d)\b/.exec(said)?.[1]
  if (date) said = said.replace(date, ' ')
  const named = date ? null : new RegExp(String.raw`\b(?:(\d{1,2})\s*(${MONTHS.join('|')})[a-z]*|(${MONTHS.join('|')})[a-z]*\s*(\d{1,2})|(\d{1,2})/(\d{1,2}))\b`).exec(said)
  if (named) {
    const [all, a, b, c, d, e, f] = named, day = Number(a ?? d ?? e), month = f ? Number(f) : MONTHS.indexOf(b ?? c!) + 1, on = (year: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, near = on(Number(today.slice(0, 4))), at = near < today ? on(Number(today.slice(0, 4)) + 1) : near
    if (Number.isNaN(wallOf(at)) || keyOf(wallOf(at)) !== at) return
    date = at; said = said.replace(all, ' ')
  }
  const span = SPAN.exec(said)
  if (!span) return
  // Days stand before the hours: after them a job may be called like one.
  if (!date) for (const [, a, z] of said.slice(0, span.index).matchAll(/\b([a-z]+\d?)\b(?:\s*(?:-|to|den)\s*\b([a-z]+\d?)\b)?/g)) { const from = DAYS[a!], to = z ? DAYS[z] : undefined; if (from && to) for (let day = from; ; day = day % 7 + 1) { days.push(day); if (day === to) break } else days.push(...[from, to].filter((day) => day !== undefined)) }
  if (!days.length && !date) return
  const from = time(span[1]!, span[2], span[3] ?? (span[6] === 'pm' && Number(span[1]) < Number(span[4]) && Number(span[1]) !== 12 ? 'pm' : undefined)), until = time(span[4]!, span[5], span[6])
  if (!from || !until || from === until) return
  const rest = said.slice(span.index + span[0].length), folded = rest.replace(/^[\s:,]+/, ''), needs = folded.split(/,|;|\+|\band\b|\bva\b/).flatMap((part) => { const one = /^\s*(\d{1,2})?\s*(?:x\s+)?(.+?)\s*$/.exec(part); return one && Number(one[1] ?? 1) > 0 ? [{ many: Number(one[1] ?? 1), name: spelt(words, one[2]!) }] : [] })
  return needs.length ? { days: [...new Set(days)].sort(), ...(date ? { date } : {}), from, until, needs } : undefined
}
/** The word as it was typed, with its capitals and marks. */
const spelt = (words: string, folded: string) => { for (let from = words.length - folded.length; from >= 0; from--) for (let long = folded.length; long <= folded.length + 6; long++) { const part = words.slice(from, from + long); if (fold(part) === folded) return part.trim() } return folded }

export const postNamed = (posts: Post[], name: string) => { const said = fold(name), one = (list: Post[]) => (list.length === 1 ? list[0] : undefined); return posts.find((post) => fold(post.name) === said) ?? one(posts.filter((post) => fold(post.name).startsWith(said) || said.startsWith(fold(post.name)))) }
const TONES: Tone[] = ['action', 'ok', 'warn', 'info', 'neutral', 'crit']
export const newPost = (box: Box, name: string): Post => { const all = box.all('post').filter((one) => !one.bin), tone = TONES.find((each) => !all.some((one) => one.tone === each)) ?? TONES[all.length % 5]!; return box.put('post', { id: newId(), name: name.replace(/^./u, (one) => one.toUpperCase()), tone, order: Math.max(0, ...all.map((one) => one.order)) + 1, who: [], needs: [], by: box.me, at: Date.now() }) }
/** Written down: the same hours on the same days are said anew, not twice. */
export function layNeeds(box: Box, said: Said) {
  box.together(() => {
    for (const { many, name } of said.needs) {
      const post = postNamed(box.all('post').filter((one) => !one.bin), name) ?? newPost(box, name), hours = { from: said.from, until: said.until }, at = { by: box.me, at: Date.now() }
      if (said.date) { const had = (post.dates?.[said.date] ?? post.needs.filter((one) => one.days.includes((new Date(wallOf(said.date!)).getUTCDay() + 6) % 7 + 1)).map((one) => ({ ...one, days: [] }))).filter((one) => one.from !== said.from || one.until !== said.until); box.patch('post', post.id, { dates: { ...post.dates, [said.date]: [...had, { id: newId(), days: [], ...hours, many }] }, ...at }); continue }
      const left = post.needs.flatMap((one): Need[] => { if (one.from !== said.from || one.until !== said.until) return [one]; const days = one.days.filter((day) => !said.days.includes(day)); return days.length ? [{ ...one, days }] : [] })
      box.patch('post', post.id, { needs: [...left, { id: newId(), days: said.days, ...hours, many }], ...at })
    }
  })
}
/** "Mon – Fri", "Fri, Sat". */
export function sayDays(days: number[], lang: Lang): string {
  const one = (day: number) => sayDay(`2024-01-0${day}`, { weekday: 'short' }, lang), out: string[] = []
  for (let n = 0; n < days.length; n++) { let end = n; while (days[end + 1] === days[end]! + 1) end++; out.push(end - n > 1 ? `${one(days[n]!)} – ${one(days[end]!)}` : days.slice(n, end + 1).map(one).join(', ')); n = end }
  return out.join(', ')
}
