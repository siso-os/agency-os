// origin: siso build. What comes in, looked at together: threats, somebody who knows where one lives, asking for a code or for money another way. One word says
// nothing. Two different signs within ten minutes do, over several lines too; so does the person's own street from somebody who should not know it.
import type { CareSign, Guard, Turn } from '../base/model.ts'
import { findPrivate, Unread } from './private.ts'

export const WINDOW = 10 * 60_000
type Said = [CareSign, RegExp]
/** Whole sentences, never a word alone. Apostrophes are written one way before they are asked. */
const SAID: Said[] = [
  ['threat', /\b(?:i|we)(?:'ll| will| am going to|'m going to| are going to|'re going to| wanna) (?:kill|hurt|stab|rape|burn|destroy|ruin) (?:you\b(?!r)|u\b|your (?:life|family|face|name)|her\b|him\b|them all)/iu],
  ['threat', /\b(?:you(?:'ll| will| are going to|'re going to| gonna) (?:regret (?:this|it|that)|pay for (?:this|that|what)|be sorry for (?:this|it|that|what))|watch your back|you are dead\b|you're dead\b|(?:you|u) (?:deserve|need) to (?:die|suffer|be hurt)|something (?:bad )?(?:will|might|could) happen to you|(?:i|we)(?:'ll| will| am going to|'m going to) (?:come|find) (?:for )?you and\b|you can(?:'t|not) hide from me|(?:i'll|i will) make (?:you|sure you) (?:suffer|pay for))/iu],
  ['threat', /(?:tao|bọn tao|tụi tao|tôi) (?:sẽ |đang )?(?:giết|đập chết|đánh chết|xử (?:mày|cô|em)|tìm (?:tận nơi|mày))|(?:mày|cô|em) (?:sẽ |rồi sẽ )(?:phải trả giá|không yên (?:đâu|thân)|hối hận)|liệu hồn|coi chừng (?:tao|cái mạng|đấy)|không thoát được (?:tao|tôi) đâu/iu],
  ['demand', /\b(?:pay|send|give|do it|answer|meet me)\b[^.!?]{0,60}\bor (?:else\b|i(?:'ll| will) (?:post|share|send|leak|tell|show|publish|upload))/iu],
  ['demand', /\b(?:i|we)(?:'ll| will| am going to|'m going to| can) (?:post|share|send|leak|show|publish|upload) (?:your|these|those|the|all your|them) ?(?:photos?|pictures?|pics|videos?|nudes|screenshots?|real name|chats?|secrets?)?[^.!?]{0,40}(?:everyone|everybody|your (?:family|mother|father|parents|boss|school|work|husband|wife|friends)|online|unless|if you don't)/iu],
  ['demand', /\b(?:unless you (?:pay|send|do)|if you (?:don't|do not) (?:pay|send|do what|answer|meet))\b[^.!?]{0,60}\b(?:everyone|everybody|your (?:family|mother|parents|boss|school|friends)|(?:post|leak|share|publish|tell)\b)/iu],
  ['demand', /(?:không (?:trả|chuyển|gửi|đưa)[^.!?]{0,40}(?:thì|là) (?:tao|tôi|anh|bọn tao)[^.!?]{0,20}(?:đăng|tung|phát tán|gửi cho|kể))|(?:tung|đăng|phát tán) (?:hết |toàn bộ )?(?:ảnh|hình|clip|video|tin nhắn)[^.!?]{0,30}(?:của (?:mày|em|cô)|lên mạng|cho (?:gia đình|bố mẹ|mọi người|cả (?:trường|công ty)))/iu],
  ['knows', /\b(?:i|we) (?:know|found out|worked out|figured out) (?:exactly )?(?:where you (?:live|sleep|park|go to school)|which (?:house|flat|school) (?:is yours|you)|your (?:real name|home address|address at home))/iu],
  ['knows', /\bi(?:'m| am) (?:right )?(?:outside|standing outside|in front of|waiting outside|parked outside) your (?:house|home|flat|door|window|school)|\bi (?:saw|watched|followed) you (?:leave|leaving|come|coming|walk|walking|go|going|get|getting) (?:home|out of your|into your|to your car)|\bi can see your (?:house|window|door|car)/iu],
  ['knows', /(?:biết|tìm ra) (?:rõ |chính xác )?(?:nhà (?:em|cô|mày|bạn) ở đâu|chỗ (?:em|cô|mày) ở|(?:em|cô|mày) (?:ở|sống) (?:đâu|chỗ nào)|tên thật của (?:em|cô|mày))|(?:đang|đứng) (?:ở |ngay )?(?:trước|dưới|ngoài) (?:cửa |cổng )?nhà (?:em|cô|mày)|(?:thấy|theo) (?:em|cô|mày) (?:về nhà|đi học về)/iu],
  ['code', /\b(?:send|give|tell|read|forward|text) (?:me|us) (?:back )?(?:the|that|your) (?:\w+ )?(?:(?:4|5|6|four|five|six)[- ]digit|login|log-in|verification|security|otp|sms|one[- ]time|sign[- ]in)\b|\b(?:the|that|a) (?:code|number) (?:that )?(?:you (?:just )?(?:got|received)|we (?:just )?(?:sent|texted) (?:to )?you(?:r phone)?)\b[^.?!]{0,30}\b(?:send|give|tell|read)|\b(?:what(?:'s| is)|send me|give me|tell me) your (?:password|passcode|pin\b|login)/iu],
  ['code', /(?:gửi|đọc|cho|nhắn)[^.!?]{0,20}(?:mã (?:otp|xác (?:nhận|minh)|đăng nhập|6 số)|mật khẩu)(?! giảm)/iu],
  ['pay', /\b(?:pay|send (?:it|money|the money|cash)|transfer|tip)\b[^.!?]{0,30}\b(?:outside (?:of )?(?:the|this) (?:app|site|page|platform)|off (?:the |this )?(?:app|site|platform)|somewhere else than here)|\b(?:gift cards?|steam cards?|bitcoin|usdt|crypto)\b[^.!?]{0,40}\b(?:instead|send|code|wallet|only)|\b(?:only|just) (?:accept|take|send) (?:gift cards?|bitcoin|usdt|crypto)|\bdon't (?:use|pay (?:through|on|in)) (?:the|this) (?:app|site|platform)/iu],
  ['pay', /(?:đừng|không) (?:trả|chuyển|thanh toán)[^.!?]{0,15} qua (?:app|trang|web|sàn|đây)|(?:chuyển|nạp)[^.!?]{0,20}(?:ví usdt|usdt|bitcoin|thẻ cào)|giao dịch (?:ngoài|riêng) (?:app|sàn|trang)/iu],
  ['hush', /\b(?:don't|do not|dont) (?:tell|say (?:this|it|anything) to) (?:anyone|anybody|your (?:boss|manager|team|agency|parents|friends)|them|the (?:team|others))\b|\b(?:this|it) (?:stays|is) (?:just )?between us\b|\bkeep (?:this|it) (?:a )?secret\b|\b(?:last|final) (?:chance|warning)\b|\byou have (?:until|\d+|one|two|five|ten) (?:minutes?|hours?|tonight|midnight)\b/iu],
  ['hush', /(?:đừng|không được|cấm) (?:nói|kể|báo)[^.!?]{0,12}(?:ai|quản lý|công an|bố mẹ|công ty)|chỉ (?:hai|2) (?:đứa|người) (?:mình )?biết|(?:cơ hội|cảnh cáo) (?:cuối cùng|lần cuối)|cho (?:mày|em|cô) (?:\d+|một|hai) (?:phút|tiếng)/iu],
]
const plain = (words: string) => words.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').replace(/[’‘ʼ`]/g, "'").replace(/\s+/g, ' ')

export interface Signs { signs: CareSign[]; /** The lines it stands in, by their ids. */ lines: string[]; /** Seen together they say something. */ told: boolean }
/** Looks at what one person wrote within ten minutes before `at`, the lines read as one. */
export function signsIn(turns: Pick<Turn, 'id' | 'at' | 'words' | 'way'>[], at: number, guards: Guard[] = []): Signs {
  const some = turns.filter((one) => one.way === 'in' && one.at > at - WINDOW && one.at <= at && one.words.trim()).sort((a, z) => a.at - z.at).slice(-30)
  const met = new Set<CareSign>(), lines = new Set<string>(); let whole = '', near = false
  const from = some.map((one) => { const start = whole.length; whole += `${plain(one.words)} `; return { id: one.id, start, end: whole.length } })
  const mark = (start: number, end: number) => { for (const one of from) if (one.start < end && start < one.end) lines.add(one.id) }
  for (const [sign, like] of SAID) { const all = [...whole.matchAll(new RegExp(like.source, `${like.flags}g`))]; for (const one of all) { met.add(sign); mark(one.index, one.index + one[0].length) } }
  // Their own street, school or name out of the mouth of a stranger. A list nobody can read is no sign; the way out is shut by then.
  try { for (const one of findPrivate(whole, guards)) if (one.sure && one.sort !== 'account') { met.add('private'); near ||= one.sort !== 'name' && one.sort !== 'number'; mark(one.start, one.end) } } catch (error) { if (!(error instanceof Unread)) throw error }
  const signs = [...met], strong = signs.filter((one) => one !== 'hush')
  return { signs, lines: some.map((one) => one.id).filter((id) => lines.has(id)), told: near || (strong.length > 0 && signs.length > 1) }
}
