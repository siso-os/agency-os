// origin: siso build. How long somebody waits for us and what they wrote last, in a few words. The inbox says it in its list, and the customers in theirs.
import { useBox } from '../base/box.ts'
import type { Turn } from '../base/model.ts'
import { daysTo, when, words } from '../base/words.ts'
import { HOUR } from './threads.ts'

const useT = words(
  { min: 'min', h: 'h', d: 'd', picture: 'A picture', voice: 'A voice note', film: 'A film', file: 'A file', place: 'A place', card: 'A contact' },
  { min: 'ph', h: 'giờ', d: 'ngày', picture: 'Một tấm ảnh', voice: 'Tin nhắn thoại', film: 'Một đoạn phim', file: 'Một tệp', place: 'Một địa điểm', card: 'Một danh thiếp' },
)
/** How far the time we promised is used up: over it, nearly, or not yet. */
export const waitTone = (share: number) => (share >= 1 ? 'long' : share >= .6 ? 'near' : '')
export function useWait() {
  const box = useBox(), t = useT()
  const long = (ms: number) => (ms < HOUR ? `${Math.max(1, Math.round(ms / 60_000))} ${t.min}` : ms < 48 * HOUR ? `${Math.floor(ms / HOUR)} ${t.h}` : `${Math.floor(ms / HOUR / 24)} ${t.d}`)
  return {
    /** Since when they wait: so long today, or the day it was. */
    since: (at: number, now: number) => (daysTo(at) ? when(at) : long(now - at)),
    /** What was written, or what was sent instead of words. */
    said(turn: Turn | undefined): string {
      if (!turn || turn.words) return turn?.words ?? ''
      const type = box.one('file', turn.files?.[0])?.type ?? ''
      return turn.place ? t.place : turn.card ? t.card : type.startsWith('image/') ? t.picture : type.startsWith('audio/') ? t.voice : type.startsWith('video/') ? t.film : t.file
    },
  }
}
