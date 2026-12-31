// origin: siso build. "Undo" on a message takes back what that message tells of. The step is noted when the message is shown: whoever has done
// something else in the meantime loses neither of the two, and is told when somebody has changed the same thing since.
import type { BindAction } from '@siso-blocks/bos/ui'
import type { Box } from './box.ts'
import { resolveWords } from './kind.ts'

const SAYS = {
  en: { done: 'Put back', moved: 'Somebody changed that since. It stays as they have it.' },
  vi: { done: 'Đã hoàn tác', moved: 'Có người đã sửa sau đó. Giữ nguyên bản của họ.' },
}
/** How an undo went, in words. */
export const undoSays = (box: Box, how: 'done' | 'moved') => ({ type: 'info' as const, title: resolveWords(SAYS, box.one('house', 'house')?.lang ?? 'en')[how] })
export const ownUndo = (box: Box): BindAction => (run) => {
  let id = ''
  const back = box.aimed(() => run(id))
  return (pressed) => { id = pressed; const how = back(); return how === 'done' || how === 'moved' ? undoSays(box, how) : undefined }
}
