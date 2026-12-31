// uihub: arc:filter-toolbar (Toolbar: Arc's filter-toolbar layout, a siso build; SearchInput after arc:search-field)
// The one line above a list: search first, then filters (segments, a period, selects), then a gap, then the actions
// (house rule 15: fixed anchors; one primary action at the right). Controls sit on the line they control. It wraps on
// a phone: search takes the full first row. Press "/" anywhere on the page to jump to its search.
import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { Kbd } from '../kbd/kbd.tsx'
import { ToolRow } from './tool-row.tsx'
import './toolbar.css'
import { kitT, useKitT } from '../i18n/kit.ts'

export function Toolbar({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <ToolRow label={label} className={['kit-toolbar', className].filter(Boolean).join(' ')}>{children}</ToolRow>
}

/** Pushes what follows to the right edge. */
export function ToolbarSpacer() {
  return <span className="kit-toolbar-spacer" aria-hidden="true" />
}

export function SearchInput({ value, onValueChange, label = kitT('search.label'), placeholder = kitT('search.placeholder'), slashFocus = true, className, ...rest }: {
  value: string
  onValueChange: (value: string) => void
  label?: string
  placeholder?: string
  /** "/" focuses this field (one per page). */
  slashFocus?: boolean
  className?: string
} & Omit<ComponentPropsWithoutRef<'input'>, 'value' | 'onChange' | 'className'>) {
  const t = useKitT()
  const ref = useRef<HTMLInputElement>(null), fixed = rest.readOnly || rest.disabled
  useEffect(() => {
    if (!slashFocus) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      event.preventDefault()
      ref.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [slashFocus])
  return (
    <div className={['kit-search', className].filter(Boolean).join(' ')}>
      <Search className="kit-search-icon" size={16} strokeWidth={1.75} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        {...rest}
        onKeyDown={(event) => { rest.onKeyDown?.(event); if (event.key === 'Escape' && value && !fixed && !event.defaultPrevented) { event.preventDefault(); onValueChange('') } }}
      />
      {value && !fixed ? (
        <button type="button" className="kit-search-clear" aria-label={t('search.clear')} onClick={() => { onValueChange(''); ref.current?.focus() }}>
          <X size={14} aria-hidden="true" />
        </button>
      ) : (
        // The clear button's room, held while the field is empty: a field sized to its content (in a wrapping row of
        // filters) grew 43 px under the cursor when the X arrived with the first letter on a phone.
        <span className="kit-search-end" aria-hidden="true">{slashFocus ? <Kbd className="kit-search-kbd">/</Kbd> : null}</span>
      )}
    </div>
  )
}
