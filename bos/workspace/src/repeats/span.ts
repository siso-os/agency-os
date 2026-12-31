// origin: siso build. The days a bill is for, in the words people use: "January 2027", "2027", "17 January – 16 February 2027".
import type { Lang } from '../base/model.ts'

const at = (day: string) => new Date(`${day}T00:00:00Z`), PLACE = { en: 'en-GB', vi: 'vi-VN' } as const
export function spanWords({ from, until }: { from: string; until: string }, lang: Lang): string {
  const say = (how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(PLACE[lang], { ...how, timeZone: 'UTC' })
  const next = new Date(at(until).getTime() + 86_400_000).toISOString().slice(0, 10)
  if (from.endsWith('-01-01') && next.endsWith('-01-01') && Number(next.slice(0, 4)) === Number(from.slice(0, 4)) + 1) return from.slice(0, 4)
  if (from.slice(0, 7) === until.slice(0, 7) && from.endsWith('-01') && next.endsWith('-01')) return say({ month: 'long', year: 'numeric' }).format(at(from))
  return from === until ? say({ day: 'numeric', month: 'long', year: 'numeric' }).format(at(from)) : say({ day: 'numeric', month: 'long', year: 'numeric' }).formatRange(at(from), at(until))
}
