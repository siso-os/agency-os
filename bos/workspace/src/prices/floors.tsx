import { useState } from 'react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { readNumber } from '../base/number.ts'
import { words } from '../base/words.ts'
import type { Thing } from '../goods/door.ts'
import { minor } from '../money/sums.ts'
import { generatedFloor, latestLot, valid } from './guard.ts'
import './prices.css'

const useWords = words({
  title: 'Set price floors', factor: 'Multiply the latest lot cost by (over 1, up to 10)', step: 'Round to this many minor units',
  replace: 'Replace existing floors', skipped: 'Skipped', save: 'Set floors', done: 'Floors saved', undo: 'Undo',
}, {
  title: 'Đặt giá sàn', factor: 'Nhân giá vốn lô gần nhất với (trên 1, tối đa 10)', step: 'Làm tròn theo đơn vị tiền nhỏ nhất',
  replace: 'Thay thế giá sàn hiện có', skipped: 'Bỏ qua', save: 'Đặt giá sàn', done: 'Đã lưu giá sàn', undo: 'Hoàn tác',
})

export function SetFloors({ some }: { some: Thing[] }) {
  const box = useBox(), house = useHouse(), me = useMe(), t = useWords(), { toast } = useToast()
  const [open, show] = useState(false), [factor, set] = useState('1.15'), [step, round] = useState('1'), [replace, overwrite] = useState(false)
  if (!isOwner(me) || !some.some(one => one.row.lots && one.currency === house.currency)) return null
  const lines = open && valid(+step) && +step > 0 ? some.flatMap(one => {
    if (!one.row.lots || one.currency !== house.currency) return []
    const priceRule = generatedFloor(latestLot(box, one.table, one.row), one.row.priceRule, readNumber(factor), +step, replace)
    return priceRule ? [{ one, priceRule }] : []
  }) : []
  const save = () => {
    box.together(() => { for (const { one, priceRule } of lines) box.patch('row', one.id, { priceRule, by: me.id, at: Date.now() }) })
    show(false)
    toast({ type: 'success', title: t.done, action: { label: t.undo, onClick: () => { box.undo() } } })
  }
  return <>
    <Button size="sm" variant="outline" onClick={() => { overwrite(false); show(true) }}>{t.title}</Button>
    <Sheet open={open} onClose={() => show(false)} title={t.title} size="narrow" footer={<Button disabled={!lines.length} onClick={save}>{t.save} ({lines.length})</Button>}>
      <div className="pr-edit">
        <label>{t.factor}<Input inputMode="decimal" value={factor} onChange={e => set(e.target.value)} /></label>
        <label>{t.step}<Input inputMode="numeric" value={step} onChange={e => round(e.target.value)} /></label>
        <label><input type="checkbox" checked={replace} onChange={e => overwrite(e.target.checked)} /> {t.replace}</label>
        {some.length !== lines.length ? <small>{t.skipped} · {some.length - lines.length}</small> : null}
        {lines.map(({ one, priceRule }) => <span key={one.id}>{one.name} · {one.row.priceRule ? minor(one.row.priceRule.floor, one.currency) : '—'} → <b>{minor(priceRule.floor, one.currency)}</b></span>)}
      </div>
    </Sheet>
  </>
}
