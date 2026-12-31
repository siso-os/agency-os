import { dayKey, dayWords } from '../fields/values.ts'
import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { daysLeft, defaults, financial, mark, parent, recoverable, titleOf, type BinCommand, type BinRow, type BinView } from './bin.ts'
import { Select } from '@siso-blocks/bos/ui'

const useT = words(
  { bin:'Recycle bin', restore:'Restore', ask:'Ask an owner', approve:'Approve', reject:'Decline', waiting:'In bin', asked:'Awaiting approval', restored:'Restored', purged:'Purged', all:'All', left:'days left', days:'Days to keep', team:'Let teammates request a restore', auto:'Purge expired entries nightly', save:'Save', purge:'Purge expired entries', sure:'Remove expired restore points? This cannot be undone. The audit log stays.', none:'Nothing here.', soon:'Expiring soon', busy:'Loading…', with:'items together', expired:'Expired' },
  { bin:'Thùng rác', restore:'Khôi phục', ask:'Nhờ chủ duyệt', approve:'Duyệt', reject:'Từ chối', waiting:'Trong thùng', asked:'Chờ duyệt', restored:'Đã khôi phục', purged:'Đã dọn', all:'Tất cả', left:'ngày còn lại', days:'Số ngày giữ', team:'Cho đồng đội yêu cầu khôi phục', auto:'Dọn mục hết hạn mỗi đêm', save:'Lưu', purge:'Dọn mục hết hạn', sure:'Xoá điểm khôi phục đã hết hạn? Không thể hoàn tác. Nhật ký vẫn được giữ.', none:'Không có mục nào.', soon:'Sắp hết hạn', busy:'Đang tải…', with:'mục cùng nhau', expired:'Hết hạn' },
)

// A standalone browser already owns its soft-deleted items. It has no shared approval queue.
function local(box: Box, command?: BinCommand): BinView {
  const rows: BinRow[] = []
  for (const of of recoverable) for (const one of box.all(of)) {
    const at = mark(one), id = of + '/' + one.id
    if (!at || financial(of,one)) continue
    const p = parent(of,one)
    if (p && mark(box.one(...p)) === at) continue
    const by = 'by' in one && one.by || '', direct = by === box.me || isOwner(box.one('person',box.me))
    if (!direct) continue
    const left = daysLeft(at, defaults.days, Date.now())
    if (left && command?.action === 'restore' && command.id === id) {
      const group = new Set([id])
      if (of === 'doc') for (let size = 0; size !== group.size;) {
        size = group.size
        for (const doc of box.all('doc')) if (doc.bin === at && group.has('doc/' + doc.parent)) group.add('doc/' + doc.id)
      }
      box.together(() => { for (const key of group) box.patch(of,key.slice(of.length + 1),{ bin:undefined }) })
      continue
    }
    rows.push({ id, of, item:one.id, title:titleOf(one), by, at, direct, left, count:1, state:'waiting' })
  }
  return { rows:rows.sort((a,b) => b.at-a.at) }
}

export function Bin({ box }: { box: Box }) {
  const t = useT()
  return <Pop label={t.bin} side="top" align="end" className="ws-recovery" trigger={<button className="ws-era-home" title={t.bin} aria-label={t.bin}><Trash2 aria-hidden="true" /></button>}><Contents box={box} /></Pop>
}
function Contents({ box }: { box: Box }) {
  const t = useT(), [view,set] = useState<BinView>(), [busy,wait] = useState(false), [error,fail] = useState(''), [filter,choose] = useState<BinRow['state']|'all'>('all')
  async function load(command?: BinCommand) {
    wait(true); fail('')
    try { set(box.source.bin ? await box.source.bin(command) : local(box,command)) }
    catch (e) { fail((e as Error).message) }
    finally { wait(false) }
  }
  useEffect(() => { void load() }, [box])
  const rows = view?.rows ?? [], shown = rows.filter(r => filter === 'all' || r.state === filter), p = view?.policy
  const soon = rows.filter(r => (r.state === 'waiting' || r.state === 'asked') && r.left && r.left <= 3).length
  return <section>
    <header><strong>{t.bin}</strong><Select aria-label={t.bin} value={filter} onChange={e => choose(e.target.value as typeof filter)}>{(['all','waiting','asked','restored','purged'] as const).map(k => <option key={k} value={k}>{t[k]} ({rows.filter(r => k === 'all' || r.state === k).length})</option>)}</Select></header>
    {!!soon && <small data-warn="">{t.soon} · {soon}</small>}
    {error && <p role="alert">{error}</p>}
    {busy ? <p role="status">{t.busy}</p> : !shown.length && <p>{t.none}</p>}
    {shown.map(r => <article key={r.id}>
      <strong>{r.title}</strong>
      <small>{r.of} · {box.one('person', r.by)?.name} · {dayWords(dayKey(r.at))} {r.count > 1 && <> · {r.count} {t.with}</>}</small>
      <small>{t[r.state]} {r.asked && box.one('person', r.asked)?.name}</small>
      {(r.state === 'waiting' || r.state === 'asked') && <footer>
        <small data-warn={r.left <= 3 || undefined}>{r.left ? r.left + ' ' + t.left : t.expired}</small>
        {!!r.left && (r.state === 'asked' && p ? <><button className="ws-quiet" disabled={busy} onClick={() => load({action:'reject',id:r.id})}>{t.reject}</button><button className="ws-action" disabled={busy} onClick={() => load({action:'approve',id:r.id})}>{t.approve}</button></> :
          (r.direct || r.state === 'waiting') && <button className="ws-quiet" disabled={busy} onClick={() => load({action:r.direct?'restore':'ask',id:r.id})}>{r.direct?t.restore:t.ask}</button>)}
      </footer>}
    </article>)}
    {p && <form onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); void load({action:'settings',policy:{days:Number(data.get('days')),team:data.has('team'),automatic:data.has('auto')}}) }}>
      <label>{t.days} <input type="number" name="days" min={1} max={365} required defaultValue={p.days} /></label>
      <label><input type="checkbox" name="team" defaultChecked={p.team} /> {t.team}</label>
      <label><input type="checkbox" name="auto" defaultChecked={p.automatic} /> {t.auto}</label>
      <footer><button type="button" className="ws-quiet" disabled={busy} onClick={() => { if (window.confirm(t.sure)) void load({action:'purge'}) }}>{t.purge}</button><button disabled={busy} className="ws-action">{t.save}</button></footer>
    </form>}
  </section>
}
