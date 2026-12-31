// origin: siso build. Whether the queue and what is picked in it stand side by side.
import { useSyncExternalStore } from 'react'

const wide = typeof matchMedia === 'undefined' ? undefined : matchMedia('(min-width: 1000px)')
export const useWide = () => useSyncExternalStore((told) => { wide?.addEventListener('change', told); return () => wide?.removeEventListener('change', told) }, () => !!wide?.matches, () => false)
