// uihub: siso:bos-record-grid
// Cell display and inline editor renderers shared by desktop RecordGrid cells and the phone row form.
import { useRef, useState, type ReactNode } from 'react'
import { useCaret } from './use-caret.ts'
import { Check, Link2, Lock } from 'lucide-react'
import { formatMoney, formatNumber, formatVnDate } from '@siso-blocks/ui'
import { Face } from '../art/index.ts'
import { cellValueToText, parseCellText } from './clipboard.ts'
import type { GridColumn, GridLinkValue, GridPerson } from './types.ts'

export function GridCellDisplay<T>({
  column,
  value,
  row,
  lockReason,
  onToggleBoolean,
  yesLabel,
  noLabel,
}: {
  column: GridColumn<T>
  value: unknown
  row: T
  lockReason: string | null
  onToggleBoolean?: (next: boolean) => void
  yesLabel: string
  noLabel: string
}): ReactNode {
  if (column.format) {
    return (
      <>
        <span className="bos-grid-cell-text">{column.format(value, row)}</span>
        {lockReason ? <Lock className="bos-grid-lock-ico" aria-hidden="true" /> : null}
      </>
    )
  }

  let body: ReactNode
  switch (column.type) {
    case 'boolean': {
      const checked = Boolean(value)
      body = (
        <button
          type="button"
          className="bos-grid-bool"
          role="checkbox"
          aria-checked={checked}
          aria-label={`${column.header}: ${checked ? yesLabel : noLabel}`}
          data-checked={checked}
          disabled={Boolean(lockReason)}
          onClick={(e) => {
            e.stopPropagation()
            onToggleBoolean?.(!checked)
          }}
        >
          {checked ? <Check aria-hidden="true" /> : null}
        </button>
      )
      return body
    }
    case 'choice': {
      const opt = column.options?.find((o) => o.value === value)
      body = opt ? (
        <span className="bos-grid-pill" data-tone={opt.tone ?? 'neutral'}>{opt.label}</span>
      ) : value != null && value !== '' ? (
        <span className="bos-grid-pill">{String(value)}</span>
      ) : (
        <span className="bos-grid-cell-text">—</span>
      )
      break
    }
    case 'multiChoice': {
      const arr = Array.isArray(value) ? value : []
      body = arr.length ? (
        <span className="bos-grid-pills">
          {arr.slice(0, 3).map((v) => {
            const opt = column.options?.find((o) => o.value === v)
            return (
              <span key={String(v)} className="bos-grid-pill" data-tone={opt?.tone ?? 'neutral'}>
                {opt?.label ?? String(v)}
              </span>
            )
          })}
          {arr.length > 3 ? <span className="bos-grid-pill">+{arr.length - 3}</span> : null}
        </span>
      ) : (
        <span className="bos-grid-cell-text">—</span>
      )
      break
    }
    case 'person': {
      const person = value as GridPerson | null | undefined
      body = person && typeof person === 'object' ? (
        <span className="bos-grid-person">
          <Face name={person.name} src={person.src} size={24} />
          <span className="bos-grid-cell-text">{person.name}</span>
        </span>
      ) : (
        <span className="bos-grid-cell-text">—</span>
      )
      break
    }
    case 'link': {
      const link = value as GridLinkValue | null | undefined
      if (link && typeof link === 'object') {
        body = link.href ? (
          <a
            className="bos-grid-link"
            href={link.href}
            onClick={(e) => {
              e.stopPropagation()
              if (column.onOpenLink) {
                e.preventDefault()
                column.onOpenLink(link, row)
              }
            }}
          >
            <Link2 aria-hidden="true" />
            <span>{link.label}</span>
          </a>
        ) : (
          <button
            type="button"
            className="bos-grid-link"
            onClick={(e) => {
              e.stopPropagation()
              column.onOpenLink?.(link, row)
            }}
          >
            <Link2 aria-hidden="true" />
            <span>{link.label}</span>
          </button>
        )
      } else {
        body = <span className="bos-grid-cell-text">—</span>
      }
      break
    }
    case 'money':
      body = <span className="bos-grid-cell-text">{typeof value === 'number' ? formatMoney(value) : '—'}</span>
      break
    case 'number':
      body = <span className="bos-grid-cell-text">{typeof value === 'number' ? formatNumber(value) : '—'}</span>
      break
    case 'date':
      body = <span className="bos-grid-cell-text">{value ? formatVnDate(String(value)) : '—'}</span>
      break
    case 'calculated':
      body = (
        <span className="bos-grid-cell-text">
          {typeof value === 'number'
            ? (column.numeric ? formatMoney(value) : formatNumber(value))
            : value != null && value !== ''
              ? String(value)
              : '—'}
        </span>
      )
      break
    default:
      body = (
        <span className="bos-grid-cell-text">
          {value != null && value !== '' ? String(value) : column.placeholder ?? '—'}
        </span>
      )
  }

  return (
    <>
      {body}
      {lockReason ? <Lock className="bos-grid-lock-ico" aria-hidden="true" /> : null}
    </>
  )
}

export function GridInlineEditor<T>({
  column,
  initialValue,
  seed,
  replace,
  numeric,
  onCommit,
  onCancel,
  onCommitAndMove,
}: {
  column: GridColumn<T>
  initialValue: unknown
  seed: string | null
  replace: boolean
  numeric: boolean
  onCommit: (value: unknown) => void
  onCancel: () => void
  onCommitAndMove?: (value: unknown, move: 'tab' | 'shiftTab' | 'enter' | 'shiftEnter') => void
}) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const initialText = replace && seed != null ? seed : cellValueToText(initialValue, column)
  const [text, setText] = useState(initialText)
  const [multi, setMulti] = useState<string[]>(() => (Array.isArray(initialValue) ? [...initialValue] : []))

  useCaret(inputRef, replace)

  const commitText = (move?: 'tab' | 'shiftTab' | 'enter' | 'shiftEnter') => {
    const parsed = parseCellText(text, column)
    const nextVal = parsed.ok ? parsed.value : initialValue
    if (move && onCommitAndMove) onCommitAndMove(nextVal, move)
    else onCommit(nextVal)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onCancel()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      e.stopPropagation()
      commitText(e.shiftKey ? 'shiftTab' : 'tab')
    } else if (e.key === 'Enter' && (column.type !== 'longText' || e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      e.stopPropagation()
      commitText(e.shiftKey ? 'shiftEnter' : 'enter')
    } else {
      e.stopPropagation()
    }
  }

  if (column.type === 'choice') {
    const options = column.options ?? []
    return (
      <div className="bos-grid-editor-pop" role="listbox" aria-label={column.header}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="option"
            aria-selected={opt.value === initialValue}
            className="bos-grid-opt"
            data-active={opt.value === initialValue || undefined}
            onMouseDown={(e) => {
              e.preventDefault()
              onCommit(opt.value)
            }}
          >
            <span className="bos-grid-pill" data-tone={opt.tone ?? 'neutral'}>{opt.label}</span>
          </button>
        ))}
        <button
          type="button"
          className="bos-grid-opt"
          onMouseDown={(e) => {
            e.preventDefault()
            onCommit(null)
          }}
        >
          —
        </button>
      </div>
    )
  }

  if (column.type === 'multiChoice') {
    const options = column.options ?? []
    return (
      <div
        className="bos-grid-editor-pop"
        role="group"
        aria-label={column.header}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onCancel()
          } else if (e.key === 'Enter') {
            e.stopPropagation()
            onCommit(multi)
          }
        }}
      >
        {options.map((opt) => {
          const checked = multi.includes(opt.value)
          return (
            <label key={opt.value} className="bos-grid-opt">
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  setMulti((prev) =>
                    prev.includes(opt.value) ? prev.filter((v) => v !== opt.value) : [...prev, opt.value],
                  )
                }
              />
              <span className="bos-grid-pill" data-tone={opt.tone ?? 'neutral'}>{opt.label}</span>
            </label>
          )
        })}
        <button type="button" className="bos-grid-tool" onClick={() => onCommit(multi)}>
          OK
        </button>
      </div>
    )
  }

  if (column.type === 'person') {
    const people = column.people ?? []
    const currentId = (initialValue as GridPerson | null)?.id
    return (
      <div className="bos-grid-editor-pop" role="listbox" aria-label={column.header}>
        {people.map((person) => (
          <button
            key={person.id}
            type="button"
            role="option"
            aria-selected={person.id === currentId}
            className="bos-grid-opt"
            onMouseDown={(e) => {
              e.preventDefault()
              onCommit(person)
            }}
          >
            <Face name={person.name} src={person.src} size={22} />
            <span>{person.name}</span>
          </button>
        ))}
        <button
          type="button"
          className="bos-grid-opt"
          onMouseDown={(e) => {
            e.preventDefault()
            onCommit(null)
          }}
        >
          —
        </button>
      </div>
    )
  }

  if (column.type === 'link') {
    const links = column.links ?? []
    if (links.length > 0) {
      const currentId = (initialValue as GridLinkValue | null)?.id
      return (
        <div className="bos-grid-editor-pop" role="listbox" aria-label={column.header}>
          {links.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={item.id === currentId}
              className="bos-grid-opt"
              onMouseDown={(e) => {
                e.preventDefault()
                onCommit(item)
              }}
            >
              <Link2 size={13} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="bos-grid-opt"
            onMouseDown={(e) => {
              e.preventDefault()
              onCommit(null)
            }}
          >
            —
          </button>
        </div>
      )
    }
  }

  if (column.type === 'longText') {
    return (
      <textarea
        ref={(el) => { inputRef.current = el }}
        className="bos-grid-editor"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => commitText()}
        aria-label={column.header}
      />
    )
  }

  return (
    <input
      ref={(el) => { inputRef.current = el }}
      type={column.type === 'date' ? 'date' : 'text'}
      inputMode={column.type === 'number' || column.type === 'money' ? 'decimal' : undefined}
      className="bos-grid-editor"
      data-numeric={numeric || undefined}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => commitText()}
      aria-label={column.header}
    />
  )
}
