// origin: siso build. A Drawer is drawn in the browser's top layer, so a toast is too: raised again with each new one, or the drawer would hide it.
import { useEffect, useRef } from 'react'

export function useOnTop(many: number, there: boolean) {
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const it = layer.current
    // Where there is no top layer it stands where it always stood.
    if (!it?.showPopover || !many) return
    if (it.matches(':popover-open')) it.hidePopover()
    it.showPopover()
  }, [many, there])
  return layer
}
