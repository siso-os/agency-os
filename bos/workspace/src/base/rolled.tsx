// origin: siso build. A figure that rolls to what it is now only when it is another than the one this person last saw here (./use-rolled.ts).
import { Live } from '@siso-blocks/bos/ui'
import { useSaw } from './use-rolled.ts'

/** `id` names the figure and what it is of (a sum of today is not the sum of yesterday). `say` writes it as the page does. */
export function Rolled({ id, value, say = String, className }: { id: string; value: number; say?: (value: number) => string; className?: string }) {
  const saw = useSaw(id, value)
  return <Live key={id} from={saw === undefined ? undefined : say(saw)} className={className}>{say(value)}</Live>
}
