// origin: siso build. The tills that were closed, to read: the day, the till, what was counted and what it differs by. For whoever keeps the books and has no
// till page of their own; who has one reads them there. Nothing here changes a till.
import { useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { ClosedTop } from '../base/reading.tsx'
import { to } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { useHas } from '../modules.tsx'
import { useClosed } from '../roles/sees.ts'
import { day, fill, useMoney, useSigned, useT } from './say.ts'
import { useClosedTills } from './use.ts'

const STEP = 30
/** What the cash book itself asks for: every bill. With it come the tills that are closed (`server/sight.ts`). */
const KEEPS = ['bill'] as const
/** Where the closed tills are read, for whoever is here. Nowhere for somebody who is not given them. */
export function useTillsAt(): string | undefined { const has = useHas(), closed = useClosed(KEEPS, true); return has('till') ? to('till', 'drawer') : closed ? undefined : to('cash', 'tills') }
export function Tills() {
  const t = useT(), closed = useClosed(KEEPS, true), money = useMoney(), signed = useSigned(), people = usePeople(), { all, off } = useClosedTills(), [many, setMany] = useState(STEP)
  if (closed) return <ClosedTop says={t.drawers} of={closed} />
  if (!all.length) return <p className="ws-none">{t.noTill}</p>
  return (
    <div className="ws-cash-form">
      <p className="ws-places-big"><b>{off ? signed(off) : money(0)}</b><span>{t.offBy} · {fill(t.allTills, { n: all.length })}</span></p>
      <ul className="ws-cash-tills">{all.slice(0, many).map(({ id, till, end, off: by }) => (
        <li key={id}>
          <span><b>{till}</b><small>{[day(dayKey(end.at)), called(people.get(end.by)), end.why].filter(Boolean).join(' · ')}</small></span>
          <span><b><span className="sr-only">{t.isCounted} </span>{money(end.count)}</b><small data-differs={by ? '' : undefined}>{by ? signed(by) : t.right}</small></span>
        </li>
      ))}</ul>
      {all.length > many ? <Button variant="outline" onClick={() => setMany(many + STEP)}>{t.more}</Button> : null}
    </div>
  )
}
