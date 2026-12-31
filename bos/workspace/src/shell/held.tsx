// origin: siso build. The page alone, for when another app draws the menu and the bar round it (`../base/held.ts`). On a phone what was stepped into still
// has its way back, because that one belongs to the page.
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import './held.css'

export default function HeldFrame({ back, end, children }: { back?: { label: string; onBack: () => void }; /** What must be seen wherever one is: that something is not saved yet. */ end?: ReactNode; children: ReactNode }) {
  return (
    <div className="ws ws-within">
      {back ? <header className="ws-within-back"><button type="button" onClick={back.onBack}><ChevronLeft aria-hidden="true" />{back.label}</button></header> : null}
      <main className="ws-within-page bos-notch-page">{children}</main>
      {end ? <div className="ws-within-end">{end}</div> : null}
    </div>
  )
}
