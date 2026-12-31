// origin: siso build. Which microphone, when there is more than one.
import { Check } from 'lucide-react'
import type { Call } from './call.ts'
import { useMicrophones } from './use-why.ts'
import { useT } from './words.ts'

export function Microphones({ call, onPick }: { call: Call; onPick: () => void }) {
  const t = useT(), all = useMicrophones(call)
  return all.length > 1 ? <><h2>{t.which}</h2><ul>{all.map((one) => <li key={one.id}><button type="button" aria-pressed={one.on} onClick={() => { onPick(); void call.useMicrophone(one.id) }}><Check aria-hidden="true" data-on={one.on || undefined} /><span>{one.name}</span></button></li>)}</ul></> : null
}
