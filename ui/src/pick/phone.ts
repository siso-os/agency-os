// origin: siso build. Is this a phone's width? The pop-ups of the kit rise from the foot of the glass there.
import { useSyncExternalStore } from 'react'

const PHONE = '(max-width: 640px)'
const ask = () => (typeof window === 'undefined' ? undefined : window.matchMedia?.(PHONE))
const hear = (tell: () => void) => { const asked = ask(); asked?.addEventListener?.('change', tell); return () => asked?.removeEventListener?.('change', tell) }
export const isPhone = (): boolean => !!ask()?.matches
export const usePhoneWidth = (): boolean => useSyncExternalStore(hear, isPhone, () => false)
/** A field that takes the focus brings up a phone's keyboard, over the very list it is for. */
export const byFinger = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
