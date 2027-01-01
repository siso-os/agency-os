// origin: siso build. The line you answer on. "/" brings up the answers that are kept, the note keeps your words between us, and when a
// day has passed since they wrote it is the ready messages, with their blanks to fill.
import { SendLater } from './choose-later.tsx'
import type { Plan } from './later.ts'
import type { QueueSend } from './use-flow.ts'
import { resolveFailure } from './failed.ts'
import { Suspense, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowRight, FileText, Paperclip, SendHorizontal, StickyNote, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type Deed, type Saying, type Thread, type Turn } from '../base/model.ts'
import { keyed, to, when, words } from '../base/words.ts'
import { late } from '../base/late.ts'
import { useKept } from '../files/use-kept.ts'
import { lastAsked } from '../help/pages.ts'
import { agreeAs } from '../hands/answer.ts'
import { asked, currentDraft, keepDraft, namesIn, nearest, useDraft, type Draft } from '../talk/draft.ts'
import { caretTo } from '../tables/use-today.ts'
import { answer, blanksOf, calledBy, crossed, fillBlanks, goesOut, isFree, isReady, meant, note } from './threads.ts'
import { boughtHere } from '../cover/them.ts'
import { didOf, holeIn, linesFor, withItem } from '../cover/lines.ts'
import { breaksIn } from '../cover/never.ts'
import { careOn, lastLook, lookSays } from '../care/last.ts'
import { put as putIn, useT as useCover } from '../cover/words.ts'
import { toLine, useTyping } from './use-inbox.ts'

const FromHelp = late(() => import('../help/hint.tsx'))
const useT = words(
  { write: 'Write to', note: 'Only for us', aside: 'Write a note between us', send: 'Send', keep: 'Leave the note', file: 'Add a file', take: 'Take away', big: 'Over 25 MB.', off: 'Files cannot be kept here.', drop: 'Drop it here', kept: 'Kept answers', first: '{name} was faster', also: 'Send mine too', leave: 'Leave mine', changing: 'In your words', stop: 'Leave it', ready: 'Ready messages', none: 'Make a ready message', answers: 'Answers' },
  { write: 'Viết cho', note: 'Chỉ nội bộ', aside: 'Viết ghi chú nội bộ', send: 'Gửi', keep: 'Lưu ghi chú', file: 'Thêm tệp', take: 'Bỏ', big: 'Quá 25 MB.', off: 'Không lưu được tệp ở đây.', drop: 'Thả vào đây', kept: 'Câu trả lời có sẵn', first: '{name} đã trả lời trước', also: 'Vẫn gửi của mình', leave: 'Thôi không gửi', changing: 'Theo lời của bạn', stop: 'Thôi', ready: 'Tin nhắn mẫu', none: 'Tạo tin nhắn mẫu', answers: 'Trả lời' },
)
function Holding({ id, label, onOut }: { id: string; label: string; onOut: () => void }) { const box = useBox(), file = box.one('file', id), url = useKept(file, !!file?.type.startsWith('image/')); return file ? <li>{url && file.type.startsWith('image/') ? <img src={url} alt={file.name} /> : <span><FileText aria-hidden="true" />{file.name}</span>}<button type="button" aria-label={`${label} ${file.name}`} onClick={onOut}><X aria-hidden="true" /></button></li> : null }

const useRepairWords = words({ editing: 'Changing a failed reply', cancel: 'Cancel', unsure: 'The first copy may have arrived.' }, { editing: 'Sửa tin chưa gửi được', cancel: 'Huỷ', unsure: 'Có thể khách đã nhận được tin trước.' })
export function Answer({ onSend, repair, cancelRepair, thread, turns, edit, to: under, onEdit, onUnder }: { onSend: QueueSend; repair: Turn | null; cancelRepair: () => void; thread: Thread; turns: Turn[]; /** An agent's draft, being changed. */ edit: Deed | null; /** The turn it answers. */ to: Turn | null; onEdit: (deed: Deed | null) => void; onUnder: (turn: Turn | null) => void }) {
  const box = useBox(), t = useRepairWords(), changing = repair && box.one('turn', repair.id) === repair ? repair : null
  const at = edit ? `${box.me}/say/${edit.id}` : changing ? `${box.me}/retry/${changing.id}` : `${box.me}/customer/${thread.id}`
  const kept = useDraft(at), first = edit?.changes.find(one => one.of === 'turn')?.now as Turn | undefined
  const draft: Draft = !kept.at && (edit || changing) ? { words: changing?.words ?? first?.words ?? '', names: {}, at: 0, files: changing?.files } : kept
  const free = isFree(thread), sayings = useAll('saying')
  const queue: QueueSend = changing ? (run, restore, plan) => onSend(current => {
    if (box.one('turn', changing.id) !== changing) return false
    let sent = false
    box.quietly(() => {
      if (box.source.line?.since() != null || box.saving.state === 'waiting') return
      sent = run(current)
      if (sent) resolveFailure(box, changing, 'leave')
    })
    return sent
  }, restore, plan) : onSend
  return <>
    {changing ? <div className="ws-repair">{changing.error === 'unsure' ? t.unsure : t.editing}<button type="button" onClick={cancelRepair}>{t.cancel}</button></div> : null}
    {!free && !draft.note && !edit ? <Ready onSend={queue} thread={thread} all={sayings.filter(goesOut)} onNote={() => keepDraft(at, { ...draft, note: true })} /> : <Line onSend={queue} key={at} at={at} draft={draft} thread={thread} turns={turns} edit={edit} under={under} answers={sayings.filter(one => !isReady(one))} onEdit={onEdit} onUnder={onUnder} />}
  </>
}
function Line({ onSend, at, draft, thread, turns, edit, under, answers, onEdit, onUnder }: { onSend: QueueSend; at: string; draft: Draft; thread: Thread; turns: Turn[]; edit: Deed | null; under: Turn | null; answers: Saying[]; onEdit: (deed: Deed | null) => void; onUnder: (turn: Turn | null) => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), me = people.get(box.me), input = useRef<HTMLTextAreaElement>(null), typing = useTyping(thread.id)
  const [caret, setCaret] = useState(0), [on, setOn] = useState(0), [shut, setShut] = useState(false), [over, setOver] = useState(false), [met, setMet] = useState<string>(), files = draft.files ?? [], isNote = !!draft.note
  // "/" at the start of a word is a kept answer; "@" in a note is one of us.
  const slash = !shut && !isNote ? /(?:^|\s)\/([^\n/]{0,32})$/.exec(draft.words.slice(0, caret)) : null, name = !shut && isNote ? asked(draft.words, caret, Object.keys(draft.names)) : null
  const lines = useMemo(() => (slash ? linesFor(answers, thread, box.me, didOf(box)) : []), [!slash, answers, thread, box]), had = slash ? boughtHere(box.all('order'), thread)[0]?.lines[0]?.words : undefined, c = useCover()
  const offers: { id: string; label: string; line?: string; mark?: ReactNode; words?: string }[] = slash ? nearest(lines.map((one) => { const words = withItem(one.words, had); return { id: one.id, label: one.name, line: meant(words, thread, me, box.one('house', 'house')?.lang), words } }), slash[1]!) : name ? nearest([...people.values()].filter((one) => !one.agent && !one.left && one.id !== box.me).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> })), name.query) : []
  // What an account never says does not go out, and neither does a line with an empty place in it.
  const no = isNote ? undefined : breaksIn(box, thread.desk, draft.words), hole = !isNote && draft.saying ? holeIn(draft.words) : undefined, wrong = no ? putIn(c.never, { account: box.one('desk', thread.desk)?.name ?? '', word: no }) : hole && !offers.length ? c.hole : ''
  // Something private, however it is written. Whoever may not read the list is told by the server, and has their words back.
  const house = box.one('house', 'house'), cares = !isNote && careOn(house), look = useMemo(() => (cares && draft.words.trim() ? lastLook(draft.words, { guards: box.all('guard'), lang: house!.lang }) : undefined), [cares, draft.words, box, house]), shy = look?.verdict === 'stop'
  const other = crossed(turns, box.me, draft.begun), stands = !!other && met !== other.id && !isNote && !!draft.words.trim(), ready = !!draft.words.trim() || files.length > 0
  const set = (part: Partial<Draft>) => keepDraft(at, { ...draft, ...part }), focus = (to?: number) => caretTo(input.current, to ?? input.current?.value.length ?? 0)
  const pick = (one: (typeof offers)[number]) => {
    const from = slash ? caret - slash[1]!.length - 1 : name!.from, put = slash ? meant(one.words!, thread, me, box.one('house', 'house')?.lang) : `@${one.label} `, before = draft.words.slice(0, from) + put
    set({ words: before + draft.words.slice(caret), ...(slash ? { saying: one.id } : { names: { ...draft.names, [one.label]: `person:${one.id}` } }) }); setOn(0)
    // The first empty place is taken hold of, so the next key fills it.
    const empty = slash ? holeIn(before, from) : undefined; setCaret(empty?.[1] ?? before.length); if (empty) caretTo(input.current, ...empty); else focus(before.length)
  }
  const send = (plan?: Plan) => {
    const said = draft.words.trim()
    if (!ready) return
    if (no || shy) return focus()
    if (hole) return caretTo(input.current, ...hole)
    if (isNote) {
      note(box, thread, namesIn(said, draft.names, [...people.values()]))
      keepDraft(at, null); typing(false); onUnder(null); setMet(undefined); focus(0)
      return
    }
    typing(false)
    onSend(current => {
      if (edit) {
        if (box.one('deed', edit.id) !== edit || agreeAs(box, edit, said) === 'moved') return false
        onEdit(null)
      } else {
        if (!isFree(current)) return false
        box.quietly(() => { answer(box, current, { words: said, files, ...(draft.saying ? { saying: draft.saying } : {}), ...(under ? { to: under.id } : {}) }) })
      }
      keepDraft(at, null)
      return true
    }, () => keepDraft(at, draft), plan)
  }
  const take = async (list: Iterable<File> | null | undefined) => {
    const fresh: string[] = []
    for (const one of list ?? []) {
      if (!box.source.keepFile) { toast({ type: 'error', title: t.off }); break }
      if (one.size > 25 * 1024 * 1024) { toast({ type: 'error', title: one.name, description: t.big }); continue }
      const id = newId()
      try { await box.source.keepFile(id, one) } catch (error) { toast({ type: 'error', title: one.name, description: error instanceof Error ? error.message : t.off }); continue }
      box.quietly(() => box.put('file', { id, name: one.name, folder: null, type: one.type, size: one.size, by: box.me, at: Date.now() })); fresh.push(id)
    }
    // Keep words and files added while the transfer was running. Never resurrect a sent draft.
    const latest = currentDraft(at)
    if (draft.at && (!latest || latest.begun !== draft.begun)) return
    if (fresh.length) {
      const now = latest ?? draft
      keepDraft(at,{...now,files:[...(now.files ?? []),...fresh]})
    }
  }
  const leave = () => { keepDraft(at, null); onEdit(null); focus(0) }
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (offers.length) {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
      if (step) { event.preventDefault(); return setOn((on + step + offers.length) % offers.length) }
      if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); return pick(offers[Math.min(on, offers.length - 1)]!) }
      if (event.key === 'Escape') { event.preventDefault(); return setShut(true) }
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey || !event.shiftKey)) { event.preventDefault(); if (!stands) send() }
    else if (event.key === 'Escape') { event.preventDefault(); if (edit) leave(); else if (under) onUnder(null); else if (isNote) set({ note: undefined }); else event.currentTarget.blur() }
  }
  const label = isNote ? t.note : `${t.write} ${thread.wire === 'pretend' ? thread.who.name : calledBy(thread.who.name)}`, moved = () => { const now = input.current?.selectionStart ?? 0; if (now !== caret) { setCaret(now); setOn(0) } }
  if (box.still) return null
  return (
    <form className="ws-answering" data-note={isNote || undefined} data-over={over || undefined} onSubmit={(event) => { event.preventDefault(); if (!stands) send() }} onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void take(event.dataTransfer.files) }}>
      {stands ? <div className="ws-crossed" role="alert"><Who person={people.get(other.by)} size={34} /><span><b>{t.first.replace('{name}', called(people.get(other.by)))}</b><q>{other.words}</q></span><button type="button" onClick={leave}>{t.leave}</button><button type="button" data-go="" onClick={() => { setMet(other.id); send() }}>{t.also}</button></div> : null}
      {look && look.verdict !== 'fine' ? <p className="ws-no-send" role="alert" data-soft={!shy || undefined}>{lookSays(look, house!.lang)}{look.better ? <button type="button" className="ws-quiet" onClick={() => { set({ words: look.better! }); focus(look.better!.length) }}>{house!.lang === 'vi' ? 'Viết lại giúp tôi' : 'Write it without'}</button> : null}</p> : null}
      {wrong ? <p className="ws-no-send" role="alert" data-soft={!no || undefined}>{wrong}</p> : null}
      {edit ? <p><Who person={people.get(edit.by)} size={20} />{t.changing}<button type="button" onClick={leave}><X aria-hidden="true" />{t.stop}</button></p> : under ? <p><q>{under.words || when(under.at)}</q><button type="button" aria-label={t.stop} onClick={() => onUnder(null)}><X aria-hidden="true" /></button></p> : null}
      {!draft.words && !files.length && !isNote && !edit && box.all('helppage').length ? <Suspense fallback={null}><FromHelp words={lastAsked(turns)} onPick={(words) => { set({ words }); focus(words.length) }} /></Suspense> : null}
      {ready && !isNote && !edit && !stands && !no && !shy && !hole ? <SendLater send={send} /> : null}
      <div>
        {offers.length ? <ul className="ws-saids" role="listbox" aria-label={slash ? t.kept : t.aside}>{offers.map((one, n) => <li key={one.id} role="option" aria-selected={n === on} onPointerMove={() => { if (n !== on) setOn(n) }} onPointerDown={(event) => { event.preventDefault(); pick(one) }}>{one.mark}<span><b>{one.label}</b>{one.line ? <small>{one.line}</small> : null}</span></li>)}</ul> : null}
        {files.length && !isNote ? <ul className="ws-holding">{files.map((id) => <Holding key={id} id={id} label={t.take} onOut={() => set({ files: files.filter((one) => one !== id) })} />)}</ul> : null}
        {edit ? null : <button type="button" className="ws-aside" aria-pressed={isNote} aria-label={t.aside} title={`${t.aside}  N`} onClick={() => { set({ note: isNote ? undefined : true }); focus() }}><StickyNote aria-hidden="true" /></button>}
        {isNote || edit ? null : <label title={t.file}><Paperclip aria-hidden="true" /><input type="file" multiple className="sr-only" aria-label={t.file} onChange={(event) => { void take([...(event.target.files ?? [])]); event.target.value = '' }} /></label>}
        <span className="ws-name ws-long" data-words={`${draft.words || label}\u200b`}><textarea id="ws-answer" ref={input} rows={1} value={draft.words} placeholder={over ? t.drop : label} aria-label={label} role="combobox" aria-expanded={offers.length > 0} aria-autocomplete="list" onChange={(event) => { const { value, selectionStart } = event.target; if (value || isNote || files.length) set({ words: value }); else keepDraft(at, edit ? { words: '', note: false } : null); setCaret(selectionStart); setOn(0); setShut(false); if (!isNote) typing(!!value.trim()) }} onBlur={() => typing(false)} onSelect={moved} onKeyDown={keys} onPaste={(event) => { const some = [...event.clipboardData.files]; if (some.length && !event.clipboardData.getData('text/plain')) { event.preventDefault(); void take(some) } }} /></span>
        <button type="submit" aria-label={isNote ? t.keep : t.send} title={`${isNote ? t.keep : t.send}  ${keyed('Enter')}`} disabled={!ready || stands || !!no || shy}>{isNote ? <StickyNote aria-hidden="true" /> : <SendHorizontal aria-hidden="true" />}</button>
      </div>
    </form>
  )
}
/** The ready messages: choose one, fill its blanks where they stand, send. */
function Ready({ onSend, thread, all, onNote }: { onSend: QueueSend; thread: Thread; all: Saying[]; onNote: () => void }) {
  const box = useBox(), t = useT(), vi = /[ăâđêôơư]/i.test(thread.who.name) || thread.who.phone?.startsWith('84'), sorted = [...all].sort((a, z) => Number(z.ready!.lang.startsWith('vi') === !!vi) - Number(a.ready!.lang.startsWith('vi') === !!vi)), [chosen, setChosen] = useState<string>(), one = sorted.find((each) => each.id === chosen) ?? sorted[0], [filled, setFilled] = useState<Record<string, string>>({})
  const names = one ? blanksOf(one.words) : [], valueOf = (name: string, n: number) => filled[`${one!.id}/${name}`] ?? (n === 0 ? calledBy(thread.who.name) : ''), blanks = names.map(valueOf), whole = !!one && blanks.every((each) => each.trim())
  const send = (plan?: Plan) => { if (whole) onSend(current => { if (current.stop || box.one('saying', one.id) !== one || !goesOut(one)) return false; box.quietly(() => { answer(box, current, { words: fillBlanks(one.words, blanks.map((each) => each.trim())), ready: { id: one.id, blanks: blanks.map((each) => each.trim()) } }) }); return true }, () => {}, plan) }
  const noteIt = <button type="button" className="ws-aside" aria-label={t.aside} title={`${t.aside}  N`} data-note-key="" onClick={() => { onNote(); toLine() }}><StickyNote aria-hidden="true" /></button>
  if (!one || thread.stop) return <div className="ws-approved" data-none=""><div>{noteIt}{thread.stop ? <button type="button" className="ws-approved-more" onClick={onNote}>{t.aside}</button> : <a className="ws-approved-more" href={to('inbox', 'settings')}>{t.none}<ArrowRight aria-hidden="true" /></a>}</div></div>
  let seen = 0
  return (
    <form className="ws-approved" onSubmit={(event) => { event.preventDefault(); send() }}>
      <div role="radiogroup" aria-label={t.ready}>{noteIt}{sorted.map((each) => <button key={each.id} type="button" role="radio" aria-checked={each.id === one.id} onClick={() => setChosen(each.id)}>{each.name.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase())}</button>)}</div>
      {whole ? <SendLater send={send} /> : null}
      <p>{one.words.split(/(\{\{\s*\w+\s*\}\})/).map((part, n) => { const name = /^\{\{\s*(\w+)/.exec(part)?.[1], at = name ? names.indexOf(name) : -1; if (!name) return part; const own = seen++ === 0, value = valueOf(name, at); return <span key={n} className="ws-blank" data-words={value || '…'}><input id={own ? 'ws-answer' : undefined} size={1} aria-label={`${at + 1}`} value={value} placeholder="…" onChange={(event) => setFilled({ ...filled, [`${one.id}/${name}`]: event.target.value })} onKeyDown={(event) => { if (event.key === 'Escape') event.currentTarget.blur() }} /></span> })}
        <button type="submit" aria-label={t.send} disabled={!whole}><SendHorizontal aria-hidden="true" /></button></p>
    </form>
  )
}
