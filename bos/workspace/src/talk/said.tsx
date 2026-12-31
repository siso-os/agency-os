// origin: siso build. One message as it reads: people, pages and rows named in it are links that stay up to date, whatever it
// carries is a card under it, and it can become a page or a row.
import { SwipeRow } from '@siso-blocks/bos'
import { Quote } from './quote.tsx'
import { folded } from './note.ts'
import { Note } from './note.tsx'
import { Answers, Stack, MARKS, dip, Stuck, useBig } from '../stickers/door.ts'
import { useState, type ReactNode } from 'react'
import { AlarmClock, CornerUpLeft, Ellipsis, EyeOff, FilePlus2, Link2, Mail, PanelTop, Pencil, Pin, PinOff, Rows3, Trash2, Zap } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, ToolRow } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import type { Message, Person } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { Pop } from '../base/pop.tsx'
import { clock, count, fold, go, to, words } from '../base/words.ts'
import { through } from '../apps/names.ts'
import { Carried, Vote } from './cards.tsx'
import { Files } from './files.tsx'
import { WithLinks } from '../links/links.tsx'
import { Again, Remind } from './later.tsx'
import { Settled } from './settle.tsx'
import { blocksOf } from './words.ts'
import { Mention } from '../docs/mention.tsx'
import { makeDoc } from '../docs/pages.ts'
import { useHas } from '../modules.tsx'
import { write } from '../docs/door.ts'
import { makeRow } from '../fields/values.ts'
import { MakeTask, MessageTasks } from './message-task.tsx'
import { mayMakeTask } from './task-link.ts'
import { tasksTable } from '../mine/api.ts'

export { MARKS, MessageTasks }
/** The tools of a message stand on its top edge. For the one right under the head of the room that edge is covered: there they stand on its foot. */
const roomAbove = ({ currentTarget: one }: { currentTarget: HTMLElement }) => { const pane = one.closest('.ws-room-pane'); one.toggleAttribute('data-foot', !!pane && one.getBoundingClientRect().top - pane.getBoundingClientRect().top < 30) }
export type Mark = keyof typeof MARKS
const useT = words(
  { acts: 'What to do with this message', respond:'Reply', react: 'Answer with a mark', reply: 'Answer', more: 'More', page: 'Make it a page', row: 'Add it to', pin: 'Pin', unpin: 'Unpin', bin: 'Delete', edit: 'Change', unread: 'Not read from here', link: 'Copy the link', edited: 'changed', answers: 'answer|answers', agent: 'agent', rule: 'Said by an automation', yes: 'Yes', love: 'Love it', done: 'Done', seen: 'Seen', hooray: 'Hooray', laugh: 'Laugh', again: 'Remind me', card: 'Show the card', plain: 'Without the card' },
  { acts: 'Làm gì với tin này', respond:'Trả lời tin nhắn', react: 'Trả lời bằng dấu', reply: 'Trả lời', more: 'Thêm', page: 'Tạo thành trang', row: 'Thêm vào', pin: 'Ghim', unpin: 'Bỏ ghim', bin: 'Xoá', edit: 'Sửa', unread: 'Chưa đọc từ đây', link: 'Chép liên kết', edited: 'đã sửa', answers: 'câu trả lời', agent: 'trợ lý', rule: 'Do tự động hoá viết', yes: 'Đồng ý', love: 'Thích', done: 'Xong', seen: 'Đã xem', hooray: 'Hoan hô', laugh: 'Cười', again: 'Nhắc tôi', card: 'Hiện thẻ', plain: 'Bỏ thẻ' },
)
/** @[person:id], @Name, **bold**, `code` and addresses, inside plain words. */
function marked(text:string, ask?:string) {
  if (!ask) return text
  const line = text.normalize('NFC'), plain = fold(line), key = fold(ask), parts:ReactNode[] = []
  if (!key) return text
  let start = 0
  for (let n=plain.indexOf(key);n>=0;n=plain.indexOf(key,start)) {
    parts.push(line.slice(start,n),<mark key={n}>{line.slice(n,n+key.length)}</mark>)
    start=n+key.length
  }
  return [...parts,line.slice(start)]
}
export function rich(text: string, people: Person[], ask?:string): ReactNode[] {
  const names = people.map((one) => one.name).sort((a, z) => z.length - a.length).map((one) => one.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return text.split(new RegExp(`(@\\[\\w+:[^\\]]+\\]|@(?:${names || '\\0'})|\\*\\*[^*]+\\*\\*|\`[^\`]+\`|https?://\\S+)`)).map((part, n) => {
    const at = /^@\[(\w+):([^\]]+)\]$/.exec(part), named = part.startsWith('@') && people.find((one) => fold(one.name) === fold(part.slice(1)))
    if (at) return <Mention key={n} of={at[1]!} id={at[2]!} />
    if (named) return <Mention key={n} of="person" id={named.id} />
    if (part.startsWith('**') && part.length > 4) return <b key={n}>{marked(part.slice(2, -2),ask)}</b>
    if (part.startsWith('`') && part.length > 2) return <code key={n}>{marked(part.slice(1, -1),ask)}</code>
    return /^https?:/.test(part) ? <a key={n} href={part} target="_blank" rel="noreferrer">{marked(part.replace(/^https?:\/\/(www\.)?/, ''),ask)}</a> : marked(part,ask)
  })
}
/** A message as it was meant: lists, quotes and code stand as what they are, everything else as it was typed. */
export function Words({ text, people, after, ask }: { ask?:string; text: string; people: Person[]; after?: ReactNode }) {
  return <>{blocksOf(text).map(({ is, lines, from }, n, all) => {
    const end = n === all.length - 1 ? after : null
    if (is === 'code') return <pre key={n}>{marked(lines[0] ?? "",ask)}</pre>
    if (is === 'ul' || is === 'ol') { const rows = lines.map((line, k) => <li key={k}>{rich(line, people, ask)}{k === lines.length - 1 ? end : null}</li>); return is === 'ul' ? <ul key={n}>{rows}</ul> : <ol key={n} start={from}>{rows}</ol> }
    return is === 'quote' ? <blockquote key={n}>{rich(lines.join('\n'), people, ask)}{end}</blockquote> : <p key={n}>{rich(lines.join('\n'), people, ask)}{end}</p>
  })}</>
}
/** An automation wrote it. The mark opens that automation only where the page is on. */
function ByRule({ id, says }: { id: string; says: string }) {
  const mark = { className: 'ws-by-rule', 'aria-label': says, title: says, children: <Zap aria-hidden="true" /> }
  return useHas()('rules') ? <a {...mark} href={to('rules', id)} /> : <span {...mark} role="img" />
}
export function Said({ message, first, answers, onThread, onEdit, onUnread, lit, highlight, onReply }: { onReply?:()=>void; highlight?:string; message: Message; /** Starts a run by this person: shows their face and name. */ first: boolean; answers?: Message[]; onThread?: () => void; onEdit?: () => void; onUnread?: () => void; /** You came for this one. */ lit?: boolean }) {
  const box = useBox(), t = useT(), people = usePeople(), by = people.get(message.by), mine = message.by === box.me, [asked, setAsked] = useState(false)
  const [making, setMaking] = useState(false), tasks = mayMakeTask(box) && tasksTable(box.all('table'))
  const mark = (one: Mark) => { const now = message.marks[one] ?? [], next = now.includes(box.me) ? now.filter((id) => id !== box.me) : [...now, box.me]; box.patch('message', message.id, { marks: { ...message.marks, [one]: next } }) }
  const big = useBig(message)
  const said = <Words ask={highlight} text={message.words} people={[...people.values()]} after={message.edited ? <small> ({t.edited})</small> : null} />
  const plain = message.words.replace(/@\[(\w+):([^\]]+)\]/g, (_, of: string, id: string) => (of === 'person' ? people.get(id)?.name : of === 'row' ? rowName(box, id) : box.one('doc', id)?.title) ?? '').replace(/\*\*/g, '')
  const Tag = onReply ? 'div' : 'li'
  const body = (
    <Tag className="ws-msg" tabIndex={0} onPointerEnter={roomAbove} onFocus={roomAbove} onAnimationStart={dip} data-first={first || undefined} data-lit={lit || undefined} id={`m-${message.id}`}>
      {first ? <a href={hrefOf(box, { of: 'person', id: message.by })} tabIndex={-1} aria-hidden="true"><Who person={by} size={36} /></a> : <time aria-hidden="true">{clock(message.at).replace(/\s[AP]M$/, '')}</time>}
      <div>
        {first ? <header><b>{by?.name}</b>{by?.agent ? <em>{t.agent}</em> : message.app ? <em>{through(message.app, box.one('house', 'house')!.lang)}</em> : null}<time>{clock(message.at)}</time>{message.via ? <ByRule id={message.via} says={t.rule} /> : null}</header> : null}
        {message.replyTo && <Quote id={message.replyTo} room={message.room}/>}
        {!big && message.words ? folded(message) ? <Note message={message}>{said}</Note> : message.plain || !message.words.includes('://') ? said : <WithLinks text={message.words}>{said}</WithLinks> : null}
        <Stuck message={message} />
        {message.files?.length ? <Files ids={message.files} /> : null}
        {message.vote ? <Vote message={message} /> : null}
        {message.carries ? <Carried message={message} /> : null}
        <MessageTasks link={{ of: 'message', id: message.id }} open={making} close={() => setMaking(false)} />
        <Again message={message} />
        {Object.keys(MARKS).some(one => message.marks[one]?.length) ? <div className="ws-marks">{(Object.keys(MARKS) as Mark[]).map((one) => { const who = message.marks[one] ?? []; return who.length ? <button key={one} type="button" aria-pressed={who.includes(box.me)} title={who.map((id) => people.get(id)?.name).join(', ')} aria-label={`${t[one]}: ${who.length}`} onClick={() => mark(one)}><Stack name={one} who={who}/>{who.length}</button> : null })}</div> : null}
        {answers?.length ? <button type="button" className="ws-answers" onClick={onThread}><span className="ws-faces">{[...new Set(answers.map((one) => one.by))].slice(0, 3).map((id) => <Who key={id} person={people.get(id)} size={22} />)}</span>{count(answers.length, t.answers)}<time>{clock(answers.at(-1)!.at)}</time><Settled thread={message.id} /></button> : null}
      </div>
      {onReply && <button type="button" className="ws-inline-reply" onClick={onReply} title={t.respond} aria-label={t.respond}><CornerUpLeft/></button>}
      <ToolRow className="ws-msg-do" label={t.acts} data-kept={asked || undefined}>
        <Answers labels={t} mark={mark} />
        <Pop label={t.again} align="end" className="ws-moments" onOpen={setAsked} trigger={<button type="button" aria-label={t.again} title={t.again}><AlarmClock aria-hidden="true" /></button>}>{(close) => <Remind message={message} onDone={close} />}</Pop>
        {onThread ? <button type="button" aria-label={t.reply} onClick={onThread}><CornerUpLeft aria-hidden="true" /></button> : null}
        <DropdownMenu onOpenChange={setAsked}><DropdownMenuTrigger aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu">
          {onReply ? <DropdownMenuItem onClick={onReply}><CornerUpLeft />{t.respond}</DropdownMenuItem> : null}
          <MakeTask open={() => setMaking(true)} />
          <DropdownMenuItem onClick={() => { const doc = makeDoc(box, { title: plain.split(/[.\n]/)[0]!.slice(0, 70), icon: 'MessageCircle:info', body: write(plain) }); box.patch('message', message.id, { carries: { of: 'doc', id: doc.id } }); go('docs', doc.id) }}><FilePlus2 />{t.page}</DropdownMenuItem>
          {box.all('table').slice(0, 4).filter((table) => !tasks || table.id !== tasks.id).map((table) => <DropdownMenuItem key={table.id} onClick={() => { const row = makeRow(box, table, { [table.fields[0]!.id]: plain.slice(0, 90) }); box.patch('message', message.id, { carries: { of: 'row', id: row.id } }) }}><Rows3 />{t.row} {table.name}</DropdownMenuItem>)}
          <DropdownMenuItem onClick={() => box.patch('message', message.id, { pinned: !message.pinned })}>{message.pinned ? <PinOff /> : <Pin />}{message.pinned ? t.unpin : t.pin}</DropdownMenuItem>
          {onUnread && !mine ? <DropdownMenuItem onClick={onUnread}><Mail />{t.unread}</DropdownMenuItem> : null}
          {mine && message.words.includes('://') ? <DropdownMenuItem onClick={() => box.patch('message', message.id, { plain: message.plain ? undefined : true })}>{message.plain ? <PanelTop /> : <EyeOff />}{message.plain ? t.card : t.plain}</DropdownMenuItem> : null}
          <DropdownMenuItem onClick={() => void navigator.clipboard.writeText(`${location.href.split('#')[0]}${hrefOf(box, { of: 'room', id: message.room, at: message.id })}`)}><Link2 />{t.link}</DropdownMenuItem>
          {mine && onEdit ? <DropdownMenuItem onClick={onEdit}><Pencil />{t.edit}</DropdownMenuItem> : null}
          {mine ? <DropdownMenuItem variant="destructive" onClick={() => box.drop('message', message.id)}><Trash2 />{t.bin}</DropdownMenuItem> : null}
        </DropdownMenuContent></DropdownMenu>
      </ToolRow>
    </Tag>
  )
  return onReply ? <li className="ws-reply-row"><SwipeRow label={by?.name ?? t.respond} action={t.respond} leading touchOnly commitOnPull icon={<CornerUpLeft/>} onAction={onReply}>{body}</SwipeRow></li> : body
}
