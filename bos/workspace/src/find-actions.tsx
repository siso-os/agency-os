// uihub: arc:command-palette
// Keep the search mounted underneath its pickers. The record owns the choices and the edit.
import { useRef, useState } from 'react'
import { useAfter, useListen } from '@siso-blocks/bos'
import { Button, CommandPalette, DateBox, useToast, type CommandAction, type CommandItem } from '@siso-blocks/bos/ui'
import { ArrowLeft, ChevronRight, Circle, Ellipsis } from 'lucide-react'
import { Faces } from './base/parts.tsx'
import { fold, words } from './base/words.ts'
import type { FindAction, FindResult, Found } from './modules.tsx'

const useT = words(
  { actions: 'Actions', back: 'Back', save: 'Save', saving: 'Saving…', undo: 'Undo', offline: 'Offline', failed: 'Couldn’t complete this action', none: 'No matching actions', again: 'Try another word' },
  { actions: 'Thao tác', back: 'Quay lại', save: 'Lưu', saving: 'Đang lưu…', undo: 'Hoàn tác', offline: 'Ngoại tuyến', failed: 'Không thể thực hiện thao tác này', none: 'Không tìm thấy thao tác', again: 'Thử từ khác' },
)
interface Menu { target: string; actions: FindAction[]; parent?: FindAction }
export interface Match extends CommandItem { commands?: Found['actions'] }

export function useFindActions(offline: boolean, open: (href: string) => void, restore?: () => void) {
  const t = useT(), { toast } = useToast(), lock = useRef(false), [saving, setSaving] = useState(false)
  const [menu, setMenu] = useState<Menu>(), [result, setResult] = useState<FindResult>()
  const [away, setAway] = useState(() => navigator.onLine === false)
  useListen('offline', () => setAway(true))
  useListen('online', () => setAway(false))
  useAfter(result, 7000, () => setResult(undefined))
  const disabled = (one: FindAction) => !one.offline && (offline || away || navigator.onLine === false)
  async function run(action: FindAction, value?: string) {
    if (!action.run || lock.current) return
    setMenu(undefined)
    if (disabled(action)) return
    lock.current = true
    setSaving(true)
    try {
      const done = await action.run(value)
      setResult(done)
      if (done.open) {
        const before = location.hash, to = done.open
        open(to)
        if (restore) toast({ title: done.words, duration: 7000, action: { label: t.undo, onClick: () => {
          if (location.hash === to) { location.hash = before; restore() }
        } } })
      }
    } catch (error) { setResult({ words: error instanceof Error && error.name === 'Error' ? error.message : t.failed }) }
    finally { lock.current = false; setSaving(false) }
  }
  function actionsFor(item: Match): CommandAction[] {
    const actions = item.commands?.() ?? []
    if (!actions.length) return []
    const first = actions.find(one => one.primary)
    const more = { id: 'actions', label: t.actions, menu: true, icon: <Ellipsis aria-hidden="true" />, disabled: saving, run: () => setMenu({ target: item.label, actions }) }
    return first ? [{ id: first.id, label: first.label, yes: true, disabled: saving || disabled(first), run: () => void run(first) }, more] : [more]
  }
  const undo = result?.undo
  const said = saving || result || offline || away ? <span className="ws-find-done"><span>{saving ? t.saving : result?.words ?? t.offline}</span>
    {!saving && undo ? <button type="button" disabled={offline || away} onClick={() => void run({ id: 'undo', label: t.undo, run: async () => ({ words: await undo() }) })}>{t.undo}</button> : null}</span> : undefined
  const panel = menu && <ResultActionPicker menu={menu} offline={disabled} close={() => setMenu(undefined)} run={run} />
  return { actionsFor, panel, said }
}

function ResultActionPicker({ menu, offline, close, run }: { menu: Menu; offline: (one: FindAction) => boolean; close: () => void; run: (one: FindAction, value?: string) => void }) {
  const t = useT(), [child, setChild] = useState<Menu>(), [filter, setFilter] = useState('')
  const back = () => { if (child) { setChild(undefined); setFilter('') } else close() }
  const head = child?.parent, title = head?.label ?? t.actions, date = head?.date
  const goBack = <button className="ws-find-mic" type="button" aria-label={t.back} onClick={back}><ArrowLeft aria-hidden="true" /></button>
  const actions = (child ?? menu).actions.filter(one => fold(one.label).includes(fold(filter.trim())) && !offline(one))
  return <div className="ws-find-picker" onKeyDownCapture={event => {
    if (event.nativeEvent.isComposing) return
    // The open calendar shuts first.
    if (event.key === 'Escape' && (event.target as Element).closest('.kit-date[data-dropped], .kit-date-pop')) return
    if (event.key === 'Escape' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
      event.stopPropagation(); event.preventDefault(); if (!event.repeat) back()
    }
  }}>
    {head && date !== undefined ? <form className="ws-find-date" onSubmit={event => { event.preventDefault(); run(head, String(new FormData(event.currentTarget).get('date'))) }}>
      {goBack}<label>{title} · {menu.target}<DateBox autoFocus required name="date" clear={false} defaultValue={date} /></label><Button type="submit">{t.save}</Button>
    </form> : <CommandPalette key={head?.id ?? ''} sheet given autoFocus label={title} placeholder={title} query={filter} onQueryChange={setFilter} onClose={back} tools={goBack}
      emptyTitle={t.none} emptyHint={t.again} items={actions.map(one => ({ id: one.id, group: menu.target, label: one.label, description: one.detail, icon: one.who ? <Faces ids={[one.who]} size={24} /> : one.icon ? <one.icon /> : one.choices ? <ChevronRight /> : <Circle /> }))}
      onSelect={item => {
        const one = actions.find(each => each.id === item.id)
        if (!one) return
        if (one.choices || one.date !== undefined) { setChild({ target: menu.target, parent: one, actions: one.choices?.() ?? [] }); setFilter('') }
        else run(one)
      }} />}
  </div>
}
