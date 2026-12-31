// origin: siso build. Where the things that came in are to be found: a place that is off is named, and one press turns it on.
import { Button } from '@siso-blocks/bos/ui'
import { fill } from '../base/money-say.ts'
import type { Report } from './move.ts'
import { useT } from './said-words.ts'
import { useWhere } from './use-where.ts'

export function WhereItIs({ report }: { report: Report }) {
  const t = useT(), { off, on, turnOn } = useWhere(report), many = off.length > 1
  return off.length || on.length ? <div className="ws-moving-where">
    {off.length ? <><p>{fill(many ? t.offMany : t.offOne, { what: new Intl.ListFormat(t.vi === 'vi' ? 'vi' : 'en').format(off.map((one) => one.label)) })}</p><Button size="sm" onClick={turnOn}>{many ? t.onMany : t.onOne}</Button></> : null}
    {on.length ? <p>{t.seeIt} {on.map((one) => <a key={one.id} href={`#/${one.id}`}>{one.label}</a>)}</p> : null}
  </div> : null
}
