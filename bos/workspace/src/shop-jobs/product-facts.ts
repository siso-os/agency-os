// origin: siso build. The one shop job that writes: what a product does not say yet, out of matched supplier lists and our own web shop (`goods/night-facts.ts`).
// Off until an owner switches it on. What our own web shops say is fetched before this runs, for nobody may wait for another shop while the workspace is being written.
import { FIRST_NIGHT, fillFacts, filledIn, MOST_A_NIGHT, type OutsideFacts } from '../goods/door.ts'
import { ownersOf } from './audience.ts'
import type { ShopJobHandler } from './runner.ts'

/** `missed`: shops that could not be read tonight. What the others say is filled in all the same. */
export const productFactsJob = (outside: readonly OutsideFacts[] = [], missed: readonly string[] = []): ShopJobHandler => ({ box, spec, now, day, lang }) => {
  const vi = lang === 'vi', most = box.all('factNight').length ? MOST_A_NIGHT : FIRST_NIGHT, night = fillFacts(box, outside, now, most), n = night ? filledIn(night) : 0
  const note = [n ? (vi ? `Đã điền ${n} ô` : `Filled ${n} cells`) : vi ? 'Không có ô nào để điền' : 'Nothing to fill', night?.more ? (vi ? `còn ${night.more} ô cho đêm sau` : `${night.more} left for the next night`) : '', missed.length ? (vi ? `không đọc được ${missed.join(', ')}` : `could not read ${missed.join(', ')}`) : ''].filter(Boolean).join(' · ')
  const products = night ? new Set(night.fills.flatMap((one) => one.rows)).size : 0
  return {
    found: n, note, ...(n ? { status: 'ok' as const } : {}),
    notices: n ? ownersOf(box).map((one) => ({
      job: spec.id, to: one.id, key: `night ${day}`, count: n, severity: 1 as const, href: '#/goods/runs',
      words: vi ? `Đêm qua máy điền ${n} thông tin còn trống cho ${products} sản phẩm. Chạm để xem nguồn hoặc hoàn tác.` : `Last night ${n} empty facts were filled in for ${products} products. Tap to see where they came from, or to undo.`,
    })) : [],
  }
}
