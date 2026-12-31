// origin: siso build. The business as the internet sees it: each address with its ninety days, told by the watcher outside.
import { ArrowUpRight } from 'lucide-react'
import { useHouse } from '../base/box.ts'
import { clock, daysTo, formatShare, when, words } from '../base/words.ts'
import type { Saw } from './saw.ts'
import './fault.css'

const useT = words({ title: 'Seen from outside', page: 'What customers see', open: 'Open', share: '{n} in 90 days', down: 'Shut since {when}', blind: 'Could not look', says: '{name}: open {n} in the last 90 days' }, { title: 'Nhìn từ bên ngoài', page: 'Trang khách thấy', open: 'Đang mở', share: '{n} trong 90 ngày', down: 'Không mở được từ {when}', blind: 'Chưa kiểm tra được', says: '{name}: mở {n} trong 90 ngày qua' })
export function Ninety({ saw }: { saw: Saw }) {
  const t = useT(), vi = useHouse().lang === 'vi' ? 1 : 0, at = (one: number) => (daysTo(one) ? `${when(one)} ${clock(one)}` : clock(one)).replace(/^\p{Lu}/u, (letter) => letter.toLowerCase())
  if (!saw.parts.length) return null
  return <section className="ws-ninety"><header><h2>{t.title}</h2>{saw.page ? <a href={saw.page} target="_blank" rel="noreferrer">{t.page}<ArrowUpRight aria-hidden="true" /></a> : null}</header>
    <ul>{saw.parts.map((one) => <li key={one.id}><b>{one.name[vi]}</b><div className="ws-ninety-bars" role="img" aria-label={t.says.replace('{name}', one.name[vi]).replace('{n}', formatShare(one.share ?? 0))}>{[...one.bars].map((bar, n) => <i key={n} data-d={bar.trim() || undefined} />)}</div><span data-how={one.state}>{one.state === 'down' ? t.down.replace('{when}', at(one.since)) : one.state === 'blind' ? t.blind : one.share === undefined ? t.open : t.share.replace('{n}', formatShare(one.share))}</span></li>)}</ul></section>
}
