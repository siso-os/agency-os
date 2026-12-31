// origin: siso build. A figure in large type whose digits roll when it changes while you look, and how it moved.
import type { CSSProperties } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import type { Lang } from '../base/model.ts'
import type { Move, Unit } from './facts.ts'

const DIGITS = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9'
/** Counted from the right, so the ones stay the ones when it grows by a digit. */
export function Roll({ text }: { text: string }) {
  const all = [...text]
  return <span className="ws-num-roll" style={{ '--n': Math.max(3, all.reduce((n, one) => n + (/\d/.test(one) ? 1 : /[\s.,:]/.test(one) ? .45 : .85), 0)) } as CSSProperties}><span className="sr-only">{text}</span><span aria-hidden="true">{all.map((one, n) => { const at = all.length - n; return /\d/.test(one) ? <i key={at} data-thin={one === '1' || undefined} style={{ '--d': Number(one) } as CSSProperties}><b>{DIGITS}</b></i> : <em key={`${at}${one}`} data-small={/[a-zà-ỹ%$€£₫]/i.test(one) || undefined} data-gap={/\s/.test(one) || undefined}>{one}</em> })}</span></span>
}

/** More is good news of some figures and bad news of others, and of the rest it is only news. */
const GOOD: Record<string, 1 | -1> = { in: 1, left: 1, both: 1, late: -1, wait: -1, waiting: -1, share: 1, done: 1, new: 1, jobs: 1 }
export interface Moved { way: 1 | -1 | 0; by: string; good?: boolean }
export function movedBy(move: Move, unit: Unit, figure: string | undefined, lang: Lang): Moved | null {
  if (move.now === null || move.was === null) return null
  const diff = move.now - move.was, way = Math.abs(diff) < 1e-9 ? 0 : diff > 0 ? 1 : -1, share = move.was ? Math.abs(diff / move.was) : 0
  const by = way === 0 ? (lang === 'vi' ? 'Như cũ' : 'The same') : unit.is === 'percent' ? `${formatNumber(Math.abs(Math.round(diff)))} ${lang === 'vi' ? 'điểm' : Math.abs(Math.round(diff)) === 1 ? 'point' : 'points'}` : !move.was || share > 3 ? unit.whole(Math.abs(diff)) : `${formatNumber(Math.max(1, Math.round(share * 100)))}%`
  return { way, by, ...(way && figure && GOOD[figure] ? { good: GOOD[figure] === way } : {}) }
}
export function MoveChip({ moved }: { moved: Moved }) {
  const Icon = moved.way > 0 ? ArrowUpRight : moved.way < 0 ? ArrowDownRight : ArrowRight
  return <b className="ws-num-moved" data-good={moved.good}><Icon aria-hidden="true" />{moved.by}</b>
}
