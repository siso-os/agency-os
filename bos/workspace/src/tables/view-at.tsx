// origin: siso build. Which view of a table you are on. On a screen the views are tabs. On a phone they are one button that says
// the view, and one sheet with the others, the tables beside this one, a new view and this one's name (as Notion and Linear have it).
import { useState } from 'react'
import { CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Copy, Lock, PencilLine, Plus, Trash2 } from 'lucide-react'
import { Button, Switch } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Table, View } from '../base/model.ts'
import { Pop, PickList } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { viewsOf } from '../fields/api.ts'
import { VIEW_ICON, ViewKinds } from './menus.tsx'
import { useTableWords } from './table-words.ts'
import { useView } from './use-view.ts'
import { labels, staff, weeklyHref } from './weekly.ts'

function Rename({ table, view, onDone }: { table: Table; view: View; onDone: () => void }) {
  const t = useTableWords(), edit = useView(table, view)
  return (
    <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); edit.name(new FormData(event.currentTarget).get('name') as string); onDone() }}>
      <input autoFocus name="name" className="ws-box" defaultValue={view.name} aria-label={t.name} />
      {edit.loose ? <Switch label={t.own} checked={!!view.own} onCheckedChange={edit.keep} /> : null}
      <footer>
        <Button size="sm" type="submit">{t.rename}</Button>
        <button type="button" className="ws-quiet" onClick={() => { onDone(); edit.copy() }}><Copy aria-hidden="true" />{t.twin}</button>
        {edit.loose ? <button type="button" className="ws-quiet" data-danger="" onClick={() => { onDone(); edit.drop() }}><Trash2 aria-hidden="true" />{t.dropView}</button> : null}
      </footer>
    </form>
  )
}
export function ViewTab({ table, view, on }: { table: Table; view: View; on: boolean }) {
  const t = useTableWords(), Icon = VIEW_ICON[view.kind], link = <a href={to('tables', table.id, view.id)} aria-current={on ? 'page' : undefined}><Icon aria-hidden="true" />{view.name}{view.own ? <Lock className="ws-own" role="img" aria-label={t.own} /> : null}</a>
  if (!on) return link
  return <span data-on="">{link}<Pop label={t.rename} trigger={<button type="button" aria-label={`${t.rename}: ${view.name}`}><PencilLine aria-hidden="true" /></button>}>{(close) => <Rename table={table} view={view} onDone={close} />}</Pop></span>
}
/** `near`: the tables of the same set. `week`: this one has a page of its own for the week. */
export function ViewAt({ table, view, near, week }: { table: Table; view: View; near: Table[]; week?: boolean }) {
  const box = useBox(), me = useMe(), { lang } = useHouse(), t = useTableWords(), [at, turn] = useState<'new' | 'name'>(), Icon = VIEW_ICON[view.kind], others = near.filter((one) => one.id !== table.id)
  const items = [...viewsOf(table, box.me).map((one) => { const Mark = VIEW_ICON[one.kind]; return { id: `view ${one.id}`, label: one.name, line: one.own ? t.own : undefined, mark: <Mark aria-hidden="true" /> } }), ...(week && staff(me) ? [{ id: 'week', label: labels[lang].title, line: undefined, mark: <CalendarCheck aria-hidden="true" /> }] : [])]
  return (
    <Pop label={t.views} className="ws-set" onOpen={(on) => { if (!on) turn(undefined) }} trigger={<button type="button" className="ws-view-at" aria-label={`${t.views}: ${view.name}`}><Icon aria-hidden="true" /><span>{view.name}</span>{view.own ? <Lock className="ws-own" role="img" aria-label={t.own} /> : null}<ChevronDown aria-hidden="true" /></button>}>
      {(close) => (at ? <><button type="button" className="ws-set-back" onClick={() => turn(undefined)}><ChevronLeft aria-hidden="true" />{at === 'new' ? t.view : t.rename}</button>{at === 'new' ? <ViewKinds table={table} onMade={(made) => { close(); go('tables', table.id, made) }} /> : <Rename table={table} view={view} onDone={close} />}</> : <>
        <PickList label={t.views} find={false} chosen={[`view ${view.id}`]} items={items} onPick={(id) => { close(); if (id === 'week') location.hash = weeklyHref(); else go('tables', table.id, id.slice(5)) }} />
        <ul><li><button type="button" onClick={() => turn('new')}><Plus aria-hidden="true" /><span>{t.view}</span><ChevronRight aria-hidden="true" /></button></li><li><button type="button" onClick={() => turn('name')}><PencilLine aria-hidden="true" /><span>{t.edit.replace('{name}', view.name)}</span><ChevronRight aria-hidden="true" /></button></li></ul>
        {others.length ? <PickList label={table.set!} find={false} items={others.map((one) => ({ id: one.id, label: one.name, mark: <Glyph icon={one.icon} size={18} />, group: table.set }))} onPick={(id) => { close(); go('tables', id) }} /> : null}
      </>)}
    </Pop>
  )
}
