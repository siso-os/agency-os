// origin: siso build. A file with everything, brought back in. It adds what is missing here and nothing else: whatever is here already may have been
// changed since the file was made, and nobody who brings a file in has said that those changes should go.
import type { Box } from '../base/box.ts'
import { KINDS, type Held } from '../base/model.ts'

export interface Brought { added: number; /** They were here already, and stayed as they are. */ stayed: number }
/** What the file holds, or nothing: it is not one of ours. */
export function readFile(text: string): Held | undefined {
  try { const { workspace, held } = JSON.parse(text) as { workspace?: number; held?: Held }; return workspace === 1 && held && typeof held === 'object' ? held : undefined } catch { return undefined }
}
/** The long lists come after the page. A file with everything needs all of them here, and so does bringing one back: what is not here yet would look missing. */
export async function allHere(box: Pick<Box, 'all'>): Promise<void> {
  for (const kind of KINDS) for (;;) try { box.all(kind); break } catch (error) { if (!(error instanceof Promise)) throw error; await error }
}
export function bringBack(box: Pick<Box, 'one' | 'put' | 'together'>, held: Held): Brought {
  const brought: Brought = { added: 0, stayed: 0 }
  box.together(() => {
    for (const kind of KINDS) {
      const items = held[kind]; if (kind === 'house' || !Array.isArray(items)) continue
      for (const item of items) {
        if (!item || typeof item.id !== 'string') continue
        if (box.one(kind, item.id)) brought.stayed++
        else { box.put(kind, item as never); brought.added++ }
      }
    }
  })
  return brought
}
