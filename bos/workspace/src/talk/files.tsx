// origin: siso build. Files in a message: pictures as pictures, sound and film to play, the rest by name.
import { Pictures } from "./gallery.tsx"
import { useState } from 'react'
import { PictureCompare } from '@siso-blocks/bos'
import { Download, FileText } from 'lucide-react'
import { useBox, useOne } from '../base/box.ts'
import type { Kept } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { useKept } from '../files/use-kept.ts'

const size = (bytes: number) => (bytes > 999_999 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`)
function One({ id }: { id: string }) {
  const file = useOne('file', id), url = useKept(file)
  return file && !file.bin ? <Attachment file={file} url={url} /> : null
}
function Attachment({ file, url }: { file: Kept; url: string | null }) {
  const id = file.id, kind = file.type.split('/')[0]
  if (url && kind === 'image') return <a href={to('files', id)}><img src={url} alt={file.name} loading="lazy" /></a>
  if (url && kind === 'video') return <video src={url} controls preload="metadata" aria-label={file.name} />
  if (url && kind === 'audio') return <audio src={url} controls preload="metadata" aria-label={file.name} />
  return <a className="ws-said-file" href={to('files', id)}><FileText aria-hidden="true" /><span><b>{file.name}</b><small>{size(file.size)}</small></span><Download aria-hidden="true" /></a>
}
const useT = words({ compare: 'Compare pictures', close: 'Close comparison' }, { compare: 'So sánh ảnh', close: 'Đóng so sánh' })
function Pair({ first, last }: { first: string; last: string }) {
  const t = useT(), [open, setOpen] = useState(false)
  const a = useOne('file', first), b = useOne('file', last)
  const before = useKept(a, !a?.bin), after = useKept(b, !b?.bin)
  const [broken, setBroken] = useState(false)
  if (!a || !b || a.bin || b.bin) return <><One id={first} /><One id={last} /></>
  return <>
    <Pictures ids={[first,last]}/>
    {before && after && <>
      <button type="button" className="ws-quiet" aria-expanded={open} onClick={() => { setBroken(false); setOpen(!open) }}>{open ? t.close : t.compare}</button>
      {open && <PictureCompare beforeLabel={a.name} afterLabel={b.name} status={broken ? 'error' : 'ready'} onRetry={() => setBroken(false)}
        before={<img src={before} alt={a.name} onError={() => setBroken(true)} />} after={<img src={after} alt={b.name} onError={() => setBroken(true)} />} />}
    </>}
  </>
}
export function Files({ ids }: { ids: string[] }) {
  const box = useBox(), pictures = ids.filter(id => { const file = box.one('file', id); return !file?.bin && file?.type.startsWith('image/') })
  return <>
    {pictures.length === 2 ? <Pair key={pictures.join('/')} first={pictures[0]!} last={pictures[1]!} /> : pictures.length ? <Pictures ids={pictures}/> : null}
    {ids.filter(id => !pictures.includes(id)).map(id => <One key={id} id={id} />)}
  </>
}
