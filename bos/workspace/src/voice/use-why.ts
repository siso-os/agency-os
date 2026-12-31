// origin: siso build. Why a microphone, a camera or a screen could not be used: said for a while beside your face, then no more.
import { useCallback, useEffect, useState } from 'react'
import type { Call, Why } from './call.ts'

const SAYS = 9_000
export function useOwnWhy(call: Call): [Why | null, (why: Why | null) => void] {
  const [why, setWhy] = useState<Why | null>(null), own = call.why
  useEffect(() => { if (own) setWhy(own) }, [own])
  useEffect(() => { if (!why) return; const stop = setTimeout(() => setWhy(null), SAYS); return () => clearTimeout(stop) }, [why])
  return [why, useCallback((next: Why | null) => setWhy(next), [])]
}
/** The microphones of this computer, asked for when the list opens. */
export function useMicrophones(call: Call) {
  const [all, setAll] = useState<Awaited<ReturnType<Call['microphones']>>>([])
  useEffect(() => { let on = true; void call.microphones().then((some) => { if (on) setAll(some) }); return () => { on = false } }, [call])
  return all
}
