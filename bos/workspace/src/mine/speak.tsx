// uihub: siso:bos-speak-tasks
import { useRef, useState, type ComponentType, type ReactNode, type Ref } from 'react'
import { CalendarDays, Clock, Mic, MicOff, Plus, Square, UserRound, X } from 'lucide-react'
import * as Kit from '@siso-blocks/bos/ui'
import { Button, DateBox, Dialog, DialogContent, DialogTitle, Select, TimeBox } from '@siso-blocks/bos/ui'
import { useHearing, useWave } from '../ask/use-hearing.ts'
import { HELD } from '../ask/use-hold-space.ts'
import { promised } from '../base/words.ts'
import { upFirst } from '../calendar/api.ts'
import type { MessageOrigin, SavedTasks } from './add-tasks.ts'
import type { Read } from './read.ts'
import { useReviewTasks, useTaskInput, useTaskWords, useAddedRows, type Review, type Search, type Voice } from './use-task-input.ts'
import './speak.css'

// The phone kit exports the folded note directly. Older kits only have the microphone.
const AskSign = (Kit as { AskSign?: ComponentType }).AskSign ?? Mic

/** A tap in search still dictates the query. A hold opens the same draft as the microphone in My Day. */
export function TaskMic({ ref, line, search, done }: { ref?: Ref<Review>; line: string; search?: Search; done: (saved: SavedTasks) => void }) {
  const { button, label, held, start, timer, voice, ear, into, text, write, close, cancel } = useTaskInput(ref, line, search)
  return <>
    <button ref={button} className={search ? 'ws-find-mic' : 'ws-task-mic'} type="button" aria-label={label} title={label} data-on={search?.on || undefined} aria-pressed={search?.on}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (event.button !== 0 || search?.on) return
        held.current = false
        event.currentTarget.setPointerCapture?.(event.pointerId)
        if (search?.can) timer.start(start, HELD); else start()
      }}
      onPointerUp={() => { timer.stop(); if (held.current) ear.release(!!search) }}
      onPointerCancel={() => { timer.stop(); if (held.current) cancel() }}
      onClick={event => {
        if (held.current && event.detail) { held.current = false; return }
        if (search?.can) search.tap()
        else { write(line); ear.press(into) }
      }}>{search?.on ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}</button>
    <Dialog open={text !== null} onOpenChange={open => { if (!open) close() }}>
      {text !== null ? <ReviewTasks voice={voice} text={text} write={write} close={close} inline={!search} done={saved => { close(); done(saved) }} /> : null}
    </Dialog>
  </>
}
const clock = (at: number) => new Date(at * 60_000).toISOString().slice(11, 16)

interface Source extends MessageOrigin { content: ReactNode }

/** The same review opened from a message. No microphone is started by opening a message. */
export function MessageReview({ text, lang, source, close }: { text: string; lang: 'en' | 'vi'; source: Source; close: () => void }) {
  const [draft, write] = useState(text)
  const voice = useHearing(lang, said => write(before => [before, said].filter(Boolean).join('\n')), false)
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <ReviewTasks voice={voice} text={draft} write={write} close={close} done={close} inline={false} source={source} />
  </Dialog>
}

function ReviewTasks({ voice, text, write, close, done, inline, source }: { voice: Voice; text: string; write: (text: string) => void; close: () => void; done: (saved: SavedTasks) => void; inline: boolean; source?: Source }) {
  const { t, a, me, house, ear, into, switchLang, hearing, transcript, edits, setEdits, saving, error, table, people, tasks, n, more, take, change, needsDay, ready, add, other, asking, editText } = useReviewTasks(voice, text, write, done, inline, source)
  return <DialogContent className="ws-task-sheet" showCloseButton={false} initialFocus={false}>
    <header><DialogTitle><AskSign />{hearing ? t.listen : source && n < 2 ? t.single1 : t.list}</DialogTitle>
      {source ? null : <button type="button" disabled={hearing || saving} onClick={switchLang} aria-label={a.hearIn.replace('{lang}', other === 'vi' ? 'Tiếng Việt' : 'English')}>{into.toUpperCase()}</button>}
      <button type="button" aria-label={t.close} onClick={close}><X /></button>
    </header>
    <section>
      {source ? source.content : <div className="ws-task-words">
        <textarea aria-label={t.line} placeholder={hearing ? a.hearing : t.hint} value={transcript} readOnly={hearing || !!edits || saving} onChange={event => editText(event.target.value)} rows={3} />
        <button type="button" aria-label={hearing ? t.stop : t.hold} disabled={!!edits || saving || asking || ear.state === 'ends'}
          data-hearing={hearing || undefined} onClick={() => { if (ear.on) return ear.stop(); if (ear.why) { write(transcript); ear.hush() } ear.press(into) }}>
          {hearing ? <Square fill="currentColor" /> : <Mic />}</button>
      </div>}
      {ear.measures && hearing ? <VoiceLevel ear={ear} /> : null}
      {edits && !source ? <button type="button" className="ws-task-reset" onClick={() => setEdits(undefined)}>{t.reset}</button> : !source || asking || hearing ? <small>{t.privacy}</small> : null}
      {asking ? <div className="ws-task-allow"><Button size="sm" onClick={() => { ear.answer(true); ear.press(into) }}>{t.allow}</Button><Button variant="ghost" size="sm" onClick={() => ear.answer(false)}>{t.type}</Button></div> : null}
      {ear.why ? <p role="status">{a[`m_${ear.why}`].replace('{business}', house.name)}</p> : null}
      <ol>{tasks.map((task, i) => {
        const update = (patch: Partial<Read>) => change(i, patch)
        const who = task.who[0], title = t.title + ' ' + (i + 1)
        return <li key={i}><fieldset disabled={hearing || saving} aria-label={title}>
          <div>{source && n < 2 ? null : <b aria-hidden="true">{i + 1}</b>}<textarea rows={1} aria-label={title} value={task.title} placeholder={t.title} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} onChange={event => update({ title: event.target.value.replace(/\s*\n\s*/g, ' ') })} />
            <button type="button" aria-label={t.remove + ' ' + title} onClick={() => change(i)}><X /></button>
          </div>
          <div className="ws-task-chips">
            <span data-choose={task.which ? '' : undefined}><label><UserRound />{task.which ? t.choose : who ? task.who.map(id => people.find(one => one.id === id)?.name).join(', ') : t.me}
              <Select className="ws-task-who" aria-label={t.who + ' ' + (i + 1)} value={task.which ? '?' : who ?? ''} onChange={event => update({ which: undefined, who: event.target.value ? [event.target.value] : [] })}>
                {task.which ? <option value="?" disabled>{t.choose}</option> : null}<option value="">{t.me}</option>
                {people.filter(one => one.id !== me && (!task.which || task.which.includes(one.id))).map(one => <option key={one.id} value={one.id}>{one.name}</option>)}
              </Select></label>
              {who || task.which ? <button type="button" aria-label={t.clear + ' ' + t.who} onClick={() => update({ who: [], which: undefined })}><X /></button> : null}</span>
            <span data-choose={!task.day && task.time !== undefined ? '' : undefined}><CalendarDays aria-hidden="true" />
              <DateBox className="ws-task-when" aria-label={t.day + ' ' + (i + 1)} placeholder={t.day} value={task.day ?? ''} onValueChange={day => update({ day: day || undefined })} />
              {task.day ? <button type="button" aria-label={t.clear + ' ' + t.day} onClick={() => update({ day: undefined })}><X /></button> : null}</span>
            <span><Clock aria-hidden="true" />
              <TimeBox className="ws-task-when" aria-label={t.time + ' ' + (i + 1)} placeholder={t.time} value={task.time === undefined ? '' : clock(task.time)} onValueChange={at => update({ time: at ? Number(at.slice(0, 2)) * 60 + Number(at.slice(3, 5)) : undefined, until: undefined })} />
              {task.time !== undefined ? <button type="button" aria-label={t.clear + ' ' + t.time} onClick={() => update({ time: undefined, until: undefined })}><X /></button> : null}</span>
          </div>
        </fieldset></li>
      })}</ol>
      {more.length ? <div className="ws-task-more"><small>{t.also}</small>{more.map(one => <button key={one.nth} type="button" disabled={saving} onClick={() => take(one)}><Plus aria-hidden="true" />{one.title}</button>)}</div> : null}
    </section>
    <footer>{!table || needsDay || error ? <small role="status">{!table ? t.none : needsDay ? t.when : error}</small> : null}
      <Button disabled={!ready} onClick={() => void add()}>{!n ? t.empty : n === 1 ? t.one : t.add.replace('{n}', String(n))}</Button>
    </footer>
  </DialogContent>
}

function VoiceLevel({ ear }: Pick<Voice, 'ear'>) {
  const bars = useRef<HTMLSpanElement>(null)
  useWave(bars, ear.level)
  return <span className="ws-task-wave" ref={bars} aria-hidden="true">{Array.from({ length: 32 }, (_, i) => <i key={i} />)}</span>
}

/** A receipt beside the line that made the tasks, even if their days are below the fold. */
export function AddedTasks({ saved, dismiss }: { saved: SavedTasks; dismiss: () => void }) {
  const rows = useAddedRows(saved), t = useTaskWords(), [status, setStatus] = useState(''), [busy, setBusy] = useState(false)
  const n = saved.rows.length, heading = saved.waiting ? t.waiting : n === 1 ? t.single : t.added.replace('{n}', String(n))
  const undo = async () => {
    setBusy(true)
    try { setStatus(await saved.undo() === 'waiting' ? t.waiting : t.undone) }
    catch (reason) { setStatus((reason as Error).message) }
  }
  return <div className="ws-task-added">
    <div><strong role="status">{status || heading}</strong>{status ? null : <button type="button" disabled={busy} onClick={() => void undo()}>{t.undo}</button>}
      <button type="button" aria-label={t.close} onClick={dismiss}><X aria-hidden="true" /></button>
    </div>
    {!status && rows.map(row => <a key={row.id} href={row.href}><span>{row.title}</span>
      <small>{row.day ? upFirst(promised(row.day)) : t.noDay}</small></a>)}
  </div>
}
