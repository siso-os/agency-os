// origin: own build. The button of the greeting's row that opens the panel beside the page (dress/studio.tsx).
import { SlidersHorizontal } from 'lucide-react'
import { words } from '../base/words.ts'
import './board.css'

const useT = words({ customize: 'Customize' }, { customize: 'Tùy chỉnh' })

export interface HomeBoardToggleProps {
  open: boolean
  onToggle: () => void
}

/** A quiet mark at the end of the greeting's row, never a pill: arranging a page is a rare act. Its word is there for who cannot see it and on rest. */
export function HomeBoardToggle({ open, onToggle }: HomeBoardToggleProps) {
  const t = useT()
  return (
    <button
      type="button"
      className="ws-hb-toggle"
      data-home-board-toggle=""
      aria-expanded={open}
      aria-controls="ws-dress"
      title={t.customize}
      onClick={onToggle}
    >
      <SlidersHorizontal aria-hidden="true" />
      <span className="sr-only">{t.customize}</span>
    </button>
  )
}
