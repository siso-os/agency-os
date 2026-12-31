// origin: siso build. The bar under a template somebody is walking around in: take it, with or without its example rows.
import { useState } from 'react'
import { ArrowLeft, Image as Picture } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { Ground, PickGround } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { count, go, to, words } from '../base/words.ts'
import { lay, type KeptSet } from './make.ts'

const useT = words(
  { all: 'All templates', tables: 'table|tables', rows: 'With the example rows', use: 'Use these tables', one: 'Use this table', in: 'It is yours now', cover: 'Cover' },
  { all: 'Tất cả mẫu', tables: 'bảng', rows: 'Kèm dòng ví dụ', use: 'Dùng các bảng này', one: 'Dùng bảng này', in: 'Đã thêm vào', cover: 'Ảnh bìa' },
)
export const saidIn = (one: { name: string; vi: [string, string] }, lang: string) => (lang === 'vi' ? one.vi[0] : one.name)
export function TrialBar({ kept }: { kept: KeptSet }) {
  const box = useBox(), { lang } = useHouse(), t = useT(), { toast } = useToast(), [rows, setRows] = useState(true), [cover, setCover] = useState<string>(), name = saidIn(kept, lang)
  const take = () => {
    const had = new Set(box.all('table').map((one) => one.set)), own = had.has(name) ? `${name} ${[2, 3, 4, 5, 6, 7, 8, 9].find((n) => !had.has(`${name} ${n}`)) ?? 10}` : name, [first] = lay(box, kept, { rows, name: own, cover })
    go('tables', first!.id); toast({ type: 'success', title: `${own}: ${t.in}` })
  }
  return (
    <div className="ws-trial">
      <a data-up="" href={to('tables', 'new')} aria-label={t.all} title={t.all}><ArrowLeft aria-hidden="true" /></a>
      <Glyph icon={kept.icon} size={18} tile /><p><b>{name}</b><small>{count(kept.tables.length, t.tables)}</small></p>
      <Switch label={t.rows} checked={rows} onCheckedChange={setRows} />
      <Pop label={t.cover} side="top" align="end" className="ws-pop-grounds" trigger={<button type="button" className="ws-quiet ws-trial-cover">{cover ? <Ground cover={cover} /> : <Picture aria-hidden="true" />}{t.cover}</button>}>{(close) => <PickGround value={cover} onPick={(next) => { setCover(next); close() }} />}</Pop>
      <Button onClick={take}>{kept.tables.length > 1 ? t.use : t.one}</Button>
    </div>
  )
}
