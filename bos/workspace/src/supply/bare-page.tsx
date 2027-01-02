// origin: a partner's screen for the retail seller, taken over as code. The lines nobody has made a product of, as she is allowed to see them: their name when they have one, whether
// they have it, and one press. Nothing of the supplier comes to this page (`bare.ts`): it holds a hashed key and asks with it.
import { useCallback, useEffect, useState } from 'react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { Head } from '../base/parts.tsx'
import { words } from '../base/words.ts'
import type { BareLine } from './bare-types.ts'
import './supply.css'

const useBareT = words({
  title: 'Ask to sell', line: 'Lines we have no product for. Press one and the owner or a deputy says yes or no.', none: 'Nothing to ask for now.', ask: 'Ask to sell', asked: 'Asked to sell', refused: 'Not for sale', unnamed: 'A line with no name', has: 'Available', hasnt: 'Out', done: 'Asked: the owner or a deputy says yes or no.', twice: 'Already asked.', gone: 'The line is gone or already a product: the board is new.', fail: 'Not asked. Try again.', code: 'Request {code}',
}, {
  title: 'Xin bán', line: 'Các dòng mình chưa có sản phẩm. Bấm một dòng, chủ hoặc phó sẽ duyệt.', none: 'Hiện không có dòng nào để xin.', ask: 'Xin bán', asked: 'Đã xin bán', refused: 'Không bán', unnamed: 'Dòng chưa có tên', has: 'Còn hàng', hasnt: 'Hết hàng', done: 'Đã gửi: chủ hoặc phó sẽ duyệt.', twice: 'Đã xin rồi.', gone: 'Dòng này đã biến mất hoặc đã là sản phẩm: bảng đã được làm mới.', fail: 'Chưa gửi được. Thử lại.', code: 'Mã yêu cầu {code}',
})

export default function Bare() {
  const box = useBox(), t = useBareT(), { toast } = useToast(), [lines, setLines] = useState<BareLine[] | undefined>()
  const load = useCallback(() => { box.source.supplierBare?.().then((got: { lines?: BareLine[] }) => setLines(got.lines ?? [])).catch(() => setLines([])) }, [box])
  useEffect(load, [load])
  const press = async (line: BareLine) => {
    const answer = await box.source.supplierBareAsk?.({ key: line.key }).catch(() => undefined)
    if (!answer) return toast({ type: 'error', title: t.fail })
    const said = await answer.json().catch(() => ({})) as { again?: boolean }
    toast(answer.ok ? { type: 'success', title: said.again ? t.twice : t.done } : { type: 'error', title: answer.status === 404 ? t.gone : t.fail })
    load()
  }
  return <div className="ws-sup">
    <Head title={t.title} line={t.line} />
    {lines && !lines.length ? <p className="text-muted-foreground">{t.none}</p> : null}
    <ul className="divide-y">
      {(lines ?? []).map((line) => <li key={line.key} className="flex items-center justify-between gap-3 py-3">
        <div className="min-w-0"><div className="truncate font-medium">{line.name ?? t.unnamed}</div>{line.has === undefined ? null : <div className="text-sm text-muted-foreground">{line.has ? t.has : t.hasnt}</div>}</div>
        {line.asked === 'open' ? <span className="text-muted-foreground" title={line.code ? t.code.replace('{code}', line.code) : undefined}>{t.asked}</span>
          : line.asked === 'refused' ? <span className="text-muted-foreground">{t.refused}</span>
          : <Button size="sm" variant="outline" onClick={() => { void press(line) }}>{t.ask}</Button>}
      </li>)}
    </ul>
  </div>
}
