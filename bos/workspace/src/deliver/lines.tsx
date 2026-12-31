// origin: a partner's screen, drawn in our own hand. One line of a file: what it names, what they say beside what we say, and why it is what it is.
import type { ReactNode } from 'react'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { ReportLine } from '../base/model.ts'
import { to } from '../base/words.ts'
import { fill, lineSays, useReview, useT } from './say.ts'
import { useMoney } from './use.ts'

export function LineRow({ line, currency, act, children }: { line: ReportLine; currency: string; act?: ReactNode; children?: ReactNode }) {
  const box = useBox(), r = useReview(), t = useT(), { lang } = useHouse(), money = useMoney(), people = usePeople(), order = box.one('order', line.order), parcel = box.one('parcel', line.parcel), says = { ready: r.ready, right: t.right, differs: t.differs, unknown: t.unknown, known: t.same, moved: t.movesOn, refused: t.refused }[line.is]
  const why = lineSays(lang, line), at = parcel ? to('deliver', 'at', parcel.id) : order ? to('orders', order.id) : undefined, name = parcel ? `${parcel.to.name}, ${line.name}` : order?.number ? `${line.name}, ${order.number}` : line.name
  return (
    <li data-is={line.closed ? 'closed' : line.is}>
      <div>
        <span><b>{at ? <a href={at}>{name}</a> : name}</b><small>{[fill(t.row, { n: line.row }), line.closed ? fill(t.closed, { who: people.get(line.closed.by)?.name ?? '', why: line.closed.why }) : why || says, line.fee && (line.is === 'right' || line.is === 'ready') ? fill(t.fee, { v: money(line.fee, currency) }) : ''].filter(Boolean).join(' · ')}</small></span>
        {line.cents === undefined ? null : <span className="ws-dlv-end"><b>{money(line.cents, currency)}</b>{line.is === 'differs' ? <small className="text-crit">{fill(t.ours, { v: money(line.should ?? 0, currency) })}</small> : null}</span>}
        {act}
      </div>
      {line.goodsNet !== undefined ? <small className="ws-dlv-soft">{line.buyerFee ? <>{r.buyer} {money(line.buyerFee, currency)} · </> : null}{r.goods} <b>{money(line.goodsNet, currency)}</b></small> : null}
      {line.reviews?.map((step, n) => <small key={n} className="ws-dlv-soft">{new Date(step.at).toLocaleDateString(lang)} · {people.get(step.by)?.name ?? step.by} · <b>{{ theirs: t.closeTheirs, claim: t.closeClaim, other: t.closeOther, approve: r.approve, return: r.return }[step.action]}</b> · {step.why}</small>)}
      {children}
    </li>
  )
}
