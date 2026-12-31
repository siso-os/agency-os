// origin: siso build. The buttons of one question, on a row or large beside the first of them. Answered, the one that was pressed keeps its place and its name and can
// be pressed no more, a ring empties in it, and the way back takes the place of the other: nothing jumps under the finger. Once it has left there is no way back, and none is shown. What stands on them is in ./spoken.ts,
// what a press does in ./answer.ts.
import type { MouseEvent } from 'react'
import { ArrowRight, Check, LoaderCircle, X } from 'lucide-react'
import { GraceRing } from '@siso-blocks/bos'
import { Button } from '@siso-blocks/bos/ui'
import type { Say } from '../answering.ts'
import type { Need } from '../needs.ts'
import { sends, takeIt } from './answer.ts'
import { useSpoken } from './spoken.ts'

const MARK = { yes: Check, no: X }
export function Says({ one, large, narrow, over, onSay }: { one: Need; large?: boolean; /** No room for a whole word. */ narrow?: boolean; /** Answered and gone: only its place is left. */ over?: boolean; onSay: (say: Say) => boolean }) {
  const { lang, said, is, left, press, way, undo, back, verb, full } = useSpoken(one, { large, narrow, over }), size = large ? undefined : ('sm' as const)
  const once = (does: () => unknown) => (event: MouseEvent<HTMLElement>) => { if (event.detail < 2) does() }
  const button = (say: Say) => {
    const Mark = MARK[say]
    if (large && !said && say === 'yes' && sends(one)) {
      const label = (lang === 'vi' ? 'Giữ để ' : 'Hold to ') + verb(say).toLocaleLowerCase(lang)
      return <Button key={say} data-say={say} aria-label={full(label)} hold={full(verb(say)) + '?'} act={() => onSay(say)}>{label}</Button>
    }
    if (!said) return one[say] ? <Button key={say} size={size} variant={say === 'no' ? 'ghost' : large ? undefined : 'outline'} data-say={say} aria-keyshortcuts={large ? undefined : say === 'yes' ? 'Y' : 'N'} aria-label={full(verb(say))} onClick={once(() => onSay(say))}>{one[say].now ? null : <Mark aria-hidden="true" />}<span>{verb(say)}</span></Button> : null
    if (said === say) return <Button key={say} size={size} variant="outline" data-say={say} aria-disabled="true">{left ? <LoaderCircle className="ws-turns" aria-hidden="true" /> : is === 'goes' ? <GraceRing size={14} /> : is === 'done' ? <Mark aria-hidden="true" /> : null}<span>{verb(say)}</span></Button>
    return is === 'goes' && !left ? <Button key={say} size={size} variant="ghost" data-undo="" aria-label={back} onClick={once(() => takeIt(one.id))}>{undo}</Button> : null
  }
  if (large && said === 'yes' && is === 'goes' && sends(one)) return <Button busy>{verb(said)}</Button>
  if (over && !said) return null
  return <span className="ws-needrow-says" lang={lang}>{said || press ? [button('no'), button('yes')] : <Button size={size} variant={large ? undefined : 'outline'} render={<a href={one.href} aria-label={full(way)} />} nativeButton={false}>{way}{large ? <ArrowRight aria-hidden="true" /> : null}</Button>}</span>
}
