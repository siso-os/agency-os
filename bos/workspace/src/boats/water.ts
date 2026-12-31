// origin: siso build. The stone loses forward speed and height with every bounce.
export function skips(dx: number, dy: number, ms: number) {
  if (Math.abs(dx) < 22 || Math.abs(dy) > Math.abs(dx)) return 0
  const flat = 1 - Math.abs(dy / dx)
  return Math.min(9, 1 + Math.floor((Math.abs(dx) / Math.max(42, ms)) * (1 + 4 * flat)))
}
export function route(x: number, end: number, count: number) {
  const at = (n: number) => x + ((end - x) * (1 - 0.79 ** n)) / (1 - 0.79 ** count)
  let start = 0
  return Array.from({ length: count }, (_, i) => {
    const duration = 275 * 0.86 ** i
    const hop = { start, duration, from: at(i), to: at(i + 1), height: 25 * 0.69 ** i }
    start += duration
    return hop
  })
}
export function firstDay(day: string, hour: number) {
  const date = new Date(day + 'T00:00:00Z')
  if (date.getUTCDay() === 5 && hour >= 17) date.setUTCDate(date.getUTCDate() - 4)
  return date.toISOString().slice(0, 10)
}
export function pennant(who: string) {
  let n = 0
  for (const letter of who) n = (31 * n + letter.charCodeAt(0)) >>> 0
  return ['#ee4d32', '#52cdbc', '#f4ac23', '#718ff7', '#eb658e', '#b591f8'][n % 6]!
}

// The row update stamps its author just before Box stamps completion.
// Later edits must never transfer the pennant to a new editor.
export function finisher(row: { at: number; by: string } | undefined, done: number, assigned: string) {
  return row && row.at <= done && done - row.at < 1000 ? row.by : assigned
}
