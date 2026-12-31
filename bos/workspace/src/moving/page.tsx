// origin: siso build. Moving a whole business in, in Settings under Data. The file goes up, the server looks and writes nothing, and what it would do stands
// here to be read. Only then can it be done, after a whole copy was made. It can be taken back, and the copy stays as the way home.
import { useState, type ReactNode } from 'react'
import { Download, RotateCcw, Undo2, Upload, X } from 'lucide-react'
import { Button, ProgressBar } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { fill, sum } from '../base/money-say.ts'
import { when } from '../base/words.ts'
import { sizeWords } from '../files/index.ts'
import { NoWord, Prove } from '../logins/index.ts'
import type { MoveDoes } from './names.ts'
import { useT } from './said-words.ts'
import { SeenIn, SeenUndo, Went } from './seen.tsx'
import { useMoving } from './use-moving.ts'
import './moving.css'

export function MovingIn() {
  const t = useT(), house = useHouse(), { now, away, up, wrong, asks, does, send, halt, forget, file } = useMoving(), [asked, setAsked] = useState({ which: '', at: '' })
  const look = now?.look, doing = now?.doing?.what
  // A question stands only for the look it was asked about: another look, or work that began, puts it away.
  const at = `${look?.at ?? ''} ${doing ?? ''}`, sure = asked.at === at ? asked.which : '', setSure = (which: string) => setAsked({ which, at })
  if (!now) return null
  const busy = !!doing || away || !!up, DOING: Record<MoveDoes, string> = { look: t.looking, copy: t.copying, in: t.in, undo: t.undo, back: t.back, changes: t.changes }
  const money = (cents: number) => sum(cents, house.currency, true), pick = (label: string) => <label className="ws-set-btn" data-off={busy ? '' : undefined}><Upload aria-hidden="true" />{label}<input type="file" accept=".jsonl,.ndjson,.json,.txt,application/x-ndjson,application/json" className="sr-only" disabled={busy} onChange={(event) => { const one = event.target.files?.[0]; event.target.value = ''; if (one) void send(one) }} /></label>
  /** Asked once more in the same place. While the second look waits, the question stays. */
  const ask = (which: string, title: string, line: string, yes: string, go: () => void) => sure !== which ? null : <div className="ws-moving-sure" role="group" aria-label={title}><b>{title}</b><p>{line}</p>{asks ? <div className="ws-moving-prove"><b>{t.prove}</b><p>{t.proveLine}</p>{asks.none ? <NoWord /> : <Prove onDone={asks.on} />}</div> : null}<div>{asks ? null : <Button size="sm" onClick={go}>{yes}</Button>}<Button size="sm" variant="outline" onClick={() => { setSure(''); forget() }}>{t.not}</Button></div></div>
  const line = (label: string, small: string, controls: ReactNode) => <div className="ws-setting ws-set-row"><span><span>{label}<small>{small}</small></span></span><div>{controls}</div></div>
  return (
    <div className="ws-moving" data-moving="">
      {line(t.title, now.file && now.file.bytes < now.file.size && !up ? fill(t.half, { name: now.file.name, done: sizeWords(now.file.bytes), size: sizeWords(now.file.size) }) : t.line, look || busy ? null : pick(t.choose))}
      {up ? <div className="ws-moving-run" role="status"><span>{up.name}<small>{fill(t.sending, { done: sizeWords(up.done), size: sizeWords(up.size) })}</small></span><ProgressBar label={up.name} max={up.size} value={up.done} showValue={false} /><Button size="sm" variant="outline" onClick={halt}><X aria-hidden="true" />{t.stop}</Button></div> : null}
      {doing || away ? <div className="ws-moving-run" role="status"><span>{away ? (doing ? DOING[doing === 'copy' ? 'in' : doing] : t.away) : DOING[doing!]}</span><i className="ws-moving-goes" aria-hidden="true" /></div> : null}
      {wrong ? <p className="ws-moving-wrong" role="alert">{wrong}</p> : null}
      {busy || !look ? null : look.what === 'in'
        ? <SeenIn one={look} name={now.file?.name ?? ''} money={money} busy={busy} asked={ask('in', t.goSure, t.goLine, t.goNow, () => void does((desk) => desk.does('in')))} ask={() => setSure('in')} leave={(leave) => void does((desk) => desk.would('in', { leave }))} drop={() => void does((desk) => desk.drop())} other={pick(t.other)} />
        : <SeenUndo one={look} busy={busy} asked={ask('undo', t.undoSure, t.goLine, t.undoYes, () => void does((desk) => desk.does('undo')))} ask={() => setSure('undo')} keep={() => void does((desk) => desk.would('undo', { keep: true }))} />}
      {!busy && !look && now.last ? <Went one={now.last} /> : null}
      {now.came && !busy && look?.what !== 'undo' ? line(fill(t.came, { when: when(now.came.at) }), fill(t.cameLine, { source: now.came.source }), <Button size="sm" variant="outline" onClick={() => void does((desk) => desk.would('undo', {}))}><Undo2 aria-hidden="true" />{t.undoLook}</Button>) : null}
      {now.came && !busy ? <>{line(t.out2, now.changes ? now.changes.words ?? fill(t.outDid, { when: when(now.changes.at), size: sizeWords(now.changes.bytes) }) : t.out2Line, <>{now.changes?.bytes ? <a className="ws-set-btn" href={file} download=""><Download aria-hidden="true" />{t.get}</a> : null}<Button size="sm" variant="outline" onClick={() => { setSure('changes'); void does((desk) => desk.changes(), () => setSure('')) }}>{t.write}</Button></>)}{asks && sure === 'changes' ? ask('changes', t.out2, t.out2Line, t.write, () => {}) : null}</> : null}
      {now.copies.length && !busy ? <>{line(t.copies, t.copiesLine, null)}{now.copies.map((one) => <div key={one.name} className="ws-moving-copy"><span>{fill(t.copy, { when: when(one.at) })}</span>{sure === one.name ? null : <Button size="sm" variant="outline" onClick={() => setSure(one.name)}><RotateCcw aria-hidden="true" />{t.backGo}</Button>}{ask(one.name, fill(t.backSure, { when: when(one.at) }), t.copiesLine, t.backYes, () => void does((desk) => desk.does('back', one.name)))}</div>)}</> : null}
    </div>
  )
}
