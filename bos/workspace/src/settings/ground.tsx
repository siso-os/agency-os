// origin: siso build. Two lines under Data: is the history as it was written, and does a copy still open. Quiet when it is so.
import { CircleCheck, Clock, TriangleAlert } from 'lucide-react'
import { nameOf } from '../base/links.ts'
import { useBox, useHouse } from '../base/box.ts'
import { Marked } from '../base/marked.tsx'
import { when, words } from '../base/words.ts'
import { useGround } from './use-ground.ts'

const useT = words(
  { room: 'Room', roomy: '{many} things, {mb} MB. This place carries {most} MB with ease.', full: '{many} things, {mb} MB. That is about what this place carries with ease ({most} MB): it opens more slowly from here on, so plan its next home now.', log: 'History', whole: 'Nobody has changed it by hand. {many} entries, each tied to the one before.', changed: 'Entry {n}, from {when} by {who}, does not say what it said when it was written.', missing: 'Something was taken out just before entry {n}, from {when}.', cut: 'The last entries were taken out, after entry {n} from {when}.', cutAll: 'The history was taken out.', back: 'Getting everything back', good: 'Last tried getting everything back: {when}, all there.', bad: 'Last tried getting everything back: {when}. It did not work: {why}', never: 'It is tried by itself every week, at night. Not done yet.', not: 'This server does not try it by itself. Save a copy now and then.', asks: 'Looking…', nobody: 'The server could not say.', somebody: 'somebody' },
  { room: 'Dung lượng', roomy: '{many} mục, {mb} MB. Nơi này chứa thoải mái {most} MB.', full: '{many} mục, {mb} MB. Đã gần mức nơi này chứa thoải mái ({most} MB): từ đây sẽ mở chậm dần, hãy tính trước chỗ mới.', log: 'Lịch sử', whole: 'Chưa ai sửa tay. {many} mục, mỗi mục gắn với mục trước.', changed: 'Mục {n}, lúc {when} của {who}, không còn đúng như khi được ghi.', missing: 'Có mục bị bỏ ngay trước mục {n}, lúc {when}.', cut: 'Các mục cuối đã bị bỏ, sau mục {n} lúc {when}.', cutAll: 'Lịch sử đã bị bỏ.', back: 'Lấy lại mọi thứ', good: 'Lần thử lấy lại mọi thứ gần nhất: {when}, đủ cả.', bad: 'Lần thử lấy lại mọi thứ gần nhất: {when}. Không được: {why}', never: 'Tự thử mỗi tuần vào ban đêm. Chưa thử lần nào.', not: 'Máy chủ này không tự thử. Thỉnh thoảng hãy lưu một bản sao.', asks: 'Đang xem…', nobody: 'Máy chủ không trả lời được.', somebody: 'ai đó' },
)
export function GroundLines() {
  const box = useBox(), t = useT(), ground = useGround(), { lang } = useHouse()
  if (ground === undefined || !ground) return <Told label={t.log} words={ground === null ? t.nobody : t.asks} ok still />
  const { log: { ok, many, wrong }, tried, tries, room } = ground, fill = (said: string, what: Record<string, string>) => said.replace(/\{(\w+)\}/g, (_, key: string) => what[key] ?? '')
  return <>
    <Told label={t.log} ok={ok} words={!wrong ? fill(t.whole, { many: many.toLocaleString(lang) }) : wrong.why === 'cut' && !wrong.n ? t.cutAll : fill(t[wrong.why], { n: String(wrong.n), when: when(wrong.at), who: nameOf(box)('person', wrong.by) || t.somebody })} />
    <Told label={t.back} ok={!tried || tried.ok} still={!tried} words={tried ? fill(tried.ok ? t.good : t.bad, { when: when(tried.at), why: tried.why ?? '' }) : tries ? t.never : t.not} />
    {room && <Told label={t.room} ok={room.bytes < room.most * 0.8} words={fill(room.bytes < room.most * 0.8 ? t.roomy : t.full, { many: room.many.toLocaleString(lang), mb: inMb(room.bytes, lang), most: inMb(room.most, lang) })} />}
  </>
}
const inMb = (bytes: number, lang: string) => (bytes / 1e6).toLocaleString(lang, { maximumFractionDigits: bytes < 1e7 ? 1 : 0 })
function Told({ label, words, ok, still = false }: { label: string; words: string; ok: boolean; still?: boolean }) { return <div className="ws-setting ws-set-row"><span><span>{label}<small role={ok ? undefined : 'alert'} className={ok ? undefined : 'ws-set-ground-warn'}>{words}</small></span></span><div><span className="ws-set-ground-icon" data-ok={(!still && ok) || undefined} data-bad={(!still && !ok) || undefined}>{still ? <Clock aria-hidden="true" /> : ok ? <CircleCheck aria-hidden="true" /> : <Marked id="noticeWarn" icon={<TriangleAlert aria-hidden="true" />} size={20} />}</span></div></div> }
