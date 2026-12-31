// uihub: arc:combobox
// The kit's SearchSelect and CommandPalette with the best answer first. The kit's own keep the rows that hold the words, in
// the order the list came in; here the list is put in order of fit as the person types (./rank.ts), so Enter takes the one
// meant. Enter while a Vietnamese word is still being put together no longer takes a row, and a row found by a code that is
// not on it says which code ("893…").
import { useMemo, useState, type ComponentProps } from 'react'
import { CommandPalette as KitPalette, SearchSelect as KitSelect, fold, type CommandPaletteProps, type SearchSelectOption, type SearchSelectProps } from './kit.ts'
import { best, bestGroups } from './rank.ts'

const read = (o: SearchSelectOption) => ({ label: o.label, codes: [o.value, o.hint, ...(o.keywords ?? [])] })

export function SearchSelect({ options, onQueryChange, onValueChange, ...rest }: SearchSelectProps) {
  const [query, setQuery] = useState('')
  const sorted = useMemo(() => {
    const q = fold(query).trim()
    if (!q) return options
    return best(query, options, read).map((o) => {
      if (fold(`${o.label} ${o.hint ?? ''}`).includes(q.split(/\s+/)[0] ?? '')) return o
      const by = o.keywords?.find((k) => fold(k).includes(q))
      return by ? { ...o, hint: o.hint ? `${o.hint} · ${by}` : by } : o
    })
  }, [options, query])
  // The kit filters by the same words (every word somewhere in the row), so the two lists hold the same rows. What is typed
  // is told by the kit's field together with its own change: a listener that heard it earlier drew the field again with the
  // old words in it, and the letter was lost.
  return (
    <KitSelect
      {...rest}
      options={sorted}
      onQueryChange={(q) => { setQuery(q); onQueryChange?.(q) }}
      onValueChange={(value, option) => onValueChange?.(value, option && (options.find((o) => o.value === option.value) ?? option))}
    />
  )
}

export function CommandPalette({ items, onQueryChange, ...rest }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  // `given`: whoever asks has put them in order already.
  const sorted = useMemo(() => (query.trim() && !rest.given ? bestGroups(query, items, (i) => ({ label: i.label, codes: i.keywords, more: [i.description, i.group] })) : items), [items, query, rest.given])
  return <KitPalette {...rest as ComponentProps<typeof KitPalette>} items={sorted} onQueryChange={(q) => { setQuery(q); onQueryChange?.(q) }} />
}
