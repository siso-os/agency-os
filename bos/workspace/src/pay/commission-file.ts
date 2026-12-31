import { isOwner, type World } from '../base/line.ts'
import { asCsv } from '../goods/file.ts'

/** Export the final monthly snapshot once, including any agreed corrections. All amounts
 * are in home-currency minor units. No profit basis, rate or individual sales go out. */
export function commissionFile(here: World, who: string, month: string, today: string) {
  const house = here.one('house','house')
  if (!house || !isOwner(here.one('person',who)) || month >= today.slice(0,7)) return
  const runs = here.all('payrun').filter(run => run.month === month)
  if (runs.some(run => run.state === 'asked' || run.state === 'draft')) return
  const last = runs.filter(run => run.state === 'yes').sort((a,b) => b.n-a.n)[0]
  if (!last) return
  const safe = (text: string) => /^[\s]*[=+@-]/.test(text) ? "'" + text : text
  const rows = last.lines.flatMap(line => {
    const parts = line.parts.filter(p => p.is === 'share' || p.is === 'back')
    if (!parts.length) return []
    const earned = parts.reduce((n,p) => n + (p.trial ?? p.cents),0), due = parts.reduce((n,p) => n+p.cents,0)
    return [[month,safe(line.who),safe(here.one('person',line.who)?.name ?? ''),house.currency,String(earned),String(Math.max(0,due)),String(Math.min(0,due))]]
  })
  if (!rows.length) return
  const titles = house.lang === 'vi'
    ? ['Tháng','Mã','Người nhận','Tiền tệ','Tích lũy (đơn vị nhỏ nhất)','Phải trả (đơn vị nhỏ nhất)','Số âm chuyển tiếp']
    : ['Month','ID','Recipient','Currency','Accrued (minor units)','Payable (minor units)','Negative balance']
  return '\ufeff' + asCsv([titles,...rows])
}
