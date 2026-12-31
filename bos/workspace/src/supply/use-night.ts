// origin: siso build. What the night prepared, as the page of codes shows it: what waits, what was put aside, and the proven ones it took by itself. In English and Vietnamese.
import { useMemo, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { nightCodes, putAside, tookStill } from './night.ts'
import { fill } from './say.ts'
import type { Their, Work } from './work.ts'

export const useNightT = words({
  tab: 'Last night', ready: 'Last night, {at}: {n} codes are ready for you to look at.', readyOne: 'Last night, {at}: one code is ready for you to look at.', still: 'No match and no price was changed.', see: 'Look at them', took: '{n} proven matches were taken by themselves.', undo: 'Undo',
  later: 'Later', back: 'Take up again', laterN: 'Later ({n})', backN: 'Take up again ({n})', saidLater: '{n} put aside', saidBack: '{n} are back in the queue', asideN: 'Put aside ({n})', none: 'Nothing waits from last night', noneWhy: 'When a supplier’s list is read by itself, what is new in it waits here in the morning.',
  rule: 'Take proven matches at night', ruleWhy: 'After a list was read by itself: only the same barcode or maker’s code, with nothing else that differs. Undo stays for seven days. A price never changes by itself.',
}, {
  tab: 'Đêm qua', ready: 'Đêm qua, {at}: có {n} mã chờ bạn xem.', readyOne: 'Đêm qua, {at}: có một mã chờ bạn xem.', still: 'Chưa khớp mã hay đổi giá nào.', see: 'Xem', took: 'Đã tự khớp {n} mã chắc chắn.', undo: 'Hoàn tác',
  later: 'Để sau', back: 'Đưa lại', laterN: 'Để sau ({n})', backN: 'Đưa lại ({n})', saidLater: 'Đã để sau {n} mã', saidBack: 'Đã đưa lại {n} mã', asideN: 'Đã để sau ({n})', none: 'Đêm qua không để lại việc gì', noneWhy: 'Khi danh sách của nhà cung cấp tự về, phần mới sẽ chờ ở đây vào buổi sáng.',
  rule: 'Tự khớp mã chắc chắn vào ban đêm', ruleWhy: 'Sau khi danh sách tự về: chỉ khi trùng mã vạch hoặc mã hãng và không có gì khác nhau. Hoàn tác được trong bảy ngày. Giá không bao giờ tự đổi.',
})
export interface NightView { t: ReturnType<typeof useNightT>; at: number; open: Their[]; put: Their[]; /** Those put aside are looked at. */ later: boolean; setLater: (to: boolean) => void; shown: Their[]; took: { batch: string; n: number }[]; move: (all: readonly Their[]) => void; aside: (one: Their) => { label: string; does: () => void } }
export function useNight(work: Work & { now?: number }): NightView {
  const box = useBox(), t = useNightT(), nights = useAll('night'), pairs = useAll('pair'), { toast } = useToast(), [asked, setLater] = useState(false)
  const open = useMemo(() => nightCodes(nights, work), [nights, work]), put = useMemo(() => nightCodes(nights, work, true), [nights, work]), took = useMemo(() => tookStill(box, nights, Date.now()), [box, nights, pairs])
  const later = asked && put.length > 0
  const move = (all: readonly Their[]) => {
    const aside = !later, n = putAside(box, all, aside), says = aside ? t.saidLater : t.saidBack; if (!n) return
    toast({ type: 'success', title: fill(says, { n }), action: { label: t.undo, onClick: () => { putAside(box, all, !aside) } } })
  }
  return { t, at: Math.max(0, ...nights.map((one) => one.at)), open, put, later, setLater, shown: later ? put : open, took, move, aside: (one) => ({ label: later ? t.back : t.later, does: () => move([one]) }) }
}
