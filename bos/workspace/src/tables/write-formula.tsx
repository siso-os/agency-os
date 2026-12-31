// origin: siso build. Writing a formula: the names it may use are there to press, what it comes to is under it as it is typed, and
// when it cannot be read it says which word and what was probably meant.
import { useId, useRef, useState } from 'react'
import { Sigma } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Field, Table } from '../base/model.ts'
import { fold, words } from '../base/words.ts'
import { FUNCTIONS, faultOf, type Fault } from '../fields/formula.ts'
import { caretTo } from './use-today.ts'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { faultIn, namesFor, say } from '../fields/api.ts'

const useT = words(
  { above: 'Something is wrong in', nought: 'Divided by zero:', figure: 'Not a number:', label: 'Formula', start: 'Press a name below, or write {', from: 'From', does: 'What it can do', comes: 'on', nothing: 'comes to nothing', field: 'Nothing here is called', function: 'It cannot do', end: 'It stops too early', bracket: 'A bracket is missing at', extra: 'It does not expect', sign: 'It cannot read', few: 'Something is missing in', circle: 'It uses itself', meant: 'Did you mean' },
  { above: 'Có lỗi trong', nought: 'Chia cho số không:', figure: 'Không phải là số:', label: 'Công thức', start: 'Bấm một tên bên dưới, hoặc gõ {', from: 'Từ', does: 'Có thể làm gì', comes: 'ở', nothing: 'chưa ra kết quả', field: 'Không có gì tên là', function: 'Không làm được', end: 'Công thức chưa xong', bracket: 'Thiếu dấu ngoặc ở', extra: 'Thừa', sign: 'Không đọc được', few: 'Còn thiếu gì đó trong', circle: 'Nó dùng chính nó', meant: 'Có phải' },
)
export function WriteFormula({ table, field, onChange }: { table: Table; field: Field; onChange: (sum: string) => void }) {
  const box = useBox(), t = useT(), id = useId(), at = useRef<HTMLTextAreaElement>(null), text = field.sum ?? '', names = namesFor(box, table, field.id), row = useAll('row').find((one) => one.table === table.id && !one.bin), [group, setGroup] = useState('')
  const fault = text.trim() ? faultOf(text, names) : null, trial = { ...field, id: `${field.id} ${text}` }, result = !text.trim() || fault || !row ? '' : say(box, table, row, trial), stuck = result || fault || !row || !text.trim() ? undefined : faultIn(box, table, row, trial)
  /** What is being written after an open "{", so the list can follow. */
  const open = /\{([^{}]*)$/.exec(text.slice(0, at.current?.selectionStart ?? text.length))?.[1]
  const heads = [...new Set(names.filter((one) => one.includes('.')).map((one) => one.slice(0, one.indexOf('.'))))], shown = open ? names.filter((one) => fold(one).includes(fold(open))).slice(0, 12) : names.filter((one) => (group ? one.startsWith(`${group}.`) : !one.includes('.')))
  const insert = (piece: string, inside = 0) => {
    const area = at.current, from = (area?.selectionStart ?? text.length) - (open === undefined ? 0 : open.length + 1), until = area?.selectionEnd ?? text.length
    onChange(text.slice(0, from) + piece + text.slice(until))
    caretTo(area, from + piece.length - inside)
  }
  const fix = (one: Fault) => { if (one.near) onChange(one.why === 'field' && text.includes(`{${one.at}}`) ? text.replace(`{${one.at}}`, `{${one.near}}`) : text.replace(one.at, one.near)) }
  return (
    <div className="ws-formula">
      <label htmlFor={id} className="sr-only">{t.label}</label>
      <textarea ref={at} id={id} className="ws-box" rows={2} spellCheck={false} value={text} placeholder={t.start} aria-describedby={`${id}-says`} onChange={(event) => onChange(event.target.value)} />
      <p id={`${id}-says`} aria-live="polite" data-wrong={fault ? '' : undefined}>{fault ? <>{t[fault.why]}{fault.at && fault.why !== 'end' ? <> <b>{fault.at}</b></> : null}{fault.near ? <button type="button" onClick={() => fix(fault)}>{t.meant} {fault.near}?</button> : null}</> : text.trim() && row ? <><b>{result || (stuck ? `${t[stuck.why]} ${stuck.at}` : t.nothing)}</b>{result || stuck ? <> {t.comes} {rowName(box, row.id)}</> : null}</> : null}</p>
      {heads.length ? <div className="ws-formula-from" role="group" aria-label={t.from}><button type="button" aria-pressed={!group} onClick={() => setGroup('')}>{table.name}</button>{heads.map((one) => <button key={one} type="button" aria-pressed={group === one} onClick={() => setGroup(one)}>{one}</button>)}</div> : null}
      <div className="ws-formula-names">{shown.map((one) => { const own = table.fields.find((other) => other.name === one), Icon = own ? FIELD_ICON[own.type] : Sigma; return <button key={one} type="button" onClick={() => insert(`{${one}}`)}>{own ? <Icon aria-hidden="true" /> : null}{group ? one.slice(group.length + 1) : one}</button> })}</div>
      <details><summary>{t.does}</summary><ul>{Object.entries(FUNCTIONS).map(([name, one]) => <li key={name}><button type="button" onClick={() => insert(`${name}()`, one.least ? 1 : 0)}><code>{one.how}</code></button></li>)}</ul></details>
    </div>
  )
}
