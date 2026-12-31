import { useLayoutEffect, type RefObject } from "react"

/** Holds an auto-growing textarea at no less than the height it has while empty (its placeholder's lines). */
export function useHoldEmptyHeight(el: RefObject<HTMLTextAreaElement | null>) {
  useLayoutEffect(() => {
    const box = el.current
    if (!box || typeof ResizeObserver === "undefined") return
    let width = -1
    const hold = () => {
      const w = box.clientWidth
      if (box.value || w === width) return
      width = w
      box.style.minHeight = ""
      const h = box.offsetHeight
      if (h > 0) box.style.minHeight = `${h}px`
    }
    hold()
    const ro = new ResizeObserver(hold)
    ro.observe(box)
    return () => ro.disconnect()
  }, [el])
}
