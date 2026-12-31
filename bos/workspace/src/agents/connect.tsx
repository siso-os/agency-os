// origin: siso build. The way in for an agent from outside: make it a key, paste one line, and it works here as this agent, within its
// limits. The key is shown once. Without a server there is nobody to knock at, and it says so.
import { useState } from 'react'
import { Check, ClipboardCopy, KeyRound, Plug, Plus, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import type { AgentKey, Person } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { when, words } from '../base/words.ts'
import { WHERES, lineFor, type Where } from './lines.ts'
import { useKeys } from './use-keys.ts'

const useT = words(
  { title: 'Its way in', none: 'No key yet. With one, an agent on any machine works here as {name}, within these limits.', make: 'Make a key', where: 'Where will it be used?', hint: 'Laptop, server, Claude…', used: 'last used {when}', never: 'not used yet', end: 'End this key', ended: 'The key no longer opens anything', once: 'Copy it now: the key is shown only this once.', copy: 'Copy', copied: 'Copied', which: 'Which agent', shut: 'I have it', here: 'This one lives in your browser only. Run it with npm start and your own agents come in here, each with its own key.' },
  { title: 'Cách vào', none: 'Chưa có khoá. Khi có khoá, trợ lý trên bất kỳ máy nào cũng làm việc ở đây với tên {name}, trong các giới hạn này.', make: 'Tạo khoá', where: 'Khoá dùng ở đâu?', hint: 'Máy tính, máy chủ, Claude…', used: 'dùng lần cuối {when}', never: 'chưa dùng', end: 'Huỷ khoá này', ended: 'Khoá này không còn mở được gì', once: 'Hãy chép ngay: khoá chỉ hiện một lần này.', copy: 'Chép', copied: 'Đã chép', which: 'Trợ lý nào', shut: 'Tôi đã chép', here: 'Bản này chỉ nằm trong trình duyệt của bạn. Hãy chạy bằng npm start, rồi trợ lý của bạn sẽ vào đây, mỗi trợ lý một khoá riêng.' },
)
/** The key itself, and the line for each kind of agent. */
function Shown({ made, onDone }: { made: AgentKey & { key: string }; onDone: () => void }) {
  const t = useT(), house = useHouse(), [where, setWhere] = useState<Where>('claude'), [copied, setCopied] = useState(''), line = lineFor(where, { name: house.name, at: location.origin, key: made.key })
  return (
    <div className="ws-connect">
      <div role="radiogroup" aria-label={t.which}>{(Object.keys(WHERES) as Where[]).map((one) => <button key={one} type="button" role="radio" aria-checked={one === where} onClick={() => setWhere(one)}>{WHERES[one]}</button>)}</div>
      <pre>{line}</pre>
      <footer><small>{t.once}</small><Button size="sm" onClick={() => void navigator.clipboard.writeText(line).then(() => setCopied(line), () => {})}>{copied === line ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{copied === line ? t.copied : t.copy}</Button><button type="button" className="ws-quiet" onClick={onDone}>{t.shut}</button></footer>
    </div>
  )
}
export function Connect({ agent }: { agent: Person }) {
  const { source } = useBox(), t = useT(), owner = useMe().access === 'owner', { toast } = useToast(), { keys, read } = useKeys(agent.id, owner), [made, setMade] = useState<(AgentKey & { key: string }) | null>(null)
  if (!owner) return null
  const make = async (name: string) => { try { setMade(await source.keys!.make(agent.id, name)); read() } catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } }
  const end = async (id: string) => { try { await source.keys!.end(id); toast({ title: t.ended }); read() } catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } }
  return (
    <section className="ws-keys">
      <h2>{t.title}{source.keys && !made ? <Pop label={t.make} align="end" trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.make}</button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); void make(String(new FormData(event.currentTarget).get('name') ?? '').trim()); close() }}><input autoFocus name="name" className="ws-box" placeholder={t.hint} aria-label={t.where} maxLength={60} /><footer><Button type="submit" size="sm"><KeyRound aria-hidden="true" />{t.make}</Button></footer></form>}</Pop> : null}</h2>
      {made ? <Shown made={made} onDone={() => setMade(null)} /> : null}
      {!source.keys ? <p><Plug aria-hidden="true" />{t.here}</p> : keys?.length ? <ul>{keys.map((one) => <li key={one.id}><KeyRound aria-hidden="true" /><span><b>{one.name || `…${one.end}`}</b><small>{one.used ? t.used.replace('{when}', when(one.used)) : t.never}</small></span><button type="button" aria-label={`${t.end}: ${one.name || one.end}`} title={t.end} onClick={() => void end(one.id)}><X aria-hidden="true" /></button></li>)}</ul> : made || !keys ? null : <p>{t.none.replace('{name}', agent.name)}</p>}
    </section>
  )
}
