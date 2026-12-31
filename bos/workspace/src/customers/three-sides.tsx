// origin: siso build. Both debts of a set-off between three, each as it stands now and as it stands after.
import { ArrowRight } from 'lucide-react'
import { exact, fill } from '../till/said.ts'
import { useThreeT } from './tri-offset-say.ts'

export interface ThreeSide { name: string; cents: number }
export function ThreeSides({ from, into, sum, currency }: { from: ThreeSide; into: ThreeSide; /** What goes off each. */ sum: number; currency: string }) {
  const t = useThreeT(), side = (says: string, now: number) => <div key={says}><dt>{says}</dt><dd><span><small>{t.before}</small>{exact(now, currency)}</span><ArrowRight aria-hidden="true" /><strong><small>{t.after}</small>{exact(now - sum, currency)}</strong></dd></div>
  return <dl className="ws-three-sides" aria-live="polite">{side(fill(t.owesUs, { name: from.name }), from.cents)}{side(fill(t.weOwe, { name: into.name }), into.cents)}</dl>
}
