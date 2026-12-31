// Selected records keep their own permissions and actions. Only the phone lends them its navigation row.
import { useState, type ReactNode } from 'react'
import { usePickedBar } from './use-picked.ts'
import { createPortal } from 'react-dom'
import { ListChecks, Ellipsis, X } from 'lucide-react'
import { usePhone } from './turn.ts'
import { words } from './words.ts'
import { Pop } from './pop.tsx'
import './picked.css'

const labels = words(
  { start: 'Select', stop: 'Cancel', picked: '{n} picked', clear: 'Clear selection', all: 'Select all', copy: 'Copy', links: 'Copy links', more: 'More actions', see: 'Review', copied: 'Copied', failed: 'Could not copy', shortcut: 'Use Alt and P for actions. Escape clears the selection.' },
  { start: 'Chọn', stop: 'Thôi', picked: 'Đã chọn {n}', clear: 'Bỏ chọn', all: 'Chọn tất cả', copy: 'Chép', links: 'Chép liên kết', more: 'Thao tác khác', see: 'Xem', copied: 'Đã chép', failed: 'Không chép được', shortcut: 'Nhấn Alt và P để thao tác. Escape để bỏ chọn.' },
)
type Row = { id: string; name: string; href: string }
type Selection = { selecting: boolean; keys: Set<string>; onChange: (next: Set<string>) => void; toggle: () => void }

export function usePicks(rows: Row[], selection?: Selection, first?: (rows: Row[], stop: () => void) => ReactNode) {
  const phone = usePhone(), t = labels(), [active, setActive] = useState(false), [own, change] = useState(new Set<string>())
  const { selecting, keys, onChange, toggle } = selection ?? { selecting: active, keys: own, onChange: change, toggle: () => { setActive(!active); change(new Set()) } }
  const chosen = rows.filter(row => keys.has(row.id)), on = selecting && phone
  const pick = (id: string) => { const next = new Set(keys); if (!next.delete(id)) next.add(id); onChange(next) }
  const clear = () => onChange(new Set())
  /** After something was done with them there is nothing left to pick. */
  const stop = () => { clear(); if (selecting) toggle() }
  const button = phone && rows.length ? <button type="button" className="ws-picking" aria-pressed={selecting} onClick={toggle}><ListChecks aria-hidden="true" />{selecting ? t.stop : t.start}</button> : null
  const bar = on ? <>
    <span className="sr-only" role="status">{chosen.length ? t.picked.replace('{n}', String(chosen.length)) : ''}</span>
    {chosen.length ? <Picked rows={chosen} clear={clear} all={rows.length > chosen.length ? () => onChange(new Set(rows.map(row => row.id))) : undefined}>{first?.(chosen, stop)}</Picked> : null}
  </> : null
  return { on, pick, button, bar, select: on ? { keys, onChange, label: t.start } : undefined }
}

function Picked({ rows, clear, all, children }: { rows: Row[]; clear: () => void; all?: () => void; children?: ReactNode }) {
  const t = labels(), { anchor, actions, target } = usePickedBar(clear)
  const [message, say] = useState(''), count = t.picked.replace('{n}', String(rows.length))
  const copy = async (links: boolean) => {
    try {
      await navigator.clipboard.writeText(rows.map(row => links ? new URL(row.href, location.href).href : row.name).join('\n'))
      say(t.copied)
    } catch { say(t.failed) }
  }
  const body = <div className="ws-picked" ref={actions} role="group" aria-label={count} aria-keyshortcuts="Alt+P Escape"
    onKeyDown={event => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key) || !event.currentTarget.contains(event.target as Node)) return
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], index = buttons.indexOf(event.target as HTMLButtonElement)
      event.preventDefault()
      buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
    }}>
    <b>{count}<span className="sr-only">. {t.shortcut}</span></b>
    {children}
    {children ? null : <Pop label={t.see} side="top" className="ws-picked-list" trigger={<button type="button">{t.see}</button>}>{close => rows.map(row => <a href={row.href} key={row.id} onClick={close}>{row.name}</a>)}</Pop>}
    {!children && <button type="button" onClick={() => void copy(false)}>{t.copy}</button>}
    <Pop label={t.more} side="top" className="ws-picked-list" trigger={<button type="button" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>{close => <>
      {all && <button type="button" onClick={() => { all(); close() }}>{t.all}</button>}
      {children && <button type="button" onClick={() => { void copy(false); close() }}>{t.copy}</button>}
      <button type="button" onClick={() => { void copy(true); close() }}>{t.links}</button>
    </>}</Pop>
    <button type="button" aria-label={t.clear} onClick={clear}><X aria-hidden="true" /></button>
    {message && <output onAnimationEnd={() => say('')}>{message}</output>}
  </div>
  return <><span hidden ref={anchor} />{target ? createPortal(body, target) : body}</>
}
