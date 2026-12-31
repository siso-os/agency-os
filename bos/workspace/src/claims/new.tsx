// origin: siso build. A claim is written: where, what, how much, and the photos that prove it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { newId } from '../base/model.ts'
import { sendClaim, shotOf, type Shot } from './acts.ts'
import { DEFAULT_CLAIM_POLICY } from './model.ts'
import { useT, wrongSays } from './words.ts'

function Shown({ shot, onDrop, label }: { shot: Shot; onDrop: () => void; label: string }) {
  const url = useMemo(() => URL.createObjectURL(shot.file), [shot]); useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <li><img src={url} alt="" /><button type="button" aria-label={label} title={label} onClick={onDrop}><X aria-hidden="true" /></button></li>
}
export function NewClaim({ onDone }: { onDone: (id: string) => void }) {
  const t = useT(), box = useBox(), { currency, lang } = useHouse(), { toast } = useToast(), [id] = useState(newId), pick = useRef<HTMLInputElement>(null)
  const [said, setSaid] = useState({ channel: '', ref: '', words: '', amount: '' }), [day, setDay] = useState(() => new Date()), [shots, setShots] = useState<Shot[]>([]), [busy, setBusy] = useState(false)
  const amount = typedCents(said.amount, currency) ?? 0, ready = said.channel.trim() && said.ref.trim() && said.words.trim() && amount > 0 && shots.length > 0
  const put = (key: keyof typeof said) => (event: { target: { value: string } }) => setSaid({ ...said, [key]: event.target.value }), stop = (title: string) => toast({ type: 'error', title })
  const take = async (files: FileList | null) => {
    if (!files?.length) return
    const some = [...files].slice(0, DEFAULT_CLAIM_POLICY.maxProofCount - shots.length); setBusy(true)
    try { const made = await Promise.all(some.map(shotOf)); setShots((had) => [...had, ...made]) } catch { stop(t.badPhoto) } finally { setBusy(false) }
  }
  const send = async () => {
    if (!ready || busy) return; setBusy(true)
    try { const wrong = await sendClaim(box, { id, ...said, amount, currency, soldAt: day.getTime(), shots }); if (wrong) stop(wrong === 'off' ? t.off : wrongSays(wrong, lang === 'vi')); else { toast({ type: 'success', title: t.sentToast }); onDone(id) } } catch { stop(t.off) } finally { setBusy(false) }
  }
  return (
    <form className="cl-form" onSubmit={(event) => { event.preventDefault(); void send() }}>
      <Field label={t.words} required>{(part) => <Input {...part} value={said.words} maxLength={500} onChange={put('words')} />}</Field>
      <Field label={t.channel} help={t.channelHelp} required>{(part) => <Input {...part} value={said.channel} maxLength={80} onChange={put('channel')} />}</Field>
      <Field label={t.ref} required>{(part) => <Input {...part} value={said.ref} maxLength={128} onChange={put('ref')} />}</Field>
      <MoneyBox label={t.amount} value={said.amount} onValueChange={(next) => setSaid({ ...said, amount: next })} currency={currency} />
      <DateField label={t.soldOn} value={day} maxDate={new Date()} onChange={(next) => next && setDay(next)} />
      <div className="cl-photos" role="group" aria-label={t.photos}>
        <b>{t.photos}</b><p>{t.photosHelp}</p>
        {shots.length ? <ul>{shots.map((shot) => <Shown key={shot.proof.file} shot={shot} label={t.drop} onDrop={() => setShots(shots.filter((one) => one !== shot))} />)}</ul> : null}
        <input ref={pick} type="file" accept="image/*" multiple hidden aria-label={t.pick} onChange={(event) => { void take(event.target.files); event.target.value = '' }} />
        {shots.length < DEFAULT_CLAIM_POLICY.maxProofCount ? <Button type="button" variant="outline" disabled={busy} onClick={() => pick.current?.click()}><ImagePlus aria-hidden="true" />{t.pick}</Button> : null}
      </div>
      <ActionFoot stick note={ready ? undefined : t.needs}><Button type="submit" disabled={!ready || busy}>{t.send}</Button></ActionFoot>
    </form>
  )
}
