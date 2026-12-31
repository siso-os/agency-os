// origin: siso build. A picture for the shop, out of Files or from this device. One that is new is kept in Files, so it is found again there.
import { useState } from 'react'
import { ImagePlus, Upload } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { lookAt } from '../goods-pics/shrink-canvas.ts'
import { readPicture } from '../base/parts.tsx'
import { Photo } from './parts.tsx'
import { useSay } from './say.ts'

const MOST = 60, KIND = /^image\/(png|jpeg|webp|avif|gif)$/
export function PickPicture({ label, value, onPick }: { label: string; value?: string; onPick: (picture: string) => void }) {
  const [open, setOpen] = useState(false), t = useSay()
  return <><button type="button" className="ws-quiet" aria-label={`${label}: ${value ? t.other : t.pick}`} onClick={() => setOpen(true)}><ImagePlus aria-hidden="true" />{value ? t.other : t.pick}</button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="ws-shopd-pics"><DialogTitle>{t.pick}</DialogTitle>{open ? <Choose value={value} onPick={(one) => { setOpen(false); onPick(one) }} /> : null}</DialogContent></Dialog></>
}
function Choose({ value, onPick }: { value?: string; onPick: (picture: string) => void }) {
  const box = useBox(), t = useSay(), { toast } = useToast(), files = useAll('file'), all = files.filter((one) => KIND.test(one.type) && !one.bin && !one.of).sort((a, z) => z.at - a.at).slice(0, MOST)
  const bring = async (file: File | undefined) => {
    if (!file) return
    if (!box.source.keepFile) { onPick(await readPicture(file, 1600)); return }
    // As wide as the widest screen asks for, and no camera's own file.
    const small = await (await fetch(await readPicture(file, 2400), { signal: AbortSignal.timeout(20_000) })).blob(), id = newId(), seen = await lookAt(small); await box.source.keepFile(id, small)
    box.put('file', { id, name: file.name.replace(/\.\w+$/, '') + (small.type === 'image/webp' ? '.webp' : small.type === 'image/png' ? '.png' : '.jpg'), folder: null, type: small.type, size: small.size, ...seen, by: box.me, at: Date.now() }); onPick(`kept:${id}`)
  }
  return <><label className="ws-quiet ws-shopd-up"><Upload aria-hidden="true" />{t.upload}<input type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void bring(file).catch((error: unknown) => toast({ type: 'error', title: String(error instanceof Error ? error.message : error) })) }} /></label>
    {all.length ? <ul aria-label={t.files}>{all.map((one) => { const ref = `kept:${one.id}`; return <li key={one.id}><button type="button" aria-pressed={value === ref} title={one.name} aria-label={one.name} onClick={() => onPick(ref)}><Photo of={ref} /></button></li> })}</ul> : <p className="ws-shopd-none">{t.noPictures}</p>}</>
}
