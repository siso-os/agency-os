// origin: siso build. One way to pick one thing from a list, by how long the list is: up to SHORT choices are the kit's
// drop-down (Select: a real <select>, our list under it), more become the type-to-search box (SearchSelect: accents aside, every
// word, the best answer first). A list that grows (brands, suppliers, staff) turns into a search by itself, and a screen no
// longer has to decide. The value is the option's value as text; '' is "nothing picked" when `empty` says what to call it.
import { useId, type ReactNode } from 'react'
import { Select } from '@siso-blocks/ui'
import { SearchSelect } from '../../parts/search-best.tsx'
import { usePartT } from '../../parts/words.ts'
import './pick-one.css'

/** Up to this many choices the list is a plain select; more, the search box. */
export const SHORT = 6

export interface PickOption {
  value: string
  label: string
  /** Second line, searched too: a code, a phone number. In a plain select it follows the label in brackets. */
  hint?: string
  /** A heading the option sits under (a plain select draws it as a group; the search box adds it to the second line). */
  group?: string
  disabled?: boolean
  /** Extra words to find it by (not drawn). */
  keywords?: string[]
  /** Right-hand figure, not searched (stock, debt). */
  meta?: ReactNode
  /** What stands before the name in the list: a face or an icon, the address of a picture, or a colour. */
  mark?: ReactNode
  picture?: string
  tone?: string
}

export interface PickOneProps {
  /** What the field is, read aloud and shown above the box only when `showLabel`. */
  label: string
  showLabel?: boolean
  options: readonly PickOption[]
  value: string
  onChange: (value: string) => void
  /** Words for "nothing picked"; given, '' is a choice (the first row of a plain select, the clear button of the search). */
  empty?: string
  placeholder?: string
  disabled?: boolean
  loading?: boolean
  /** Where the field sits (width, margin): on the box that holds either half. Its look is the kit's, not the screen's. */
  className?: string
  /** Hold the plain select however many choices there are (a closed fixed list of a few states). */
  plain?: boolean
  id?: string
  /** The form name of the plain select (a form read by name). */
  name?: string
  /** Focus the plain select when it appears (a cell opened to edit). The search box opens when it is touched. */
  autoFocus?: boolean
  /** Rows drawn at once in the search box, the rest counted. */
  maxResults?: number
  /** A line pinned under the search box's list (a "+ New …" button). */
  footer?: ReactNode | ((query: string) => ReactNode)
  /** data-* marks for a screen's tests and scripts: on the plain select, and on the box that holds the search. */
  mark?: Record<`data-${string}`, string>
}

const withHint = (o: PickOption) => (o.hint ? `${o.label} (${o.hint})` : o.label)

export function PickOne(p: PickOneProps) {
  const { label, options, value, onChange, empty, disabled, className } = p
  const id = useId()
  const t = usePartT()
  const long = !p.plain && options.length > SHORT
  if (long) {
    const opts = options.map((o) => ({
      value: o.value, label: o.label, disabled: o.disabled, keywords: o.keywords, meta: o.meta, mark: o.mark, picture: o.picture, tone: o.tone,
      hint: [o.group, o.hint].filter(Boolean).join(' · ') || undefined,
    }))
    // A value the list does not hold (an old one) stays shown, so the box never lies about what is kept.
    if (value && !opts.some((o) => o.value === value)) opts.unshift({ value, label: value, disabled: undefined, keywords: undefined, meta: undefined, mark: undefined, picture: undefined, tone: undefined, hint: undefined })
    return (
      <div className={['ds-pick-one', className].filter(Boolean).join(' ')} data-pick-one="search" data-value={value} {...p.mark}>
        <SearchSelect
          id={p.id ?? id} label={label} hideLabel={!p.showLabel} options={opts} value={value || null} disabled={disabled} loading={p.loading}
          placeholder={p.placeholder ?? empty ?? t('pickOne.type')} maxResults={p.maxResults}
          onValueChange={(v) => onChange(v ?? '')}
        />
      </div>
    )
  }
  const groups = [...new Set(options.map((o) => o.group).filter((g): g is string => !!g))]
  const row = (o: PickOption) => <option key={o.value} value={o.value} disabled={o.disabled}>{withHint(o)}</option>
  const known = !value || options.some((o) => o.value === value)
  // What drops down: the same choices in the same order, each with its face and its second line.
  const rows: PickOption[] = [...(empty !== undefined || !known ? [{ value: '', label: empty ?? ' ' }] : []), ...(known ? [] : [{ value, label: value }]), ...options.filter((o) => !o.group), ...groups.flatMap((g) => options.filter((o) => o.group === g))]
  const select = (
    <Select id={p.id ?? id} name={p.name} className="ds-native" options={rows} value={value} disabled={disabled || p.loading}
      aria-busy={p.loading || undefined} data-pick-one="select" data-value={value} autoFocus={p.autoFocus} {...p.mark} onChange={(e) => onChange(e.target.value)}>
      {empty !== undefined || !known ? <option value="">{empty ?? ''}</option> : null}
      {!known ? <option value={value}>{value}</option> : null}
      {options.filter((o) => !o.group).map(row)}
      {groups.map((g) => <optgroup key={g} label={g}>{options.filter((o) => o.group === g).map(row)}</optgroup>)}
    </Select>
  )
  return <div className={['ds-pick-one', className].filter(Boolean).join(' ')} data-value={value}><label htmlFor={p.id ?? id} className={p.showLabel ? 'ds-label' : 'ds-sr'}>{label}</label>{select}</div>
}
