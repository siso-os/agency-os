// origin: siso build. A list itself: its steps, written straight on the page; when it comes round and for whom; and beside them how the
// last weeks went, day by day, with every figure as a line in its band.
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { ArrowLeft, Camera, CheckCheck, Clock, Copy, Ellipsis, GripVertical, Hash, ListChecks, Play, Plus, Trash2, Type, UserPlus, X } from 'lucide-react'
import { Button, getLocale, intlLocale, Switch, TimeBox } from '@siso-blocks/bos/ui'
import { RepeatPicker, useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { newId, type Checklist, type Step } from '../base/model.ts'
import { EditName, Faces, PickIcon } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to, when, words } from '../base/words.ts'
import { PickPerson } from '../tables/fields.tsx'
import { dayAt, dayWords } from '../fields/values.ts'
import { Figures } from './marks.tsx'
import { lineIn, stepsOf } from './ready.ts'
import { beginFor, dayOf, doersOf, daysBack, doneIn, fallsOn, figuresOf, isLate, marksOf, today } from './rounds.ts'
import { focusStep } from './use-steps.ts'

const useT = words(
  { all: 'Checklists', each: 'Everybody does their own', today: 'Today', outOf: 'of', done: 'Finished', name: 'Name this list', icon: 'Icon', steps: 'Steps', step: 'What is to be done?', add: 'Add a step', kind: 'How it is answered', ask_tick: 'Tick', ask_number: 'Figure', ask_choice: 'One of these', ask_words: 'Words', ask_photo: 'Picture', unit: 'Unit', least: 'At least', most: 'At most', choices: 'Good, Wet, Broken', free: 'May stay open', help: 'A word of help', drop: 'Take it out', move: 'Move', who: 'Who does it', anyone: 'Anybody', time: 'Finished by', no: 'No hour', begin: 'Do it now', now: 'Open today', copy: 'Copy as text', bin: 'Delete this list', lately: 'The last weeks', more: 'More', of: 'times finished' },
  { all: 'Việc định kỳ', each: 'Mỗi người làm phần của mình', today: 'Hôm nay', outOf: 'trên', done: 'Đã xong', name: 'Đặt tên danh sách', icon: 'Biểu tượng', steps: 'Các bước', step: 'Cần làm gì?', add: 'Thêm bước', kind: 'Cách trả lời', ask_tick: 'Đánh dấu', ask_number: 'Con số', ask_choice: 'Chọn một', ask_words: 'Ghi chữ', ask_photo: 'Ảnh', unit: 'Đơn vị', least: 'Ít nhất', most: 'Nhiều nhất', choices: 'Tốt, Ướt, Hỏng', free: 'Có thể để trống', help: 'Lời hướng dẫn ngắn', drop: 'Bỏ bước này', move: 'Di chuyển', who: 'Ai làm', anyone: 'Bất kỳ ai', time: 'Xong trước', no: 'Không đặt giờ', begin: 'Làm ngay', now: 'Mở hôm nay', copy: 'Chép dạng chữ', bin: 'Xoá danh sách', lately: 'Những tuần qua', more: 'Thêm', of: 'lần hoàn tất' },
)
const ASKS = ['tick', 'number', 'choice', 'words', 'photo'] as const, ICON = { tick: CheckCheck, number: Hash, choice: ListChecks, words: Type, photo: Camera }
const WEEKS = 8
export function ListPage({ list }: { list: Checklist }) {
  const t = useT(), box = useBox(), now = useNow(60_000), day = today(now), set = (part: Partial<Checklist>) => box.patch('list', list.id, { ...part, at: Date.now() })
  useAll('round')
  const marks = marksOf(box, list, 7 * WEEKS, now), done = marks.filter((one) => one.state === 'done').length, figures = list.steps.filter((step) => step.ask === 'number').map((step) => ({ step, points: figuresOf(marks, step.id) })).filter((one) => one.points.length > 1)
  const begin = () => go('checks', list.id, fallsOn(list, day) ? (list.each && doersOf(box, list).includes(box.me) ? `${day}.${box.me}` : day) : beginFor(box, list).id.slice(list.id.length + 1))
  const turn = (id: string) => set({ who: list.who.includes(id) ? list.who.filter((one) => one !== id) : [...list.who, id] })
  return (
    <div className="ws-sheet ws-list">
      <header>
        <a data-up="" className="ws-quiet" href={to('checks')}><ArrowLeft aria-hidden="true" />{t.all}</a>
        <div className="ws-list-name"><PickIcon icon={list.icon} label={t.icon} size={26} onPick={(icon) => set({ icon })} /><h1><EditName value={list.name} label={t.name} placeholder={t.name} onChange={(name) => set({ name })} onEnter={() => focusStep(0)} /></h1>
          <Button onClick={begin} disabled={!list.steps.length}><Play aria-hidden="true" />{fallsOn(list, day) ? t.now : t.begin}</Button>
          <Pop label={t.more} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>{(close) => <>
            <button type="button" onClick={() => { void navigator.clipboard.writeText(list.steps.map((one) => lineIn(one, box.one('house', 'house')!.lang)).join('\n')); close() }}><Copy aria-hidden="true" />{t.copy}</button>
            <button type="button" data-danger="" onClick={() => { box.patch('list', list.id, { bin: Date.now() }); go('checks') }}><Trash2 aria-hidden="true" />{t.bin}</button></>}</Pop></div>
        <div className="ws-list-when">
          <RepeatPicker value={list.repeat} start={list.start} onChange={(repeat) => set({ repeat, start: day })} />
          {list.repeat.every === 'never' ? null : <label className="ws-pill"><Clock aria-hidden="true" /><span>{t.time}</span><TimeBox value={list.time ?? ''} aria-label={t.time} onChange={(event) => set({ time: event.target.value || undefined })} /></label>}
          <Pop label={t.who} trigger={<button type="button" className="ws-pill">{list.who.length ? <Faces ids={list.who} size={24} names={list.who.length === 1} /> : <><UserPlus aria-hidden="true" />{t.anyone}</>}</button>}><PickPerson label={t.who} chosen={list.who} onPick={turn} /></Pop>
          {list.repeat.every === 'never' ? null : <Switch className="ws-list-each" label={t.each} checked={!!list.each} onCheckedChange={(each) => set({ each: each || undefined })} />}
        </div>
      </header>
      <div className="ws-list-in">
        <section><h2>{t.steps}</h2><Steps list={list} /></section>
        {marks.length ? <aside>{list.each && fallsOn(list, day) ? <><h2>{t.today}</h2><Each list={list} day={day} /></> : null}<h2>{t.lately}<small>{done} {t.of}</small></h2><Weeks list={list.id} marks={marks} now={now} />{figures.map(({ step, points }) => <Figures key={step.id} step={step} points={points} />)}</aside> : null}
      </div>
    </div>
  )
}
/** One day of a list that everybody does for themselves: who has, who has not. */
export function DayPage({ list, day }: { list: Checklist; day: string }) {
  const t = useT(), all = dayOf(useBox(), list, day); useAll('round')
  return <div className="ws-sheet ws-list"><header><a data-up="" className="ws-quiet" href={to('checks', list.id)}><ArrowLeft aria-hidden="true" />{list.name}</a><div className="ws-list-name"><h1>{dayWords(day, true)}</h1></div><p>{t.done}: {all.filter((one) => one.done).length} {t.outOf} {all.length}</p></header><Each list={list} day={day} /></div>
}
function Each({ list, day }: { list: Checklist; day: string }) {
  const t = useT(), box = useBox(), people = usePeople(), now = useNow(60_000), all = dayOf(box, list, day)
  return <ul className="ws-each">{[...all.filter((one) => one.who === box.me), ...all.filter((one) => one.who !== box.me)].map((round) => { const who = people.get(round.who!), missed = !round.done && (day < today(now) || isLate(list, round, now)); return <li key={round.id}><a href={to('checks', list.id, round.id.slice(list.id.length + 1))}><Who person={who} size={30} /><b>{who?.name}</b><span data-late={missed || undefined}>{round.done ? <><CheckCheck aria-hidden="true" />{when(round.done)}</> : `${doneIn(round)} ${t.outOf} ${round.steps.length}`}</span></a></li> })}</ul>
}
/** Eight weeks as eight rows of seven, Monday first; each day it came round leads to that round. */
function Weeks({ list, marks, now }: { list: string; marks: ReturnType<typeof marksOf>; now: number }) {
  const on = new Map(marks.map((one) => [one.day, one])), back = (new Date(now).getDay() + 6) % 7, first = -(WEEKS - 1) * 7 - back, lang = intlLocale(getLocale())
  return (
    <div className="ws-weeks">
      {Array.from({ length: 7 }, (_, n) => <b key={n} aria-hidden="true">{new Intl.DateTimeFormat(lang, { weekday: 'narrow' }).format(new Date(2026, 0, 5 + n))}</b>)}
      {Array.from({ length: WEEKS * 7 }, (_, n) => { const day = daysBack(-(first + n), now), one = on.get(day), number = dayAt(day) ? new Date(dayAt(day)).getDate() : ''; return one ? <a key={day} href={to('checks', list, day)} data-is={one.state} data-off={one.off || undefined} aria-label={dayWords(day, true)}>{number}</a> : <span key={day} aria-hidden="true">{day > today(now) ? '' : number}</span> })}
    </div>
  )
}
function Steps({ list }: { list: Checklist }) {
  const t = useT(), box = useBox(), [held, setHeld] = useState<string | null>(null), pane = useRef<HTMLOListElement>(null), steps = list.steps
  const put = (next: Step[]) => box.patch('list', list.id, { steps: next, at: Date.now() }), one = (id: string, part: Partial<Step>) => put(steps.map((step) => (step.id === id ? { ...step, ...part } : step)))
  const add = (at: number, made: Step[] = [{ id: newId(), words: '', ask: 'tick' }]) => { put([...steps.slice(0, at), ...made, ...steps.slice(at)]); focusStep(at + made.length - 1) }
  const move = (from: number, by: number) => { const at = from + by; if (at < 0 || at >= steps.length) return; const next = [...steps]; next.splice(at, 0, ...next.splice(from, 1)); put(next); focusStep(at) }
  const keys = (event: KeyboardEvent<HTMLInputElement>, n: number) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') { event.preventDefault(); add(n + 1) }
    else if (event.key === 'Backspace' && !steps[n]!.words) { event.preventDefault(); put(steps.filter((_, at) => at !== n)); focusStep(Math.max(0, n - 1)) }
    else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) { event.preventDefault(); move(n, event.key === 'ArrowUp' ? -1 : 1) }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); focusStep(n + (event.key === 'ArrowDown' ? 1 : -1)) }
  }
  // Several lines pasted at once are several steps, whatever list they came from.
  const paste = (event: ClipboardEvent, n: number) => { const text = event.clipboardData.getData('text'); if (!/\n/.test(text.trim())) return; event.preventDefault(); const made = stepsOf(text, () => newId()); if (steps[n] && !steps[n].words) { put([...steps.slice(0, n), ...made, ...steps.slice(n + 1)]); focusStep(n + made.length - 1) } else add(n + 1, made) }
  const drop = (id: string) => { const from = steps.findIndex((step) => step.id === held), at = steps.findIndex((step) => step.id === id); setHeld(null); if (from >= 0 && at >= 0 && from !== at) move(from, at - from) }
  return (
    <div className="ws-step-list">
      <ol ref={pane}>{steps.map((step, n) => (
        <li key={step.id} draggable={held === step.id} data-held={held === step.id || undefined} onDragStart={(event) => { event.dataTransfer.setData('text/plain', step.id); event.dataTransfer.effectAllowed = 'move' }} onDragOver={(event) => event.preventDefault()} onDrop={() => drop(step.id)} onDragEnd={() => setHeld(null)}>
          <button type="button" className="ws-grip" aria-label={`${t.move}: ${step.words}`} onPointerDown={() => setHeld(step.id)} onPointerUp={() => setHeld(null)} onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); move(n, event.key === 'ArrowUp' ? -1 : 1) } }}><GripVertical aria-hidden="true" /></button>
          <input data-step={n} value={step.words} placeholder={t.step} aria-label={`${n + 1}`} onChange={(event) => one(step.id, { words: event.target.value })} onKeyDown={(event) => keys(event, n)} onPaste={(event) => paste(event, n)} />
          <How step={step} onChange={(part) => one(step.id, part)} />
          <button type="button" className="ws-out" aria-label={`${t.drop}: ${step.words}`} onClick={() => put(steps.filter((other) => other.id !== step.id))}><X aria-hidden="true" /></button>
        </li>))}</ol>
      <button type="button" className="ws-quiet" onClick={() => add(steps.length)}><Plus aria-hidden="true" />{t.add}</button>
    </div>
  )
}
/** How a step is answered, said on it as it will look; pressed, it is changed. */
function How({ step, onChange }: { step: Step; onChange: (part: Partial<Step>) => void }) {
  const t = useT(), Icon = ICON[step.ask], band = step.least !== undefined && step.most !== undefined ? `${step.least} – ${step.most}` : step.least !== undefined ? `≥ ${step.least}` : step.most !== undefined ? `≤ ${step.most}` : '', number = (text: string) => { const read = Number(text.replace(',', '.')); return text.trim() && Number.isFinite(read) ? read : undefined }
  const said = step.ask === 'number' ? [band, step.unit].filter(Boolean).join(' ') || t.ask_number : step.ask === 'choice' ? step.choices?.join(' / ') || t.ask_choice : t[`ask_${step.ask}`]
  return (
    <Pop label={t.kind} align="end" trigger={<button type="button" className="ws-how" data-free={step.free || undefined}><Icon aria-hidden="true" /><span>{said}</span></button>}>
      <div className="ws-field-form">
        <div className="ws-kinds">{ASKS.map((ask) => { const Of = ICON[ask]; return <button key={ask} type="button" aria-pressed={step.ask === ask} onClick={() => onChange({ ask })}><Of aria-hidden="true" />{t[`ask_${ask}`]}</button> })}</div>
        {step.ask === 'number' ? <div className="ws-band-of"><label>{t.least}<input className="ws-box" inputMode="decimal" defaultValue={step.least ?? ''} onChange={(event) => onChange({ least: number(event.target.value) })} /></label><label>{t.most}<input className="ws-box" inputMode="decimal" defaultValue={step.most ?? ''} onChange={(event) => onChange({ most: number(event.target.value) })} /></label><label>{t.unit}<input className="ws-box" placeholder="°C" defaultValue={step.unit ?? ''} onChange={(event) => onChange({ unit: event.target.value.trim() || undefined })} /></label></div> : null}
        {step.ask === 'choice' ? <input className="ws-box" aria-label={t.ask_choice} placeholder={t.choices} defaultValue={step.choices?.join(', ') ?? ''} onChange={(event) => onChange({ choices: event.target.value.split(/[,/]/).map((one) => one.trim()).filter(Boolean) })} /> : null}
        <input className="ws-box" aria-label={t.help} placeholder={t.help} defaultValue={step.help ?? ''} onChange={(event) => onChange({ help: event.target.value || undefined })} />
        <Switch checked={!!step.free} label={t.free} onCheckedChange={(free: boolean) => onChange({ free: free || undefined })} />
      </div>
    </Pop>
  )
}
