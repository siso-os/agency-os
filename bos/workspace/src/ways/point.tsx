// origin: siso build. "Press here": the light round one button, and what to do beside it.
import { useCallback, useMemo } from 'react'
import { Tour, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { textOf } from '../docs/door.ts'
import { shownIt, useShown } from './pointed.ts'
import { usePoint } from './use-point.ts'
import '../tour/tour.css'

export default function Point() {
  const box = useBox(), { toast } = useToast(), shown = useShown(), words = useMemo(() => (shown ? textOf(shown.body, nameOf(box)).split('\n').slice(0, 4).join(' ') : ''), [box, shown])
  // No button to point at: the page is open all the same, and the steps are said beside it.
  const nothing = useCallback(() => { if (shown) toast({ title: shown.title, description: words, duration: 12_000 }); shownIt() }, [shown, toast, words]), element = usePoint(shown, nothing), steps = useMemo(() => (shown && element ? [{ element, title: shown.title, body: words }] : null), [element, shown, words])
  return steps ? <Tour open steps={steps} onOpenChange={(open) => { if (!open) shownIt() }} /> : null
}
