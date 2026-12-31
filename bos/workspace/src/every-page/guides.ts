// origin: siso build. How a page is used, in three steps, for the help sheet and the round. Each language comes only when somebody opens one of them.
import { useEffect, useState } from 'react'
import type { Lang } from '../base/kind.ts'

export type Steps = readonly [string, string, string]
export type Guides = Record<string, Steps>
export interface Guide { line: string; steps: Steps }

/** What fits any page: for one somebody added themselves, which nobody has written a guide for. */
const ANY: Record<Lang, Steps> = {
  en: ['Search or filter at the top to make the list shorter.', 'Press a row to see everything about it, and to change it.', 'The button at the top of the page puts in something new.'],
  vi: ['Tìm hoặc lọc ở trên cùng để danh sách ngắn lại.', 'Bấm vào một dòng để xem tất cả và để sửa.', 'Nút ở trên cùng của trang để thêm mới.'],
}
export async function guideOf(id: string, lang: Lang): Promise<Guide> {
  const [{ placeLine }, { default: guides }] = await Promise.all([import('../base/wall.ts'), lang === 'vi' ? import('./guide-vi.ts') : import('./guide-en.ts')])
  return { line: placeLine(id, lang), steps: (guides as Guides)[id] ?? ANY[lang] }
}
/** `wanted`: the sheet it stands in is open. */
export function useGuide(id: string, lang: Lang, wanted: boolean): Guide | undefined {
  const [had, setHad] = useState<{ of: string; guide: Guide }>(), of = `${lang}:${id}`
  useEffect(() => {
    if (!wanted) return
    let here = true
    void guideOf(id, lang).then((guide) => { if (here) setHad({ of, guide }) }, () => { /* Without a line to the server the sheet opens with what it has. */ })
    return () => { here = false }
  }, [id, lang, of, wanted])
  return had?.of === of ? had.guide : undefined
}
