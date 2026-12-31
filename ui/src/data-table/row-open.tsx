// origin: siso build, the DataTable open look for a table drawn by hand
// The row's open button for a hand-built <table> (the DataTable `onOpen` look, kit-dt-open): the first cell's text
// becomes a real button, so the row opens by mouse, Enter or Space and a screen reader hears "button". No click
// handler on the <tr> (docs/KIT.md rule 1: the row's button opens it).
import type { ReactNode } from 'react'
import './data-table.css'

export function RowOpen({ onOpen, label, children }: { onOpen: () => void; label?: string; children: ReactNode }) {
  return <button type="button" className="kit-dt-open" aria-label={label} onClick={onOpen}>{children}</button>
}
