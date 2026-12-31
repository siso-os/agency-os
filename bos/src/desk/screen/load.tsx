// origin: siso build. The read-and-retry hook and the failed-read notice that the screens each wrote
// for themselves (forty-odd copies of the same six lines), said once.
// A screen reads one path and draws one of five truthful states (house rule 9): loading, ok, signedOut, offline, error. The
// kit does not know the app's network layer, so it takes the read as an argument: the app's lib/use-load.ts binds
// `createUseLoad` to its own `get`, and a screen imports `useLoad` from there and `Failed` from here.
//   createUseLoad(read)  a hook: `const [res, reload] = useLoad<T>(path)`. A null path reads nothing. A new path keeps
//                        the last answer until the next one lands (no flash back to loading); `reload()` asks again.
//   Failed               a read that did not come back ok, told by LoadFailed: Thử lại where trying again can help, the
//                        refusal for a 403, the kit's words for a missing page or an ended session.
import { LoadFailed } from './refusal.tsx'
import type { LoadError } from './use-load.ts'

export { createUseLoad, type Loadable, type LoadError, type LoadRead, type LoadResult } from './use-load.ts'

/** The HTTP status a failed read stands for (0: the server did not answer). */
const statusOfRead = (r: LoadError) => (r.kind === 'error' ? r.status : r.kind === 'signedOut' ? 401 : 0)

/** A read that did not come back ok. `retryLabel` only where the page's word for it is not the kit's. */
export function Failed({ res, onRetry, retryLabel, part, className }: { res: LoadError; onRetry?: () => void; retryLabel?: string; part?: boolean; className?: string }) {
  return <LoadFailed status={statusOfRead(res)} why={res.message} onRetry={onRetry} retryLabel={retryLabel} part={part} className={className} />
}
