// origin: siso build. The next step of somebody new, as the one press it takes: make the link, choose the paper, plan the shift, or say that it is done.
// The same press stands on their own page, in the row of the list, and beside every other step that is open.
import { useState, type ReactElement } from 'react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { CalendarClock, Check, ClipboardCopy, Coins, FilePenLine, GraduationCap, Link2, SquarePen } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import type { Person, Stay, StayStep } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { live } from '../docs/pages.ts'
import { addressFor, useCopied } from '../doors/use-window.ts'
import { pays } from '../pay/run.ts'
import { fill } from '../profit/say.ts'
import { InviteLink } from './invite.tsx'
import { useJoins } from './joins.ts'
import { isOwner } from '../base/line.ts'
import { deedNow, type Stood } from './stay.ts'
import { wrongTick } from './stay-may.ts'

type Given = { stay: Stay; person: Person; at: Stood; /** The one filled button of the page. */ big?: boolean }
/** Nothing where it is somebody else's move and there is nothing to press. */
export function NextPress({ stay, person, at: { step }, big }: Given): ReactElement | null {
  const box = useBox(), t = useJoins(), me = box.me, mine = me === person.id, may = !wrongTick(box, stay, deedNow(step.id, 'done', me), me), press = (icon: ReactElement, label: string, run: () => void) => <Does big={big} icon={icon} label={label} onClick={run} />
  if (step.sees === 'link' && box.source.invite && isOwner(box.one('person', me))) return <InviteLink person={person} trigger={<Does big={big} icon={<Link2 aria-hidden="true" />} label={step.words} />} />
  if (step.sees === 'course' && step.course && mine) return press(<GraduationCap aria-hidden="true" />, t.learn, () => go('ways', 'course', step.course!))
  if (step.sees === 'course' && !mine) return null
  if (step.sees === 'form' && mine) return press(<SquarePen aria-hidden="true" />, t.fillIn, () => { const own = document.querySelector<HTMLInputElement>('.jn-form input'); if (own) { own.scrollIntoView({ block: 'center' }); own.focus() } else go('people', person.id, 'start') })
  if (step.sees === 'signed' && !step.paper && !mine && may) return <PickPaper stay={stay} person={person} step={step} big={big} />
  if (step.paper) return mine ? <a className="ws-do" {...(big ? {} : { 'data-quiet': '' })} href={addressFor(box, step.paper.key)} target="_blank" rel="noreferrer"><FilePenLine aria-hidden="true" /><span>{t.read}</span></a> : may ? <CopyPaper of={step.paper.key} /> : null
  if (step.sees === 'paid' && pays(box, me) && !mine) return press(<Coins aria-hidden="true" />, big ? step.words : t.pay, () => go('pay', 'people', person.id))
  if (step.sees === 'shift' && !mine && may) return press(<CalendarClock aria-hidden="true" />, t.shift, () => go('rota'))
  // What the system will see by itself is not offered as a press: whoever has to say it all the same does so at its circle.
  if (step.sees && box.source.invite) return null
  return may ? press(<Check aria-hidden="true" />, big ? step.words : t.tick, () => tickStep(box, stay.id, step.id)) : null
}
function Does({ big, icon, label, ...rest }: { big?: boolean | undefined; icon: ReactElement; label: string } & Omit<Parameters<typeof Do>[0], 'icon' | 'label'>) { return <Do icon={icon} label={label} {...(big ? {} : { 'data-quiet': '' })} {...rest} /> }
export function tickStep(box: ReturnType<typeof useBox>, id: string, step: string) { const now = box.one('stay', id); if (now) box.patch('stay', id, { trail: [...now.trail, deedNow(step, 'done', box.me)], at: Date.now() }) }

function PickPaper({ stay, person, step, big }: { stay: Stay; person: Person; step: StayStep; big?: boolean | undefined }) {
  const box = useBox(), t = useJoins(), { toast } = useToast(), docs = live(useAll('doc')).sort((a, z) => z.at - a.at)
  const send = async (id: string) => {
    const doc = box.one('doc', id); if (!doc) return
    const [{ settled }, { send }, { pageAs }] = await Promise.all([import('../print/here.ts'), import('../print/letters.ts'), import('../print/papers.ts')]), ready = await settled(box, pageAs(box, doc.title, doc.body))
    box.together(() => {
      const made = send(box, { of: 'doc', id, who: person.name, ...(person.email ? { email: person.email } : {}), sign: true }, Date.now(), ready)
      if (typeof made === 'string') { toast({ type: 'error', title: made === 'heavy' ? t.heavy : t.empty }); return }
      box.patch('stay', stay.id, { steps: box.one('stay', stay.id)!.steps.map((one) => (one.id === step.id ? { ...one, paper: { letter: made.id, key: made.key, title: doc.title, at: made.at } } : one)), at: made.at })
    })
  }
  return <Pop label={t.papers} align="end" trigger={<Does big={big} icon={<FilePenLine aria-hidden="true" />} label={big ? step.words : t.paper} />}>{(close) => <PickList label={t.papers} placeholder={t.papers} onPick={(id) => { close(); void send(id) }} items={docs.map((one) => ({ id: one.id, label: one.title || '…' }))} />}</Pop>
}
function CopyPaper({ of }: { of: string }) { const box = useBox(), t = useJoins(), [copied, copy] = useCopied(addressFor(box, of)); return <Does icon={copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />} label={copied ? t.copied : t.copy} onClick={copy} /> }

/** Opens a step again; it asks why, for whoever did it will want to know. */
export function Reopen({ stay, step, children }: { stay: Stay; step: StayStep; children: ReactElement }) {
  const box = useBox(), t = useJoins(), [why, setWhy] = useState('')
  return <Pop label={t.again} trigger={children}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); const now = box.one('stay', stay.id); if (!why.trim() || !now) return; box.patch('stay', stay.id, { trail: [...now.trail, deedNow(step.id, 'again', box.me, why)], at: Date.now() }); setWhy(''); close() }}><b>{step.words}</b><input autoFocus className="ws-box" value={why} placeholder={t.why} aria-label={t.why} onChange={(event) => setWhy(event.target.value)} /><footer><Button size="sm" type="submit" disabled={!why.trim()}>{t.again}</Button></footer></form>}</Pop>
}
export const nextSays = (t: ReturnType<typeof useJoins>, me: string, who: string[], name: (id: string) => string) => (who.includes(me) ? t.mine : fill(t.whose, { who: who.slice(0, 2).map(name).join(', ') }))
/** Once it was sent, the step is theirs, and it is called by what they do. */
export const stepSays = (t: ReturnType<typeof useJoins>, step: StayStep) => (step.paper ? fill(t.signs, { paper: step.paper.title }) : step.words)
export const toStart = (id: string) => to('people', id, 'start')
