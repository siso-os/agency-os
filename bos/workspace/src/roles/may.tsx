// origin: siso build. On its own page: everything somebody really may do, and which role gives it. Before their roles are changed it says what they gain and lose.
import { useMemo, useState } from 'react'
import { UserCog } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Person } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { useNames } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { canSay, rightsOf, turned, type Right, type Turn } from './really.ts'
import { fill, nameOf, rightSays, turnSays, useW } from './really-say.ts'
import { joined } from './say.ts'
import './may.css'
import { called } from '../base/called.ts'

/** What opens money stands first: that is what somebody comes here to look for. */
const FIRST = ['part bills', 'also bank', 'part wages', 'also costs'], rank = (one: Right) => { const at = FIRST.indexOf(one.id); return at < 0 ? (one.of === 'also' ? FIRST.length + 1 : FIRST.length) : at }
export default function May({ person }: { person: Person }) {
  const box = useBox(), w = useW(), me = useMe(), { lang } = useHouse(), name = useNames(), roles = useAll('role'), tables = useAll('table'), mine = me.id === person.id, first = called(person, box.one('house', 'house')?.lang), [open, setOpen] = useState(false), boss = isOwner(me), vi = lang === 'vi'
  useAll('person')
  const rights = useMemo(() => (canSay(box, me.id, person) ? rightsOf(box, person) : []), [box, me.id, person, roles, tables]), pages = new Map(rights.flatMap((one) => (one.of === 'page' && name(one.page) ? [[one.page, name(one.page)] as const] : [])))
  const has = roles.filter((one) => person.roles?.includes(one.id)), named = (ids: string[]) => joined(roles.filter((one) => ids.includes(one.id)).map((one) => one.name), vi)
  const does = rights.filter((one) => one.sees !== 'none' && one.of !== 'page').sort((a, z) => rank(a) - rank(z)), not = rights.filter((one) => one.sees === 'none').flatMap((one) => nameOf(box, one, lang, pages) ?? []), opened = rights.filter((one) => one.of === 'page' && one.sees !== 'none').flatMap((one) => nameOf(box, one, lang, pages) ?? [])
  const line = isOwner(person) ? w.owner : person.access === 'guest' ? w.guest : has.length ? `${fill(w.by, { roles: joined(has.map((one) => `“${one.name}”`), vi) })} ${w.line}` : `${w.none} ${w.line}`
  if (!canSay(box, me.id, person) && person.access !== 'guest') return <NotHere title={w.gone} why="locked" back={['people', person.id]} backLabel={person.name} />
  return (
    <div className="ws-sheet rm-page">
      <Bar title={mine ? w.mine : fill(w.title, { who: first })} say={w.turn} back={{ at: ['people', person.id], label: person.name }} act={boss && !isOwner(person) && person.access !== 'guest' ? { label: w.turn, icon: <UserCog aria-hidden="true" />, run: () => setOpen(true) } : undefined} />
      <p className="rm-line">{line}</p>
      {does.length && !isOwner(person) ? <>
        <ul className="rm-rights">{does.map((one) => <li key={one.id}><b>{nameOf(box, one, lang, pages)}</b><span>{rightSays(box, one, lang)}</span>{has.length > 1 && one.from.length ? <small>{named(one.from)}</small> : null}</li>)}{opened.length ? <li><b>{vi ? 'Các trang khác' : 'Other pages'}</b><span>{joined(opened, vi)}</span></li> : null}</ul>
        {not.length ? <section><h2>{mine ? w.notMine : w.not}</h2><p>{not.join(', ')}</p></section> : null}
      </> : null}
      <Drawer open={open} onClose={() => setOpen(false)} title={fill(w.of, { who: person.name })} closeLabel={w.close}>{open ? <TurnRoles person={person} onClose={() => setOpen(false)} /> : null}</Drawer>
    </div>
  )
}
/** Roles to tick, and under them at once what that would give and take. Nothing is written before it is said so. */
export function TurnRoles({ person, start, onClose }: { person: Person; /** What is ticked when it opens. */ start?: string[]; onClose: () => void }) {
  const box = useBox(), w = useW(), { toast } = useToast(), { lang } = useHouse(), name = useNames(), roles = [...useAll('role')].sort((a, z) => a.order - z.order), had = person.roles ?? [], [picked, setPicked] = useState(start ?? had)
  const { gains, loses } = useMemo(() => turned(box, person, picked), [box, person, picked]), moved = picked.length !== had.length || picked.some((id) => !had.includes(id)), pages = new Map([...gains, ...loses].flatMap(({ now }) => (now.of === 'page' && name(now.page) ? [[now.page, name(now.page)] as const] : [])))
  const save = () => { box.patch('person', person.id, { roles: picked.length ? picked : undefined }); onClose(); toast({ type: 'success', title: w.saved, action: { label: w.undo, onClick: () => { box.undo() } } }) }
  if (!roles.length) return <Nothing under scene="team-table" title={w.first}><a className="ws-do" href={to('settings', 'roles')}><span>{w.make}</span></a></Nothing>
  return <div className="rm-turn">
    <ul className="rm-roles">{roles.map((one) => <li key={one.id}><label><input type="checkbox" checked={picked.includes(one.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, one.id] : picked.filter((id) => id !== one.id))} /><Glyph icon={one.icon} size={20} /><b>{one.name}</b></label></li>)}</ul>
    <div aria-live="polite" className="rm-moves">{!moved ? <p>{w.pick}</p> : <>{picked.length ? null : <p>{w.noRole}</p>}{gains.length + loses.length ? <><Moves title={w.gains} tone="more" all={gains} pages={pages} lang={lang} /><Moves title={w.loses} tone="less" all={loses} pages={pages} lang={lang} /></> : <p>{w.same}</p>}</>}</div>
    <footer className="ds-foot" data-stick=""><Button variant="outline" onClick={onClose}>{w.cancel}</Button><Button disabled={!moved} onClick={save}>{w.save}</Button></footer>
  </div>
}
function Moves({ title, tone, all, pages, lang }: { title: string; tone: 'more' | 'less'; all: Turn[]; pages: ReadonlyMap<string, string>; lang: 'en' | 'vi' }) {
  const box = useBox(), w = useW(), some = all.flatMap((one) => { const name = nameOf(box, one.now, lang, pages); return name ? [{ ...one, name }] : [] }), whole = some.filter((one) => one.now.of !== 'also' && one.now.of !== 'page'), bare = some.filter((one) => one.now.of === 'also' || one.now.of === 'page').map((one) => one.name)
  if (!some.length) return null
  return <section data-tone={tone}><h3>{title}</h3><ul>{whole.map((one) => { const says = turnSays(box, one, lang); return <li key={one.id}><b>{one.name}</b><span>{says.now}</span><small>{fill(w.to, { was: says.was.charAt(0).toLowerCase() + says.was.slice(1) })}</small></li> })}{bare.length ? <li><b>{bare.join(', ')}</b></li> : null}</ul></section>
}
