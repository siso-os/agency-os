// origin: siso build. Somebody would be woken: said before the telephone rings, with a message as the other way. It is asked once for each press.
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@siso-blocks/bos/ui'
import { MessageCircle, Moon, Phone } from 'lucide-react'
import { useBox } from '../base/box.ts'
import { go } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { askHour, hourOf, oursNow, useThere } from './there-says.ts'
import { useNightCalls } from './use-night.ts'
import './there.css'

const EN = 'your customer', VI = 'khách'
export default function Night() {
  const box = useBox(), t = useThere(), { asks, ring, leave } = useNightCalls(box)
  if (!asks) return null
  const { there, thread } = asks, who = thread?.who.name ?? (box.one('house', 'house')?.lang === 'vi' ? VI : EN), sure = there.night === 'all' && !there.ask
  return (
    <Dialog open onOpenChange={(open) => { if (!open) leave() }}>
      <DialogContent className="ws-night" showCloseButton={false}>
        <Moon aria-hidden="true" />
        <DialogTitle>{fill(sure ? t.night : t.perhaps, { who, c: hourOf(there.from) })}</DialogTitle>
        <DialogDescription>{sure ? fill(t.nightLine, { h: oursNow(box, Date.now()) }) : fill(t.perhapsLine, { a: hourOf(there.from), b: hourOf(there.to) })}</DialogDescription>
        <footer>
          {thread ? <Button autoFocus onClick={() => { askHour(box, thread, there); leave(); go('inbox', thread.id) }}><MessageCircle aria-hidden="true" />{there.ask ? t.ask : t.offer}</Button> : <Button autoFocus onClick={leave}>{t.wait}</Button>}
          <Button variant="outline" onClick={() => ring(asks)}><Phone aria-hidden="true" />{t.ring}</Button>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
