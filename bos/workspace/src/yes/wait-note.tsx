// origin: siso build. One sentence on a request that waits: whose yes it takes, and, for whoever asked, that they can take it back until somebody answers.
import type { Lang } from '../base/kind.ts'
import { useBox, useHouse } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { World } from '../base/line.ts'

/** Beside the faces of whoever is asked (`WaitsFor`), which name them already. */
export const takeSays = (lang: string): string => (lang === 'vi' ? 'Bạn có thể rút lại khi chưa ai trả lời.' : 'You can take it back until somebody answers.')
/** `own`: read by whoever asked. Nobody to name is an owner, as everywhere else. */
export function waitSays(box: Pick<World, 'one'>, who: readonly string[], own: boolean, lang: Lang): string {
  const vi = lang === 'vi', all = who.flatMap((id) => called(box.one('person', id), lang) || []), few = all.length > 4 ? [...all.slice(0, 3), vi ? `${all.length - 3} người khác` : `${all.length - 3} others`] : all
  const names = few.length > 1 ? `${few.slice(0, -1).join(', ')} ${vi ? 'hoặc' : 'or'} ${few.at(-1)}` : few[0] ?? (vi ? 'chủ' : 'an owner')
  return `${vi ? `Đang chờ ${names} duyệt.` : `Waits for a yes from ${names}.`}${own ? ` ${takeSays(lang)}` : ''}`
}
export function WaitNote({ who, own, className }: { who: readonly string[]; own: boolean; className?: string }) {
  const box = useBox(), { lang } = useHouse()
  return <p className={className} role="status">{waitSays(box, who, own, lang)}</p>
}
/** The drawer a return was to be paid from is counted and closed since: no yes can put it there any more. */
export const shutSays = (own: boolean, lang: string): string => lang === 'vi'
  ? `Két của khoản trả này đã đếm và đóng, nên không duyệt được nữa. ${own ? 'Hãy rút lại' : 'Hãy từ chối'} rồi ${own ? 'làm lại' : 'người đề nghị làm lại'} ở két đang mở.`
  : `The drawer this was to be paid from is counted and closed, so nobody can say yes to it any more. ${own ? 'Take it back and ask again' : 'Say no, and whoever asked can ask again'} at the drawer that is open now.`
