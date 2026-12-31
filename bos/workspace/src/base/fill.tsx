// origin: siso build. A sentence whose words are picked: an automation, and what needs a yes.
import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Pop, PickList, type Pickable } from './pop.tsx'

/** A word of the sentence that can be pressed. */
export function Fill({ said, label, items, chosen, onPick, children }: { said: ReactNode; label: string; items?: Pickable[]; chosen?: string[]; onPick?: (id: string) => void; children?: (close: () => void) => ReactNode }) {
  return <Pop label={label} trigger={<button type="button" className="ws-fill">{said}<ChevronDown aria-hidden="true" /></button>}>{(close) => (children ? children(close) : <PickList label={label} items={items!} chosen={chosen} find={items!.length > 7} onPick={(id) => { onPick!(id); close() }} />)}</Pop>
}
