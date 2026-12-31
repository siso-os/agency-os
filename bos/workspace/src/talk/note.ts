// origin: siso build. The sender folds the paper. Each reader turns it over independently.
import type { Message } from '../base/model.ts'
import { resolveWords } from '../base/kind.ts'

export const folded = (message: Pick<Message, 'by' | 'marks'>) => !!message.marks.folded?.includes(message.by)
export const leftNote = (lang?: string) => resolveWords({ en: { line: 'left you a folded note' }, vi: { line: 'đã để lại cho bạn một lá thư gấp' } }, lang).line

const seen = new Set<string>()
export function opened(reader: string, id: string, remember = false) {
  const key = 'chat/note/' + reader + '/' + id
  if (remember) seen.add(key)
  try {
    if (remember) localStorage.setItem(key, '1')
    return seen.has(key) || localStorage.getItem(key) === '1'
  } catch { return seen.has(key) }
}
