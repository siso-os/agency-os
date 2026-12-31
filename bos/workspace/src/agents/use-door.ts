// origin: siso build. The ways in, asked of the server when an owner looks. What was shut stays on the page, so somebody sees which it was.
import { useCallback, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import { shutAll, shutOne, waysOf, type Way } from './door.ts'

export function useDoor() {
  const { source } = useBox(), [all, setAll] = useState<Way[] | null>(null), [shut, setShut] = useState<Way[]>([]), [failed, setFailed] = useState(false)
  const load = useCallback(async () => { try { const [keys, apps] = await Promise.all([source.keys?.list() ?? [], source.apps?.list().then((one) => one.all) ?? []]); setAll(waysOf(keys, apps)); setFailed(false) } catch { setFailed(true) } }, [source])
  useEffect(() => { void load() }, [load])
  const over = (some: Way[]) => { const ids = new Set(some.map((one) => one.id)); setShut((had) => [...some, ...had]); setAll((had) => had && had.filter((one) => !ids.has(one.id))) }
  return { /** Something can come in at all: there is a server. */ here: !!(source.keys || source.apps), all, shut, failed, load, one: async (way: Way) => { await shutOne(source, way); over([way]) }, every: async () => { const some = all ?? [], left = await shutAll(source, some); over(some.filter((one) => !left.includes(one))); return left } }
}
