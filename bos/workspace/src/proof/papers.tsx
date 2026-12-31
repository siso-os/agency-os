// origin: siso build. The receipt, where the money is: what is there opens with one tap, and what is missing is one tap on the phone, a photo and done.
// Put <Papers on={{ of: 'buy', id }} /> on any page that shows a bill, a payment or a purchase.
import { useRef, useState } from 'react'
import { Camera, FileText, Mail, Paperclip, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useOne, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { PaperAt } from '../base/model.ts'
import { usePhone } from '../base/turn.ts'
import { when } from '../base/words.ts'
import { useKept } from '../files/use-kept.ts'
import { minor } from '../money/sums.ts'
import { MOST, OOPS, dropPaper, keepPaper, papersOf, type On } from './papers.ts'
import { readPaper, type Read } from './read.ts'
import { put, useT } from './say.ts'
import './proof.css'

const TAKES = 'image/*,application/pdf,message/rfc822,.eml,.msg,.txt,.html,.csv'
/** One press: the camera on a phone, a file at a desk. */
export function Pick({ onFile, busy, quiet }: { onFile: (file: File, photo: boolean) => void; busy?: boolean; /** There is one already. */ quiet?: boolean }) {
  const t = useT(), phone = usePhone(), photo = useRef<HTMLInputElement>(null), file = useRef<HTMLInputElement>(null)
  const took = (shot: boolean) => (event: { target: HTMLInputElement }) => { const one = event.target.files?.[0]; event.target.value = ''; if (one) onFile(one, shot) }
  return (
    <span className="ws-proof-pick" data-quiet={quiet || undefined}>
      <input ref={photo} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-label={t.photo} onChange={took(true)} /><input ref={file} type="file" accept={TAKES} hidden tabIndex={-1} aria-label={t.file} onChange={took(false)} />
      {phone ? <button type="button" className="ws-proof-photo" disabled={busy} onClick={() => photo.current?.click()}><Camera aria-hidden="true" />{t.photo}</button> : null}
      <button type="button" className="ws-quiet" disabled={busy} onClick={() => file.current?.click()}><Paperclip aria-hidden="true" />{phone ? t.file : t.add}</button>
    </span>
  )
}
export function Papers({ on, sum, currency, onRead, missing }: { on: On; /** It was paid: no receipt is something to say. */ missing?: boolean; /** What it comes to here: a receipt that says something else is pointed at. */ sum?: number; currency?: string; onRead?: (read: Read) => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [busy, setBusy] = useState(false), [other, setOther] = useState<number>(); useOne(on.of, on.id)
  const all = papersOf(box, on), house = box.one('house', 'house')!, money = currency ?? house.currency
  const add = async (file: File, photo: boolean) => {
    if (file.size > MOST) { toast({ type: 'error', title: t.big }); return }
    setBusy(true)
    try { if (!await keepPaper(box, on, file, photo)) throw new Error(t.off); const read = await readPaper(file, money); if (read.cents && sum && read.cents !== sum && (read.currency ?? money) === money) setOther(read.cents); if (Object.keys(read).length) onRead?.(read) }
    catch (error) { toast({ type: 'error', title: t.off, description: error instanceof Error && error.message !== t.off ? error.message : undefined }) }
    setBusy(false)
  }
  return (
    <section className="ws-proof" aria-label={t.papers}>
      {missing && !all.length ? <p className="ws-proof-missing">{t.missing}</p> : null}
      {all.length ? <ul>{all.map((one) => <Sheet key={one.id} paper={one} onDrop={one.by === box.me && Date.now() - one.at < OOPS ? () => { dropPaper(box, on, one.id); setOther(undefined) } : undefined} />)}</ul> : null}
      {other && sum ? <p role="status" className="ws-proof-other">{put(t.says, { a: minor(other, money), b: minor(sum, money) })}</p> : null}
      {box.source.keepFile ? <Pick onFile={(file, photo) => void add(file, photo)} busy={busy} quiet={!!all.length} /> : null}
    </section>
  )
}
function Sheet({ paper, onDrop }: { paper: PaperAt; onDrop?: () => void }) {
  const t = useT(), file = useOne('file', paper.id), people = usePeople(), image = !!file?.type.startsWith('image/'), url = useKept(file), Mark = paper.how === 'mail' ? Mail : FileText
  return <li><a {...(url ? { href: url, target: '_blank', rel: 'noreferrer', ...(image || file?.type === 'application/pdf' ? {} : { download: file!.name }) } : { 'aria-disabled': true })}>{image && url ? <img src={url} alt="" /> : <span aria-hidden="true"><Mark /></span>}<b>{file?.name ?? t.gone}</b><small>{called(people.get(paper.by))} · {when(paper.at)}</small></a>{onDrop ? <button type="button" aria-label={t.drop} title={t.drop} onClick={onDrop}><X aria-hidden="true" /></button> : null}</li>
}
