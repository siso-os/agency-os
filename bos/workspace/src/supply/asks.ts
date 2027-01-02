// origin: siso build. What Supplier stock puts on Home and phone badges: the lines somebody asked to be sold, for an owner or a deputy. Loaded lazily via `asks-late.ts`.
import type { Box } from '../base/box.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import type { Lang } from '../base/kind.ts'
import { rowName } from '../base/href.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { decideSell, openAsks, type SayStop } from './sell-ask.ts'

/** What kept it, in words. */
export const sellStops = (lang: Lang): Record<SayStop, string> => lang === 'vi' ? {
  who: 'Chỉ chủ hoặc phó mới quyết được', own: 'Không tự duyệt điều mình xin', gone: 'Không còn yêu cầu này', done: 'Đã trả lời rồi', note: 'Cần ghi lý do', line: 'Dòng này không còn trong danh sách nhà cung cấp',
  alike: 'Giống một sản phẩm đã có: khớp mã ở Tồn kho NCC', twice: 'Mã này có hai dòng khác nhau', colour: 'Đã có màu này', badColour: 'Không đọc được màu của dòng này', which: 'Chưa rõ màu nào', name: 'Dòng không có tên', many: 'Nhiều màu hơn một sản phẩm chứa được', table: 'Chưa có bảng sản phẩm', several: 'Dòng có nhiều màu: mở Tồn kho NCC để tách',
} : {
  who: 'Only an owner or a deputy may say', own: 'Nobody answers their own', gone: 'This request is gone', done: 'Answered already', note: 'A reason is needed', line: 'The line is no longer in the supplier’s list',
  alike: 'It looks like a product we have: match it in Supplier stock', twice: 'This code stands twice with different words', colour: 'We have this colour already', badColour: 'This colour cannot be read', which: 'Which colour it is, is not said', name: 'The line has no name', many: 'More colours than one product can have', table: 'There is no table for products', several: 'This line lists several colours: split it in Supplier stock',
}

export function supplyAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), me = box.one('person', box.me)
  if (!me || me.agent || !isDeputyOrOwner(box, me)) return []
  const words = { colour: t('Colour', 'Màu'), family: t('Family', 'Dòng') }, stops = sellStops(lang)
  const say = (id: string, yes: boolean, note?: string) => { const done = decideSell(box, id, yes, words, note); if (!done.ok) throw new Error(stops[done.stop]) }
  return openAsks(box).filter((one) => one.by !== me.id).map((one): Ask => ({
    id: `sell ${one.id}`, at: one.at, by: one.by, need: 'rest',
    title: t(`Sell ${one.name || one.code}?`, `Bán ${one.name || one.code}?`),
    line: [rowName(box, one.seller), one.code, one.why ? stops[one.why as SayStop] : ''].filter(Boolean).join(' · '),
    href: to('supply', 'codes'),
    yes: { label: t('Make the product', 'Tạo sản phẩm'), run: () => say(one.id, true) }, refuse: (why) => say(one.id, false, why),
  }))
}
