// origin: siso build. Marks what stands in a box once the press that opened it is over: a browser puts its cursor there first.
import { useCallback, useEffect, useRef } from 'react'

export function useMarked(): (box: HTMLInputElement) => void {
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  return useCallback((box) => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => box.select()) }, [])
}
