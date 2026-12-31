// origin: siso build. The read-and-retry hook of ./load.tsx, which says what it is for.
import { useCallback, useEffect, useRef, useState } from 'react'

/** What a read gave back: the shape of apps/web's `Result<T>`, so a page reading through it is assignable here. */
export type LoadResult<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'signedOut'; message: string }
  | { kind: 'offline'; message: string }
  | { kind: 'error'; status: number; message: string }

/** A failed read (everything except ok). */
export type LoadError = Exclude<LoadResult<unknown>, { kind: 'ok' }>

/** A read in flight, or what it gave back. */
export type Loadable<T> = LoadResult<T> | { kind: 'loading' }

/** One GET of a path. */
export type LoadRead = <T>(path: string) => Promise<LoadResult<T>>

/** The hook for a given read. Call it once at module level: `const useLoad = createUseLoad(get)`. */
export function createUseLoad(read: LoadRead) {
  return function useLoad<T>(path: string | null): [Loadable<T>, () => Promise<void>] {
    const [res, setRes] = useState<Loadable<T>>({ kind: 'loading' })
    const seq = useRef(0)
    const load = useCallback(async () => {
      if (!path) return
      const id = ++seq.current
      const next = await read<T>(path)
      if (seq.current === id) setRes(next)
    }, [path])
    useEffect(() => {
      void load()
      return () => { seq.current++ }
    }, [load])
    return [res, load]
  }
}
