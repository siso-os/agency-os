// origin: siso build. Why a code that was scanned means nothing here.
import { words } from './words.ts'
import type { Heard } from './code.ts'

const useSaid = words({ none: 'Nothing here has the code {n}', bad: 'That was not read right. Scan it again.', many: '{a} have the same code. Pick one by its name.' }, { none: 'Không có sản phẩm nào mang mã {n}', bad: 'Mã đọc chưa đúng. Hãy quét lại.', many: '{a} đang dùng chung một mã. Hãy chọn theo tên.' })
/** What to say when it is not one thing. */
export function useNotOne(): (heard: Heard<{ id: string; codes: readonly string[]; name: string }>, code: string) => string {
  const t = useSaid(); return (heard, code) => ('many' in heard ? t.many.replace('{a}', () => new Intl.ListFormat(t.none.startsWith('N') ? 'en' : 'vi').format(heard.many.slice(0, 3).map((one) => one.name))) : 'bad' in heard ? t.bad : t.none.replace('{n}', () => code))
}
