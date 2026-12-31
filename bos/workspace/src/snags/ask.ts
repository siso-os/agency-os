// origin: siso build. Asking to see more: how such a question begins, so that whoever is asked is told what it is, and is led to where it is changed.
import type { Lang } from '../base/model.ts'

const BEGINS: Record<'en' | 'vi', string> = { en: 'Could I have permission to see', vi: 'Cho mình xin quyền xem' }
/** `parts`: as a role calls them. */
export const askWords = (lang: Lang, parts: readonly string[]): string => {
  const vi = lang === 'vi', all = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${vi ? 'và' : 'and'} ${parts.at(-1)}` : parts[0]
  return vi ? `${BEGINS.vi} đầy đủ${all ? ` phần ${all}` : ''} ạ. Chưa có thì trang này không ra được số tổng cho mình.` : `${BEGINS.en} ${all ? `everything under ${all}` : 'all of this'}? Without it this page has no total for me.`
}
export const asksToSee = (words: string): boolean => Object.values(BEGINS).some((one) => words.startsWith(one))
