// origin: siso build. Which lines of a file are new. Two exports overlap, one is brought in twice, the same days come once as CSV and once
// as MT940: a line that is there already is not counted again. Each line that is there answers for one line and no more.
import { words as wordsIn } from './names.ts'
import type { Format, Line } from './sheet.ts'

export type Had = Pick<Line, 'on' | 'cents' | 'words' | 'who' | 'mark' | 'after'> & { id: string; format: Format }
const all = (one: Pick<Line, 'words' | 'who'>) => wordsIn(`${one.who ?? ''} ${one.words}`)
export function freshOf(lines: Line[], had: Had[], format: Format): { fresh: Line[]; known: { line: Line; id: string }[] } {
  const byDay = new Map<string, Had[]>()
  for (const one of had) { const key = `${one.on} ${one.cents}`; byDay.set(key, [...(byDay.get(key) ?? []), one]) }
  const used = new Set<string>(), found = new Map<Line, string>(), said = new Map<Line | Had, string[]>(), wordsAt = (one: Line | Had) => { let got = said.get(one); if (!got) said.set(one, got = all(one)); return got }
  const both = <T,>(a: T | undefined, z: T | undefined) => a !== undefined && z !== undefined
  // The surest way first, over all lines, so that a likeness never takes what belongs to another.
  const ways: ((a: Line, z: Had) => boolean)[] = [
    (a, z) => both(a.mark, z.mark) && a.mark === z.mark,
    (a, z) => both(a.after, z.after) && a.after === z.after,
    (a, z) => !(z.format === format && both(a.mark, z.mark)) && !both(a.after, z.after) && wordsAt(a).join(' ') === wordsAt(z).join(' '),
    // Another kind of file says the same in other words.
    (a, z) => z.format !== format && !both(a.after, z.after) && (!wordsAt(a).length || !wordsAt(z).length || wordsAt(a).some((one) => one.length > 2 && wordsAt(z).includes(one))),
  ]
  // A bank that says it by itself says it the evening before the paper does: its own number is the same.
  if (had.some((one) => one.format === 'feed')) for (const line of lines) { const same = line.mark ? had.find((one) => one.format === 'feed' && !used.has(one.id) && one.mark === line.mark && one.cents === line.cents && Math.abs(Date.parse(one.on) - Date.parse(line.on)) <= 5 * 86_400_000) : undefined; if (same) { used.add(same.id); found.set(line, same.id) } }
  for (const way of ways) for (const line of lines) { if (found.has(line)) continue; const same = byDay.get(`${line.on} ${line.cents}`)?.find((one) => !used.has(one.id) && way(line, one)); if (same) { used.add(same.id); found.set(line, same.id) } }
  return { fresh: lines.filter((one) => !found.has(one)), known: [...found].map(([line, id]) => ({ line, id })) }
}
