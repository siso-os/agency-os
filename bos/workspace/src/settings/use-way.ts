// origin: siso build. Your own password and second step, as the server has them.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Look, Way } from '../base/model.ts'

/** Null while it is asked. */
export function useOwnWay(): { way: Way | null; set: (way: Way) => void; again: () => Promise<void> } {
  const { source } = useBox(), [way, setWay] = useState<Way | null>(null), again = async () => { const now = await source.way?.mine(); if (now) setWay(now) }
  useEffect(() => { let off = false; void source.way?.mine().then((now) => { if (!off) setWay(now) }, () => {}); return () => { off = true } }, [source])
  return { way, set: setWay, again }
}
/** Who looked at the app as somebody else: all of it for an owner, for the others who looked as them. */
export function useLooks(): Look[] {
  const { source } = useBox(), [looks, setLooks] = useState<Look[]>([])
  useEffect(() => { let off = false; void source.looks?.list().then((all) => { if (!off) setLooks(all) }, () => {}); return () => { off = true } }, [source])
  return looks
}
