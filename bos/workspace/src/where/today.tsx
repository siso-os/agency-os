// origin: siso build. Under an address in the names of before: what it is called today, and one press to take it.
import { words } from '../base/words.ts'
import { useToday } from './use-where.ts'
import './where.css'

const useT = words({ now: 'Now', perhaps: 'Now perhaps', use: 'Use it' }, { now: 'Nay là', perhaps: 'Có thể nay là', use: 'Dùng địa chỉ này' })
export function Today({ place, currency, onUse }: { place: string; currency: string; onUse: (now: string) => void }) {
  const t = useT(), one = useToday(place, currency); if (!one) return null
  return <p className="ws-where" role="status"><span>{one.sure ? t.now : t.perhaps}: <b>{one.now}</b></span><button type="button" className="ws-quiet" onClick={() => onUse(one.now)}>{t.use}</button></p>
}
