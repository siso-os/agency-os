// origin: siso build. Stock counts that wait: for somebody's yes, or to be counted again by whoever handed them in.
import type { Box } from '../base/box.ts'
import { putsStockRight } from '../base/line.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { approve, isHanded, offIn, sendBack } from '../store/door.ts'
import { costNow } from './goods.ts'
import { round3 } from './lots.ts'

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`

export function stockAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en), rights = putsStockRight(box, box.one('person', box.me))
  return box.all('slip').flatMap((slip): Ask[] => {
    const handed = slip.state === 'draft' ? slip.handed : undefined; if (!handed) return []
    const href = to('stock', 'slip', slip.id)
    if (handed.back) return handed.by === box.me ? [{ id: `count ${slip.id} back ${handed.back.at}`, need: 'answer', at: handed.back.at, by: handed.back.by, title: t(`Count ${slip.number} again`, `Đếm lại phiếu ${slip.number}`), ...(handed.back.why ? { line: handed.back.why } : {}), href }] : []
    if (!rights || !isHanded(slip)) return []
    const off = offIn(slip), many = slip.lines.length
    // What is missing, at what it cost: more than an owner lets a chat answer is looked at on the page.
    const worth = off.reduce((sum, line) => { const row = box.one('row', line.row), table = row && box.one('table', row.table); return sum + Math.round(Math.abs(line.n - line.was!) * ((row && table && costNow(box, table, row)) ?? 0)) }, 0)
    return [{
      id: `count ${slip.id} ${handed.at}`, need: 'answer', at: handed.at, by: handed.by, worth, href,
      title: t(`Stock count ${slip.number}`, `Phiếu kiểm kho ${slip.number}`),
      line: off.length ? t(`${off.length} of ${many} counted differ`, `Lệch ${off.length} trong ${many} mã đã đếm`) : t(`All ${many} as they should be`, `Cả ${many} mã đều khớp`),
      facts: off.slice(0, 5).map((line): [string, string] => [line.words, signed(round3(line.n - line.was!))]), ...(off.length > 5 ? { unseen: true as const } : {}),
      yes: { label: t('Approve', 'Duyệt'), run: () => { approve(box, slip.id) } },
      refuse: (why) => { sendBack(box, slip.id, why) },
    }]
  })
}
