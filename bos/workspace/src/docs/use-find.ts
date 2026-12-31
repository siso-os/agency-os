// origin: siso build. The places found in a page, lit where they stand without touching the page, and the one that is next brought into view.
import { useEffect } from 'react'
import type { Spot } from './swap.ts'

/** From the first letter to the last, counted as swap.ts counts them: a mention is one. */
function rangeOf(root: HTMLElement, { block, from, to }: Spot): Range | null {
  const line = root.querySelector(`[data-id="${CSS.escape(block)}"] .bn-inline-content`), range = document.createRange()
  if (!line) return null
  let at = 0, began = false, ended = false
  const walk = (node: Node) => {
    if (ended) return
    if (node instanceof HTMLElement && node.dataset.inlineContentType === 'mention') { if (!began && at >= from) { range.setStartBefore(node); began = true } at += 1; if (began && at >= to) { range.setEndAfter(node); ended = true } return }
    if (node.nodeType !== Node.TEXT_NODE) { node.childNodes.forEach(walk); return }
    let off = 0
    for (const letter of node.textContent ?? '') { if (!began && at >= from) { range.setStart(node, off); began = true } off += letter.length; at += 1; if (at >= to) { range.setEnd(node, off); ended = true; return } }
  }
  walk(line)
  return ended ? range : null
}
export function useLit(root: { current: HTMLElement | null }, all: Spot[], now: number) {
  useEffect(() => {
    const box = root.current
    if (!box || !CSS.highlights) return
    const ranges = all.map((one) => rangeOf(box, one)), here = ranges[now]
    CSS.highlights.set('ws-found', new Highlight(...ranges.filter((one): one is Range => !!one && one !== here)))
    if (here) { CSS.highlights.set('ws-found-now', new Highlight(here)); const { top, bottom } = here.getBoundingClientRect(), view = box.getBoundingClientRect(); if (top < view.top + 130 || bottom > view.bottom - 80) box.scrollBy({ top: top - view.top - view.height * .4 }) }
    return () => { CSS.highlights.delete('ws-found'); CSS.highlights.delete('ws-found-now') }
  }, [root, all, now])
}
