// origin: siso build. What stands on the board and in which order, a maker's own days, and the file of exactly what is on the screen.
import { safeCsvCell } from '@siso-blocks/bos'
import type { Commission, CommissionState } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { ON_BOARD, isOpen } from './piece.ts'

export interface Look { maker?: string; words?: string }
export const isLate = (one: Pick<Commission, 'state' | 'day'>, today: string) => !!one.day && one.day < today && isOpen(one) && one.state !== 'asked'
/** Late ones first, then by the day it is promised, or hoped for; those without a day last, the oldest first. */
export function sorted(all: readonly Commission[]): Commission[] {
  const day = (one: Commission) => one.day ?? one.wants ?? '9999'
  return [...all].sort((a, z) => (day(a) < day(z) ? -1 : day(a) > day(z) ? 1 : a.at - z.at || (a.id < z.id ? -1 : 1)))
}
/** `maker` is somebody's id, or `-` for those nobody makes yet. */
export function seen(all: readonly Commission[], { maker, words }: Look): Commission[] {
  const look = fold(words ?? '').split(/\s+/).filter(Boolean)
  return all.filter((one) => (!maker || (maker === '-' ? !one.maker : one.maker === maker)) && (!look.length || (() => { const text = fold(`${one.who} ${one.number} ${one.title} ${one.words} ${one.exact ?? ''}`); return look.every((each) => text.includes(each)) })()))
}
export function columnsOf(all: readonly Commission[], look: Look): { state: CommissionState; all: Commission[] }[] { const some = sorted(seen(all, look)); return ON_BOARD.map((state) => ({ state, all: some.filter((one) => one.state === state) })) }
/** Everything finished, the newest first. */
export const finished = (all: readonly Commission[], look: Look) => seen(all, look).filter((one) => !isOpen(one)).sort((a, z) => z.steps.at(-1)!.at - a.steps.at(-1)!.at)
/** What somebody makes, day by day. What is late stands under today, first. */
export function daysOf(all: readonly Commission[], maker: string, today: string): { day: string; all: Commission[] }[] {
  const mine = sorted(all.filter((one) => one.maker === maker && (one.state === 'agreed' || one.state === 'making' || one.state === 'check'))), days = new Map<string, Commission[]>()
  for (const one of mine) { const day = !one.day ? '' : one.day < today ? today : one.day; days.set(day, [...(days.get(day) ?? []), one]) }
  return [...days].sort(([a], [z]) => (a === '' ? 1 : z === '' ? -1 : a < z ? -1 : 1)).map(([day, some]) => ({ day, all: some }))
}
/** A table as a file: what begins like a sum of a spreadsheet is words. */
export const tableFile = (rows: readonly (readonly (string | number)[])[]) => `\ufeff${rows.map((row) => row.map(safeCsvCell).join(',')).join('\r\n')}\r\n`
