// uihub: siso:bos-desk-undo
import { useState } from 'react'
import { ChevronRight, ArrowRight } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { Bar } from '../base/page-bar.tsx'
import { count, go, words } from '../base/words.ts'
import { catalogue, displayValue, selection, takeBack } from './runs.ts'
import { week } from './receipt.ts'
import { useT } from './words.ts'
import './runs.css'

const useLabels = words({
  hint:'Last 7 days. Open a change to compare products or undo it.', empty:'No bulk changes in the last 7 days',
  ungroup:'Removed from group', split:'Split product', used:'Already used · cannot undo this split', blocked:'A new variant is in use',
  file:'Imported products', fill:'Filled in products', prices:'Changed prices', kinds:'Created variants', group:'Grouped products',
  batch:'Price batch', facts:'Accepted suggestions', night:'Filled in at night', machine:'By itself', store:'Web shop', supplier:'Supplier', matches:'Supplier matches',
  all:'Undo all', some:'Undo selected', until:'Undo until', blank:'Empty', changed:'Changed later · kept',
  undone:'Undone', locked:'View only', kept:'Nothing undone. Check current values and permissions.',
  done:'Products restored', before:'Before', after:'After', refused:'Refused', off:'Unmatched', keptMatch:'Confirmed',
}, {
  hint:'7 ngày qua. Mở một lần sửa để so sánh sản phẩm hoặc hoàn tác.', empty:'Không có thay đổi hàng loạt trong 7 ngày qua',
  ungroup:'Đã tách khỏi nhóm', split:'Tách sản phẩm', used:'Đã sử dụng · không thể hoàn tác lần tách này', blocked:'Một biến thể mới đã được sử dụng',
  file:'Nhập sản phẩm', fill:'Điền thông tin sản phẩm', prices:'Đổi giá', kinds:'Tạo biến thể', group:'Gom nhóm sản phẩm',
  batch:'Đợt đổi giá', facts:'Nhận đề xuất', night:'Máy điền trong đêm', machine:'Tự động', store:'Cửa hàng web', supplier:'Nhà cung cấp', matches:'Khớp mã nhà cung cấp',
  all:'Hoàn tác tất cả', some:'Hoàn tác mục đã chọn', until:'Hoàn tác đến', blank:'Trống', changed:'Đã sửa sau đó · giữ nguyên',
  undone:'Đã hoàn tác', locked:'Chỉ xem', kept:'Chưa hoàn tác. Kiểm tra giá trị hiện tại và quyền sửa.',
  done:'Số sản phẩm đã khôi phục', before:'Trước', after:'Sau', refused:'Từ chối', off:'Đã gỡ khớp', keptMatch:'Đã xác nhận',
})
type Run = ReturnType<typeof catalogue>[number]
export default function Runs() {
  const box = useBox(), t = useT(), w = useLabels(), at = useNow(60000)
  useAll('haul'); useAll('row'); useAll('productRun'); useAll('priceRun'); useAll('pair'); useAll('factOffer'); useAll('factNight'); useAll('role')
  const runs = catalogue(box,at)
  return <div className="ws-sheet gd-page">
    <Bar title={t.runs} say={t.more} back={{at:['goods'],label:t.title}}>
      <Button variant="outline" onClick={()=>go('goods','many')}>{t.many}</Button>
    </Bar>
    <div className="gd-runs">
      <p className="gd-quiet">{w.hint}</p>
      {runs.length ? runs.map(run=><Entry key={run.id} run={run}/>) : <StateNotice kind="empty" title={w.empty}/>}
    </div>
  </div>
}
function Entry({run}:{run:Run}) {
  const box = useBox(), house = useHouse(), t = useT(), w = useLabels(), {toast} = useToast()
  const [selected,pick] = useState<string[]>([]), [open,expand] = useState(false)
  const {ready,chosen,allBack} = selection(run,selected)
  const date = (at:number)=>new Date(at).toLocaleString(house.lang,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:house.zone})
  const undo = async (rows:string[])=>{
    const n = takeBack(box,run.id,rows)
    pick([])
    const saved = await box.settled()
    if (saved.state!=='saved') return
    toast(n ? {type:'success',title:w.done+' · '+n} : {type:'error',title:w.kept})
  }
  return <details className="gd-run" onToggle={event=>expand(event.currentTarget.open)}>
    <summary>
      <ChevronRight aria-hidden="true" size={16}/>
      <span><strong>{w[run.kind]}</strong><small>{run.kind==='night' ? w.machine : box.one('person',run.by)?.name} · {date(run.at)}</small></span>
      <span>{count(run.lines.length,t.products)}{allBack && <small>{w.undone}</small>}</span>
    </summary>
    {open && <>
      <div className="gd-undo">
        <small>{w.until} {date(run.at+week)}</small>
        {ready.length>0 && <Button variant="outline" onClick={()=>undo((chosen.length?chosen:ready).map(l=>l.row))}>
          {chosen.length ? w.some : w.all} ({chosen.length || ready.length})
        </Button>}
      </div>
      {run.lines.map(line=>{
        const row = box.one('row',line.row)!, table = box.one('table',row.table)!
        return <label className="gd-run-line" key={line.row}>
          <input type="checkbox" checked={line.state==='ready' && selected.includes(line.row)} disabled={line.state!=='ready'}
            aria-label={line.name} onChange={e=>pick(e.target.checked?[...selected,line.row]:selected.filter(id=>id!==line.row))}/>
          <span><strong>{line.name}</strong>{line.state!=='ready' && <small>{w[line.state]}</small>}</span>
          <span>{line.cells.map((cell,i)=>{
            const field = table.fields.find(f=>f.id===cell.field), match = line.matches[i]
            const value = (v:unknown)=>displayValue(box,line.row,cell.field,!!match,v,w.blank)
            const to = match?.step.to
            return <span className="gd-diff" key={i}>
              <small>{match ? cell.field : field?.name ?? cell.field}</small>
              <span title={w.before}>{value(cell.was)}</span><ArrowRight size={14} aria-hidden="true"/>
              <span title={w.after}>{to==='refused'?w.refused:to==='off'?w.off:to==='kept'?w.keptMatch:value(cell.now)}</span>
              {cell.from && <small className="gd-from">{w[cell.from.from]}{cell.from.from==='supplier' ? ' · '+rowName(box,cell.from.ref) : cell.from.ref && ' · '+cell.from.ref}</small>}
            </span>
          })}</span>
        </label>
      })}
    </>}
  </details>
}
