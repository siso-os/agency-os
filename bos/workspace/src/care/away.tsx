// origin: siso build. A hard line in a talk, folded away: nobody has to read a threat twice. It is kept as proof, and one press shows it.
import { useState, type ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { words } from '../base/words.ts'

const useT = words({ away: 'Put away for you, and kept', show: 'Show it' }, { away: 'Đã cất đi giúp bạn và giữ lại', show: 'Xem' })
export function Away({ on, children }: { on: boolean; children: ReactNode }) {
  const t = useT(), [open, setOpen] = useState(false)
  return !on || open ? children : <button type="button" className="ws-hushed" onClick={() => setOpen(true)}><ShieldCheck aria-hidden="true" /><span>{t.away}</span><b>{t.show}</b></button>
}
