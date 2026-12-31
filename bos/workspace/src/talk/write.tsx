// origin: siso build. The line you write on. "@" brings up people, pages and rows where the caret is; files are dropped, pasted or
// chosen; arrow up changes what you said last. What is not sent yet is still there when you come back. "/" makes something of the line.
import { SendChoice, useDelivery } from './send-choice.tsx'
import { Tray } from '../stickers/door.ts'
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { AtSign, Clock, Mail, FileText, Paperclip, Plus, UserX, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { useLive } from '../live/live.ts'
import { Kettle, useTeaWords } from '../live/round.tsx'
import { called } from '../base/called.ts'
import type { Message, Room } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { nameOf, rowName } from '../base/links.ts'
import { Pop, type Pickable } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { live } from '../docs/pages.ts'
import { Quote } from './quote.tsx'
import { Attachments } from './attachments.tsx'
import { stageFile, discardFile } from './photo-store.ts'
import { LinkToSend } from '../links/links.tsx'
import { Who } from '../agents/face.tsx'
import { useLiteralDates } from '../mine/jot.tsx'
import { Becomes, DoesChip, isMake, madeOf, useMakeWords, useMakes } from './becomes.tsx'
import { useWrites } from '../live/live.ts'
import { asked, currentDraft, draftAt, keepDraft, namesIn, namesOut, nearest, useDraft } from './draft.ts'
import { Moments, NotNow } from './later.tsx'
import { sayLater } from './later.ts'
import { isLong, makeOf, pageOf } from './make.ts'
import { outsideOf, roomName, sayIn } from './rooms.ts'
import { usePhone } from '../base/turn.ts'
import { useAtEnd } from './use-room.ts'

const useT = words(
  { write: 'Write to', short: 'Message', send: 'Send', mention: 'Name someone, a page or a row', answer: 'Answer', changing: 'Changing what you said', stop: 'Leave it', file: 'Add a file', take: 'Take away', big: 'Over 25 MB.', temporary: 'Keep this tab open until the upload finishes.', off: 'Files cannot be kept here.', drop: 'Drop it here', keep: 'Keep', later: 'Send later', long: 'That is a lot to read in a room.', page: 'Send it as a page', deaf: 'not in here, and will not be told.', let: 'Let in' },
  { write: 'Viết cho', short: 'Nhắn tin', send: 'Gửi', mention: 'Nhắc đến người, trang hoặc dòng', answer: 'Trả lời', changing: 'Đang sửa tin đã gửi', stop: 'Thôi', file: 'Thêm tệp', take: 'Bỏ', big: 'Quá 25 MB.', temporary: 'Giữ thẻ này mở đến khi tải xong.', off: 'Không lưu được tệp ở đây.', drop: 'Thả vào đây', keep: 'Lưu', later: 'Gửi sau', long: 'Hơi dài để đọc trong phòng.', page: 'Gửi thành trang', deaf: 'không ở trong phòng này nên sẽ không biết.', let: 'Cho vào phòng' },
)
/** Tokens in what is asked for come in the order they were said, so somebody in the room is offered before somebody outside. */
function useNames(room: Room): Pickable[] {
  const box = useBox(), people = useAll('person'), docs = live(useAll('doc')), rows = useAll('row').filter((one) => !one.bin), inside = [...people].filter((one) => one.id !== box.me && !one.left).sort((a, z) => Number(room.people.includes(z.id)) - Number(room.people.includes(a.id)))
  return [...inside.map((one) => ({ id: `person:${one.id}`, label: one.name, line: one.role, mark: <Who person={one} size={26} /> })), ...docs.filter((one) => one.title).map((one) => ({ id: `doc:${one.id}`, label: one.title, mark: <Glyph icon={one.icon} size={18} /> })), ...rows.map((one) => ({ id: `row:${one.id}`, label: rowName(box, one.id), line: box.one('table', one.table)?.name, mark: <Glyph icon={box.one('table', one.table)?.icon} or="Table2" size={18} /> }))]
}
export function Write({ room, under, edit, last, onEdit, onSent }: { room: Room; under?: string; /** What is being changed. */ edit: Message | null; /** What you said last here. */ last?: Message; onEdit: (message: Message | null) => void; onSent: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), names = useNames(room), input = useRef<HTMLTextAreaElement>(null), at = edit ? `${box.me}/edit/${edit.id}` : draftAt(box.me, room.id, under), kept = useDraft(at), draft = edit && !kept.at ? { ...namesOut(edit.words, nameOf(box)), files: edit.files, at: 0 } : kept
  const air = useLive(), tea = useTeaWords()
  const phone = usePhone(), delivery = useDelivery(), folded = !edit && draft.does === 'fold', direct = room.kind === 'direct'
  const does = !edit && isMake(draft.does) ? draft.does : undefined, w = useMakeWords(), [menu, setMenu] = useState(false), options = useMakes(edit || does || folded ? null : menu ? '' : (/^\/(\p{L}*)$/u.exec(draft.words)?.[1] ?? null))
  const makes: Pickable[] = menu && !edit && !does && !folded ? [
    { id: 'fold', label: delivery.fold, line: direct ? undefined : delivery.public, mark: <Mail aria-hidden="true" /> },
    ...options,
    ...(air.brew && room.kind === 'room' && people.get(box.me)?.access !== 'guest'
      ? [{ id: 'tea-round', label: tea.start, mark: <Kettle />, line: '' }] : []),
  ] : options
  const [caret, setCaret] = useState(0), [on, setOn] = useState(0), [shut, setShut] = useState(''), [over, setOver] = useState(false), ask = asked(draft.words, caret, Object.keys(draft.names)), offers = makes.length ? makes : ask && shut !== `${ask.from}` ? nearest(names, ask.query) : [], files = draft.files ?? [], label = does ? w[`${does}_`] : under ? t.answer : `${t.write} ${roomName(room, box.me, people)}`, deaf = draft.words.includes('@') ? outsideOf(box, room, namesIn(draft.words, draft.names, [...people.values()])) : []
  const reply = draft.replyTo ? {replyTo:draft.replyTo} : {}
  const uploaded = useSyncExternalStore(box.subscribe, () => files.every(id => !!box.one('file',id)))
  const ready = uploaded && (!!draft.words.trim() || files.length > 0)
  const clear = () => {
    keepDraft(at,null)
    for (const id of files) discardFile(box,at,id)
  }
  useAtEnd(input, edit?.id)
  const literal = useLiteralDates(does === 'task' ? draft.words : '', input)
  useWrites(under ? `write/${under}` : 'write', draft.words)
  const set = (part: Partial<typeof draft>) => keepDraft(at, { ...draft, ...part }), focus = (to?: number) => queueMicrotask(() => { const line = input.current; if (!line) return; line.focus(); if (to !== undefined) { line.setSelectionRange(to, to); setCaret(to) } })
  const pick = (one: Pickable) => {
    if (menu && one.id === 'tea-round') { setMenu(false); setOn(0); air.showTea('tray'); return }
    if ((one.id === 'fold' || isMake(one.id)) && makes.length) { set({ does: one.id, words: menu ? draft.words : '' }); setMenu(false); setOn(0); return focus() }
    if (!ask) return
    const before = `${draft.words.slice(0, ask.from)}@${one.label} `; set({ words: before + draft.words.slice(caret).replace(/^ /, ''), names: { ...draft.names, [one.label]: one.id } }); setOn(0); focus(before.length)
  }
  const send = (fold = folded) => {
    if (!ready || (kept.at && currentDraft(at) !== kept)) return
    const said = namesIn(draft.words.trim(), draft.names, [...people.values()])
    if (does) { const made = makeOf(box, room, does, does === 'task' ? draft.words : draft.words.trim(), said, literal.marks); if (!made) return; sayIn(box, room, made.words, under, files, { ...made, ...reply }) }
    else if (edit) { if (said || files.length) box.patch('message', edit.id, { words: said, files: files.length ? files : undefined, edited: Date.now() }); onEdit(null) } else sayIn(box, room, said, under, files, { ...reply, ...(draft.plain ? { plain: true } : {}), ...(fold ? { marks: { folded: [box.me] } } : {}) })
    clear(); onSent(); focus()
  }
  const who = [...Object.values(draft.names).filter((one) => one.startsWith('person:')).map((one) => one.slice(7)), ...(room.kind === 'direct' ? room.people : [])]
  const hold = (due: number, back?: string) => { if (!ready || edit || does) return; sayLater(box, room, due, namesIn(draft.words.trim(), draft.names, [...people.values()]), { under, files, back, ...reply }); clear(); onSent(); focus() }
  const asPage = () => { if (!ready) return; box.together(() => { const { carries } = pageOf(box, namesIn(draft.words.trim(), draft.names, [...people.values()])); sayIn(box, room, '', under, files, { carries,...reply }) }); clear(); onSent(); focus() }
  const leave = () => { clear(); onEdit(null); focus() }
  const take = (list: Iterable<File> | null | undefined) => {
    if (!box.source.keepFile) return toast({type:'error', title:t.off})
    const fresh: string[] = []
    for (const one of list ?? []) {
      if (one.size > 25 * 1024 * 1024) { toast({type:'error', title:one.name, description:t.big}); continue }
      fresh.push(stageFile(box,at,one,() => toast({type:'error',title:t.temporary})))
    }
    // Reserve the order synchronously. No asynchronous upload ever writes a caption.
    const latest = currentDraft(at) ?? draft
    if (fresh.length) keepDraft(at,{...latest,files:[...(latest.files ?? []),...fresh]})
  }
  const dropped = useEffectEvent(take)
  useEffect(() => {
    const room = input.current?.closest<HTMLElement>('.ws-room')
    if (!room) return
    const drag = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      setOver(event.type !== 'drop')
      if (event.type === 'drop') dropped(event.dataTransfer.files)
    }
    const leave = () => setOver(false)
    room.addEventListener('dragover',drag)
    room.addEventListener('dragleave',leave)
    room.addEventListener('drop',drag)
    return () => {
      room.removeEventListener('dragover',drag)
      room.removeEventListener('dragleave',leave)
      room.removeEventListener('drop',drag)
    }
  },[box.still])
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (offers.length) {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
      if (step) { event.preventDefault(); return setOn((on + step + offers.length) % offers.length) }
      if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); return pick(offers[Math.min(on, offers.length - 1)]!) }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!makes.length) return setShut(`${ask!.from}`); setMenu(false); return menu ? undefined : set({ words: '' }) }
    }
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() }
    else if ((does || folded) && (event.key === 'Escape' || (event.key === 'Backspace' && !draft.words))) { event.preventDefault(); event.stopPropagation(); set({ does: undefined }) }
    else if (event.key === 'Escape' && draft.replyTo) { event.preventDefault(); set({replyTo:undefined}) }
    else if (event.key === 'Escape' && edit) { event.preventDefault(); event.stopPropagation(); leave() }
    else if (event.key === 'ArrowUp' && !edit && !draft.words && last) { event.preventDefault(); onEdit(last) }
  }
  const moved = () => { const now = input.current?.selectionStart ?? 0; if (now !== caret) { setCaret(now); setOn(0) } }
  // Nobody writes in the past.
  if (box.still) return null
  return (
    <form className="ws-write" data-tall={draft.words.includes('\n') || draft.words.length > 96 ? 'all' : draft.words.length > 24 ? 'phone' : undefined} data-over={over || undefined} data-edit={edit ? '' : undefined} onSubmit={(event) => { event.preventDefault(); send() }}>
      {draft.replyTo && <Quote id={draft.replyTo} room={room.id} cancel={()=>{set({replyTo:undefined});focus()}}/>}
      {files.length > 0 && <Attachments key={at} at={at} files={files} remove={id => {
        discardFile(box,at,id)
        set({files:files.filter(one => one !== id)})
      }}/>}
      {edit ? <p>{t.changing}<button type="button" onClick={leave}><X aria-hidden="true" />{t.stop}</button></p> : null}
      <NotNow who={who} ready={ready && !edit && !does && !folded} onLater={hold} />
      {!edit && !does && isLong(draft.words) ? <p className="ws-write-off ws-write-long" role="status"><FileText aria-hidden="true" /><span>{t.long}</span><button type="button" onClick={asPage}>{t.page}</button></p> : null}
      {deaf.length ? <p className="ws-write-off" role="status"><UserX aria-hidden="true" /><span><b>{deaf.map((id) => called(people.get(id))).join(', ')}</b> {t.deaf}</span>{room.kind === 'room' ? <button type="button" onClick={() => { box.patch('room', room.id, { people: [...room.people, ...deaf] }); focus() }}>{t.let}</button> : null}</p> : null}
      <div>
        {offers.length ? <ul className="ws-offers" role="listbox" aria-label={t.mention}>{offers.map((one, n) => <li key={one.id} role="option" aria-selected={n === on} onPointerMove={() => { if (n !== on) setOn(n) }} onPointerDown={(event) => { event.preventDefault(); pick(one) }}>{one.mark}<b>{one.label}</b>{one.line ? <small>{one.line}</small> : null}</li>)}</ul> : null}
        {edit || does || draft.plain ? null : <LinkToSend text={draft.words} onDrop={() => { set({ plain: true }); focus() }} />}

        {folded ? <span className="ws-does"><Mail aria-hidden="true" />{delivery.fold}<button type="button" aria-label={w.stop} onClick={()=>{set({does:undefined});focus()}}><X aria-hidden="true"/></button></span> : does ? <DoesChip make={does} onStop={() => { set({ does: undefined }); focus() }} /> : edit ? null : <button type="button" className="ws-make" aria-label={w.make} title={`${w.make} (/)`} aria-expanded={makes.length > 0} onClick={() => { setMenu(!menu); setOn(0); focus() }}><Plus aria-hidden="true" /></button>}
        <button type="button" className="ws-write-at" aria-label={t.mention} title={t.mention} onClick={() => { const from = input.current?.selectionStart ?? draft.words.length, gap = from && !/\s$/.test(draft.words.slice(0, from)) ? ' ' : ''; set({ words: `${draft.words.slice(0, from)}${gap}@${draft.words.slice(from)}` }); setShut(''); focus(from + gap.length + 1) }}><AtSign aria-hidden="true" /></button>
        <label title={t.file}><Paperclip aria-hidden="true" /><input type="file" multiple className="sr-only" aria-label={t.file} onChange={(event) => { void take([...(event.target.files ?? [])]); event.target.value = '' }} /></label>
        {!edit && !does && <Tray send={(label,key)=>{sayIn(box,room,label,under,[],{marks:{[key]:[box.me]}}); onSent()}} />}
        <span className="ws-name ws-long" data-words={`${draft.words}\u200b`}><textarea ref={input} rows={1} value={draft.words} placeholder={over ? t.drop : phone && !does && !under ? t.short : label} aria-label={label} aria-expanded={offers.length > 0} role="combobox" aria-autocomplete="list" onChange={(event) => { const made = does || folded ? null : madeOf(event.target.value); setMenu(false); set(made ? { does: made.make, words: made.rest } : { words: event.target.value }); setCaret(event.target.selectionStart); setOn(0); if (!event.target.value.includes('@')) setShut('') }} onSelect={moved} onKeyDown={keys} onPaste={(event) => { const some = [...event.clipboardData.files]; if (some.length && !event.clipboardData.getData('text/plain')) { event.preventDefault(); void take(some) } }} /></span>
        {ready && !edit && !does && !folded ? <Pop label={t.later} align="end" side="top" className="ws-moments" trigger={<button type="button" className="ws-send-later" aria-label={t.later} title={t.later}><Clock aria-hidden="true" /></button>}>{(close) => <Moments who={who} onPick={(due, back) => { close(); hold(due, back) }} />}</Pop> : null}
        <SendChoice direct={direct} label={edit ? t.keep : t.send} ready={ready} canFold={ready && !edit && !does && !folded && !!draft.words.trim()} send={send} />
        {does ? <Becomes literal={literal} make={does} line={draft.words} said={namesIn(draft.words, draft.names, [...people.values()])} room={room} /> : null}
      </div>
    </form>
  )
}
