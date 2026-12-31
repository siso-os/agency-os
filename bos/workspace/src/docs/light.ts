import { offsets, type Passage } from './passages.ts'

// The editor owns its DOM. A temporary CSS highlight leaves the selection and undo stack alone.
export function illuminate(root: HTMLElement, { block, words }: Passage, literal = false) {
  const selector = '.bn-inline-content'
  const candidates = block ? root.querySelectorAll(`[data-id="${CSS.escape(block)}"] ${selector}`) : root.querySelectorAll(selector)
  const ranges: Range[] = []
  for (const line of candidates) {
    const text = line.textContent ?? ''
    const phrases = words.length > 1 && offsets(text, words.join(' ')) ? [words.join(' ')] : words
    for (const word of phrases) {
      const found = offsets(text, word, literal)
      if (!found) continue
      const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT), range = document.createRange()
      let base = 0
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const end = base + (node.textContent?.length ?? 0)
        if (base <= found.start && found.start < end) range.setStart(node, found.start - base)
        if (base < found.end && found.end <= end) { range.setEnd(node, found.end - base); ranges.push(range); break }
        base = end
      }
    }
    if (ranges.length) break
  }
  const first = ranges[0]
  if (!first) return false
  // On phones the comments cover the editor. Wait until its layout returns.
  // Tables above the target can also finish loading after the editor mounts.
  const position = () => {
    if (!root.isConnected || !root.clientHeight) return
    const frame = root.getBoundingClientRect()
    root.scrollTop += first.getBoundingClientRect().top - frame.top - frame.height * .4
  }
  const observer = new ResizeObserver(position)
  const stop = () => {
    observer.disconnect()
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) root.removeEventListener(event, stop)
  }
  observer.observe(root.querySelector('article') ?? root)
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) root.addEventListener(event, stop, { passive: true })
  window.setTimeout(stop, 1500)
  position()
  if (CSS.highlights) {
    const highlight = new Highlight(...ranges)
    CSS.highlights.set('docs-passage', highlight)
    window.setTimeout(() => { if (CSS.highlights.get('docs-passage') === highlight) CSS.highlights.delete('docs-passage') }, 3200)
  } else {
    const line = first.startContainer.parentElement?.closest(selector)
    line?.setAttribute('data-passage', '')
    window.setTimeout(() => line?.removeAttribute('data-passage'), 3200)
  }
  return true
}
