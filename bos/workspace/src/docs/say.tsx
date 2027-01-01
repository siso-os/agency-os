// origin: siso build. Where a comment is written. It keeps what was begun, names people, pages and rows behind an "@", and says who will
// hear of it before it is sent.
import { useId } from 'react'
import { Check, SendHorizontal, X } from 'lucide-react'
import { Who } from '../agents/api.ts'
import { useBox, useHouse } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Person } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { words } from '../base/words.ts'
import { useSay, type Saying } from './use-say.ts'
import './say.css'

const useT = words(
  { send: 'Send', save: 'Save', stop: 'Leave it as it was', names: 'People, pages and rows', hear: '{names} will hear of this', none: 'Nobody is told yet. Type @ to name someone.', and: '{names} and {n} others' },
  { send: 'Gửi', save: 'Lưu', stop: 'Để như cũ', names: 'Người, trang và dòng', hear: '{names} sẽ nhận được tin', none: 'Chưa ai được báo. Gõ @ để nhắc tên một người.', and: '{names} và {n} người nữa' },
)

export function Say({ label, ...saying }: Saying & { label: string }) {
  const still = useBox().still, t = useT(), id = useId(), edits = !!saying.edit, does = edits ? t.save : t.send, { input, stop, words, said, to, offers, chosen, setMark, send, type, pick, keys, moved, leave } = useSay(saying), open = offers.length > 0
  if (still) return null
  return <form className="ws-tell" onSubmit={(event) => { event.preventDefault(); send() }}>
    <div>
      <span className="ws-name" data-words={`${words || label}\u200b`}><textarea ref={input} rows={1} value={words} placeholder={label} aria-label={label} role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls={open ? `${id}l` : undefined} aria-activedescendant={open ? `${id}${chosen}` : undefined} aria-describedby={said ? `${id}w` : undefined} onChange={(event) => type(event.target.value, event.target.selectionStart)} onSelect={moved} onKeyDown={keys} onBlur={leave} /></span>
      {edits ? <button type="button" data-quiet="" aria-label={t.stop} title={`${t.stop}  Esc`} onClick={stop}><X aria-hidden="true" /></button> : null}
      {said ? <button type="submit" aria-label={does} title={`${does}  Enter`}>{edits ? <Check aria-hidden="true" /> : <SendHorizontal aria-hidden="true" />}</button> : null}
    </div>
    {open ? <ul id={`${id}l`} role="listbox" aria-label={t.names}>{offers.map((one, n) => <li key={one.id} id={`${id}${n}`} role="option" aria-selected={n === chosen} onPointerMove={() => { if (n !== chosen) setMark(n) }} onPointerDown={(event) => { event.preventDefault(); pick(one) }}>
      {one.person ? <Who person={one.person} size={22} /> : <Glyph icon={one.icon} or={one.row ? 'Table2' : undefined} size={18} />}<b>{one.label}</b>{one.line ? <small>{one.line}</small> : null}
    </li>)}</ul> : null}
    {said && (!edits || to.length) ? <p id={`${id}w`} hidden={open}><Told to={to} /></p> : null}
  </form>
}
/** "Lina and Minh will hear of this", with their faces. */
function Told({ to }: { to: Person[] }) {
  const t = useT(), { lang } = useHouse(), many = to.length > 3
  if (!to.length) return t.none
  const names = to.slice(0, many ? 2 : 3).map((one) => called(one, lang))
  return <><span aria-hidden="true"><Faces ids={to.map((one) => one.id)} size={18} most={3} /></span><span>{t.hear.replace('{names}', many ? t.and.replace('{names}', names.join(', ')).replace('{n}', String(to.length - 2)) : new Intl.ListFormat(lang === 'vi' ? 'vi' : 'en-GB').format(names))}</span></>
}
