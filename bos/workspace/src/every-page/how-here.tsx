// origin: siso build. How a page is used, shown on the page itself: the light goes from button to button as the steps are read.
// It finds them by the very words of the guide, so it is never out of date; a step whose button is not here just now stands in the middle.
import { useEffect, useMemo } from 'react'
import { Tour } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { namedAt } from '../base/pressed-at.ts'
import { useGuide } from './guides.ts'
import { howOver, namesIn, useHow } from './how.ts'
import '../tour/tour.css'

const page = () => document.querySelector<HTMLElement>('.ws')
export default function HowHere({ at, label }: { at: string; label: string }) {
  const id = useHow(), lang = useHouse().lang === 'vi' ? 'vi' : 'en', guide = useGuide(at, lang, id === at)
  // Another page was opened: its steps are its own.
  useEffect(() => { if (id !== at) howOver() }, [id, at])
  const steps = useMemo(() => guide?.steps.map((body) => { const names = namesIn(body), find = () => { const root = page(); return root ? namedAt(root, names) : undefined }; return { title: label, body, ...(find() ? { element: () => find() ?? document.body } : {}) } }), [guide, label])
  // What was pressed to begin it may be gone, as Ask is: the keyboard goes on where it can be asked for again.
  const over = () => { howOver(); if (document.activeElement === document.body) document.querySelector<HTMLElement>('.ws-every-show, .ws-ask')?.focus({ preventScroll: true }) }
  return id === at && steps ? <Tour open steps={steps} onOpenChange={(open) => { if (!open) over() }} /> : null
}
