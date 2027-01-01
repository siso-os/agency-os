// origin: siso build. Why a source should not write some edits. A server asks here, and so does a workspace that lives in a browser, which
// brings this along with the first edit that needs it.
import { Taken, Twice, type Bill, type Change, type Kind, type Lang, type Leave, type Person, type Reserved, type Week } from '../base/model.ts'
import { cannotSays } from '../bank/say.ts'
import { staleCount } from '../stock/count-check.ts'
import { wrongStatement } from '../deliver/posting.ts'
import { wrongLine } from '../bank/wrong.ts'
import { staleIn } from '../buying/owed.ts'
import { bookSays, wrongBook } from '../profit/gate.ts'
import { wrongCoupon } from '../customers/coupons.ts'
import type { PriceAudit } from '../order-rules/api.ts'
import { wrongTrade } from '../trade/stops.ts'
import { stopped } from '../care/last.ts'
import { leaked, leakSays } from '../logins/leak.ts'
import { stopSays, wrongStep } from '../order-rules/say.ts'
import { proofSays, wrongProof } from '../proof/gate.ts'
import { takenIn, takenSays } from '../proof/numbers.ts'
import { firstSays, likeOne } from '../proof/twice.ts'
import { isAbove, isAlone, isOwner, may, mayAnswerFor, payOf, stops, type World } from '../base/line.ts'
import { moves, movesSays } from './stands.ts'
import { WATCHED } from './watched.ts'

/** For who asks before there is an edit (`till/display-door.ts`). */
export { takenIn }

const SAYS: Record<Lang, Record<'last' | 'access' | 'loop' | 'boss' | 'leave' | 'answer' | 'paper' | 'stale', string>> = {
  en: { last: 'There has to be an owner. Make somebody else one first.', access: 'Only an owner can do that.', loop: 'They would answer to each other in a circle.', boss: 'Only an owner, or somebody above them, can change who they answer to.', leave: 'Only an owner, or somebody above them, can do that.', answer: 'That is not yours to say yes to.', paper: 'It stays as it was sent. Make a copy, change that, and cancel this one.', stale: 'Something on this list has been paid, changed or asked for since. Look again, and ask for what is still owed.' },
  vi: { last: 'Phải luôn có một chủ. Hãy chọn thêm một chủ khác trước.', access: 'Chỉ chủ mới làm được việc này.', loop: 'Như vậy họ sẽ là cấp trên của nhau, thành một vòng.', boss: 'Chỉ chủ hoặc cấp trên của họ mới đổi được người quản lý.', leave: 'Chỉ chủ hoặc cấp trên của họ mới làm được việc này.', answer: 'Bạn không phải người duyệt việc này.', paper: 'Đã gửi thì giữ nguyên. Hãy sao chép, sửa bản sao rồi huỷ bản này.', stale: 'Có phiếu trong danh sách đã trả, đã sửa hoặc đã có đề nghị khác. Hãy xem lại rồi đề nghị phần còn nợ.' },
}
const LIMITS = ['may', 'budget', 'agent'] as const
/** A yes is to what was read: a draft has none yet. What stays once it was sent: `stands.ts`. */
const early = (now: Bill | null) => now?.state === 'draft' && !!now.yes
/** The same money, for the same one, was written down a moment ago, and nobody said yet that this is another; or a new paper has a number that is taken. */
export function again(held: World, changes: Change[], reserved?: Reserved): Twice | Taken | undefined {
  if (!held.all('person').some(isOwner)) return
  const first = likeOne(held, changes), free = first ? [] : takenIn(held, changes, reserved).filter((one) => one.made)
  if (free.length) return new Taken(takenSays(free[0]!.number, held.one('house', 'house')?.lang ?? 'en'), free.map(({ made: _made, ...one }) => one))
  return first && new Twice(firstSays(held, first, held.one('house', 'house')?.lang ?? 'en'), { of: first.of, id: first.id })
}
/** Why a source should not write these edits, in the house's words; nothing when it may. Each `was` is the thing as it is kept, each
 *  `now` what it would be. `by` is what the page says: on a server, put there who is really signed in. */
export function refused(held: World, changes: Change[], audit?: PriceAudit, reserved?: Reserved): string | undefined {
  // Without an owner nobody has rights yet: it is the first fill of a new workspace.
  if (!held.all('person').some(isOwner)) return
  const say = SAYS[held.one('house', 'house')?.lang ?? 'en'], people = new Map(held.all('person').map((one) => [one.id, one])), leaves = new Map(held.all('leave').map((one) => [one.id, one]))
  const key = leaked(held, changes)
  if (key !== undefined) return leakSays(key, held.one('house', 'house')?.lang ?? 'en')
  if (wrongStatement(held, changes) || staleCount(held, changes)) return say.stale
  const stop = wrongStep(held, changes)
  if (stop) return stopSays(stop, held.one('house', 'house')?.lang ?? 'en')
  const proof = wrongProof(held, changes)
  if (proof) return proofSays(proof, held.one('house', 'house')?.lang ?? 'en')
  const line = wrongLine(held, changes)
  if (line) return cannotSays(line, held.one('house', 'house')?.lang ?? 'en')
  const book = wrongBook(held, changes)
  if (book) return bookSays(book, held)
  const number = takenIn(held, changes, reserved)[0]
  if (number) return takenSays(number.number, held.one('house', 'house')?.lang ?? 'en')
  const moved = moves(held, changes)
  if (moved) return movesSays(moved.say, held.one('house', 'house')?.lang ?? 'en')
  const trade = wrongTrade(held, changes, audit)
  if (trade) return trade
  const coupon = wrongCoupon(held, changes)
  if (coupon) return coupon
  const out = stopped(held, changes); if (out) return out
  let list = [...people.values()], offs = [...leaves.values()]
  const box: World = { all: ((of: Kind) => (of === 'person' ? list : of === 'leave' ? offs : held.all(of))) as World['all'], one: ((of: Kind, id: string) => (of === 'person' ? people.get(id) : of === 'leave' ? leaves.get(id) : held.one(of, id))) as World['one'] }
  for (const { of, item, by: who, was: had, now } of changes) {
    if (!WATCHED.has(of)) continue
    if (of === 'bill' && early(now as Bill | null)) return say.paper
    if (of === 'bill') { const was = had as Bill | null, is = now as Bill | null; if (is?.way === 'out' && is.state === 'sent' && (was?.state !== 'sent' || (is.yes && !was.yes)) && staleIn(held, is)) return say.stale }
    const by = box.one('person', who), owner = isOwner(by)
    if (of === 'person') {
      const was = had as Person | null, is = now as Person | null
      if (!owner && (!is ? !!was : was ? was.access !== is.access || LIMITS.some((key) => JSON.stringify(was[key]) !== JSON.stringify(is[key])) : is.access === 'owner')) return say.access
      if (was && is) {
        if (!!was.left !== !!is.left && !owner && !isAbove(box, who, item)) return say.leave
        if (!!was.off !== !!is.off && !may(box, who, 'switch', item)) return say.leave
        if (was.presence !== is.presence && !may(box, who, 'away', item)) return say.leave
        if (was.boss !== is.boss) { const stop = stops(box, who, item, is.boss); if (stop === 'loop' || stop === 'self') return say.loop; if (stop === 'rights') return say.boss }
      } else if (is?.boss === item) return say.loop
      if (is) people.set(item, is); else people.delete(item)
      list = [...people.values()]
    } else if (!by?.agent) {
      // What an agent does was weighed before it came here (hands/may.ts), or somebody said yes to it.
      if (of === 'leave') {
        const was = had as Leave | null, is = now as Leave | null
        if (is && is.state !== 'asked' && is.state !== was?.state && !mayAnswerFor(box, who, is.who, 'off')) return say.answer
        if (is) leaves.set(item, is); else leaves.delete(item)
        offs = [...leaves.values()]
      }
      if (of === 'week') { const was = had as Week | null, is = now as Week | null; if (is && is.state !== 'sent' && is.state !== was?.state && !mayAnswerFor(box, who, is.who, 'week')) return say.answer }
      if (of === 'bill') { const was = had as Bill | null, is = now as Bill | null; if (is?.way === 'out' && is.yes && JSON.stringify(is.yes) !== JSON.stringify(was?.yes) && !mayAnswerFor(box, who, is.by, payOf(is, held)) && !(who === is.by && is.yes.by === who && was?.state !== 'sent' && isAlone(box, by))) return say.answer }
    }
  }
  if (!list.some(isOwner)) return say.last
}
