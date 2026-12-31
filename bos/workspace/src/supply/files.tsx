import { useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Fold } from '@siso-blocks/bos/desk'
import { Button, formatNumber, SearchSelect, Select } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import type { Supply, SupplyPart } from './kinds.ts'
import type { Column, Original, Reading, differences } from './archive.ts'
import { partWords } from './bring.tsx'
import { useReadWords } from './preview.tsx'
import { PARTS } from './read.ts'
import { dayOf, useT } from './say.ts'
import type { Scale } from './units.ts'

const useText = words({
  files:'Original files', rows:'rows', download:'Download', columns:'Columns', compare:'Compare files', save:'Save columns', read:'Re-read file', generated:'Make codes from the model or name', failed:'Check the column choices and reload the latest list.', saved:'Saved. Live prices have not changed.', skipped:'Already read with these columns.', done:'List updated.', added:'Added', removed:'Removed', priceUp:'Price up', priceDown:'Price down', from:'Earlier file', to:'Later file',
},{
  files:'File gốc', rows:'dòng', download:'Tải xuống', columns:'Các cột', compare:'So sánh file', save:'Lưu cột', read:'Đọc lại file', generated:'Tạo mã từ mẫu hoặc tên', failed:'Kiểm tra các cột và tải lại danh sách mới nhất.', saved:'Đã lưu. Giá đang dùng chưa đổi.', skipped:'Đã đọc với các cột này.', done:'Đã cập nhật danh sách.', added:'Thêm', removed:'Bỏ', priceUp:'Tăng giá', priceDown:'Giảm giá', from:'File trước', to:'File sau',
})

type Inspection = { file: Original; version: string; previous?: string; columns: Column[]; reading: Reading }
type Diff = ReturnType<typeof differences>
export function Originals({ one, write }: { one: Supply; write: boolean }) {
  const box = useBox(), send = box.source.supplierFiles, t = useText(), s = useT(), more = useReadWords(), labels = partWords(s,more)
  const [view, inspect] = useState<Inspection>(), [generate, setGenerate] = useState(false), [dirty, mark] = useState(false)
  const [busy, wait] = useState(false), [message, say] = useState(''), [diff, compared] = useState<Diff>()
  const [from, setFrom] = useState(''), [to, setTo] = useState('')
  const files = one.originals ?? [], bytes = files.reduce((n,f)=>n+f.bytes,0)
  if (!send || !files.length) return null
  const first = from || files[0]!.id, last = to || files.at(-1)!.id
  async function run(action: string, file: Original, extra: object = {}) {
    if (busy || !send) return
    wait(true); say('')
    try {
      const response = await send({source:one.id,action,file:file.id,previous:view?.previous,version:view?.version,...extra})
      if (!response.ok) throw Error('file')
      if (action === 'download') {
        const link = document.createElement('a')
        link.download = file.name; link.href = URL.createObjectURL(await response.blob()); link.click()
        setTimeout(() => URL.revokeObjectURL(link.href),30000)
      } else if (action === 'columns') {
        inspect({file,previous:one.reads.at(-1)?.id,...await response.json()}); mark(false); setGenerate(false)
      } else if (action === 'diff') compared(await response.json())
      else if (action === 'map' && view) {
        const {version} = await response.json()
        inspect({...view,version}); mark(false); say(t.saved)
      } else {
        const {skipped} = await response.json()
        if (!skipped) inspect(undefined)
        say(skipped ? t.skipped : t.done)
      }
    } catch { say(t.failed) } finally { wait(false) }
  }
  function pick(header: string, part: SupplyPart | null) {
    if (!view || busy) return
    const map = {...view.reading.map}, scales = {...view.reading.scales}
    for (const key of PARTS) if (map[key] === header) delete map[key]
    if (part) map[part] = header
    for (const price of ['price','sell'] as const) if (view.reading.map[price] !== map[price]) delete scales[price]
    inspect({...view,reading:{...view.reading,map,scales}}); mark(true); say('')
  }
  const choices = PARTS.map(p => ({value:p,label:labels[p]}))
  return <Fold title={t.files} says={files.length + ' · ' + formatNumber(bytes) + ' B'}>
    <div className="grid min-w-0 gap-3 text-sm">
      {[...files].reverse().map(file => <div key={file.id} className="grid min-w-0 gap-1">
        <b className="break-all">{file.name}</b>
        <small>{dayOf(file.at)} · {formatNumber(file.bytes)} B · {file.rows} {t.rows} · {box.one('person',file.by)?.name ?? file.by}</small>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={()=>run('columns',file)}>{t.columns}</Button>
          <Button variant="ghost" disabled={busy} onClick={()=>run('download',file)}>{t.download}</Button>
        </div>
      </div>)}
      {view && <>
        <b className="break-all">{view.file.name}</b>
        {view.columns.map(({index,header,samples}) => {
          const selected = PARTS.filter(k => view.reading.map[k] === header)
          return <div key={index} className="grid min-w-0 gap-1">
            <b className="break-all">{index+1} · {header}</b>
            <small className="break-all text-muted-foreground">{samples.join(' · ')}</small>
            {write ? <SearchSelect label={header} hideLabel placeholder={s.notThere} value={selected[0] ?? null} onValueChange={value=>pick(header,value as SupplyPart | null)} options={choices} /> : <span>{selected.map(k=>labels[k]).join(' · ') || s.notThere}</span>}
          </div>
        })}
        {write && <>
          {!minorDigits(one.currency) && (['price','sell'] as const).map(part => view.reading.map[part] && <label key={part} className="grid gap-1">{labels[part]} · {more.unit}
            <Select className="ws-box" disabled={busy} value={view.reading.scales[part] ?? ''} onChange={e=>{ inspect({...view,reading:{...view.reading,scales:{...view.reading.scales,[part]:Number(e.target.value) as Scale}}}); mark(true) }}>
              <option disabled value="">{more.choose}</option>{[1,1000,1000000].map(n=><option key={n} value={n}>×{formatNumber(n)}</option>)}
            </Select>
          </label>)}
          {!view.reading.map.code && !view.reading.map.bars && <label><input type="checkbox" checked={generate} onChange={e=>setGenerate(e.target.checked)} /> {t.generated}</label>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy || !dirty} onClick={()=>run('map',view.file,{ ...view.reading, generate })}>{t.save}</Button>
            <Button disabled={busy || dirty} onClick={()=>run('reread',view.file)}>{t.read}</Button>
          </div>
        </>}
      </>}
      {message && <span role="status">{message}</span>}
      {files.length > 1 && <Fold title={t.compare}>
        {[first,last].map((value,i)=><label key={i} className="grid gap-1 py-1">{i ? t.to : t.from}
          <Select className="ws-box min-w-0" value={value} onChange={e=>{(i ? setTo : setFrom)(e.target.value); compared(undefined)}}>{files.map(f=><option key={f.id} value={f.id}>{dayOf(f.at)} · {f.name} · {f.id.slice(0,6)}</option>)}</Select>
        </label>)}
        <Button disabled={busy || first === last} onClick={()=>run('diff',files.find(f=>f.id===first)!,{other:last})}>{t.compare}</Button>
        {diff && (['added','removed','priceUp','priceDown'] as const).map(key=><Fold key={key} title={t[key]} says={String(diff.counts[key])}><p className="break-all">{diff[key].join(' · ')}</p></Fold>)}
      </Fold>}
    </div>
  </Fold>
}
