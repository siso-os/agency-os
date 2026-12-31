// origin: siso build. Whom a new page is shown to first: people and roles, ticked in a list.
import { useState, type ReactElement } from 'react'
import { X } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { Marked } from '../base/marked.tsx'
import { Pop, PickList } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { firstWords, shownTo } from './first.ts'
import { ALWAYS } from './things.ts'
import './roles.css'

const useT = words(
  { who: 'Who sees it', roles: 'Roles', people: 'People', title: 'Shown to a few first', line: 'Try a page yourself, then with a few people. The others keep the page they know until you show it to everybody.', add: 'Try a page first', all: 'Show everybody' },
  { who: 'Ai xem', roles: 'Vai trò', people: 'Mọi người', title: 'Cho một vài người xem trước', line: 'Tự thử một trang, rồi thử với vài người. Những người khác vẫn dùng trang quen thuộc cho đến khi bạn cho mọi người xem.', add: 'Thử trước một trang', all: 'Cho mọi người xem' },
)
export function ShowTo({ id, trigger }: { id: string; trigger: ReactElement }) {
  const box = useBox(), t = useT(), { trial } = useHouse(), chosen = trial?.[id] ?? [], people = useAll('person').filter((one) => !one.left && !one.agent && !isOwner(one)), roles = useAll('role')
  return <Pop label={t.who} align="end" trigger={trigger}><PickList label={t.who} chosen={chosen} onPick={(one) => shownTo(box, id, chosen.includes(one) ? chosen.filter((each) => each !== one) : [...chosen, one])}
    items={[...roles.map((one) => ({ id: one.id, label: one.name, group: t.roles, mark: <Glyph icon={one.icon} size={20} /> })), ...people.map((one) => ({ id: one.id, label: one.name, line: one.role, group: roles.length ? t.people : undefined, mark: <Who person={one} size={26} /> }))]} /></Pop>
}
/** Under the blocks: which are tried first, with whom, and one more. */
export function Firsts({ modules }: { modules: Module[] }) {
  const box = useBox(), t = useT(), { lang, trial = {} } = useHouse(), [adds, setAdds] = useState(false), may = modules.filter((one) => !one.aside && !ALWAYS.has(one.id)), tried = may.filter((one) => trial[one.id])
  return <section className="ws-firsts"><h3>{t.title}</h3><p>{t.line}</p>
    {tried.length ? <ul>{tried.map((one) => { const { who, line } = firstWords(box, trial[one.id]!, lang); return <li key={one.id}><Marked id={one.mark ?? one.id} icon={one.icon} size={40} /><a href={to(one.id)}><b>{one.label}</b><small>{who}. {line}</small></a><ShowTo id={one.id} trigger={<button type="button" className="ws-quiet">{t.who}</button>} /><button type="button" className="ws-tool" aria-label={`${t.all}: ${one.label}`} title={t.all} onClick={() => shownTo(box, one.id, null)}><X aria-hidden="true" /></button></li> })}</ul> : null}
    <Pop label={t.add} open={adds} onOpen={setAdds} trigger={<button type="button" className="ws-do" data-quiet=""><span>{t.add}</span></button>}>{(close) => <PickList label={t.add} items={may.filter((one) => !trial[one.id]).map((one) => ({ id: one.id, label: one.label, mark: one.icon }))} onPick={(id) => { shownTo(box, id, []); close() }} />}</Pop>
  </section>
}
