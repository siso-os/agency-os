// origin: siso build. A receipt as it comes off the roll, on the glass and on paper.
import type { Slip } from './slip.ts'

export function SlipView({ of }: { of: Slip }) {
  return <article className="ws-till-slip"><h2>{of.name}</h2>{of.head.map((one, n) => <p key={n}>{one}</p>)}<p><b>{of.title}</b><span>{of.when}</span></p><dl>{of.rows.map((one, n) => (one.kind === 'rule' ? <hr key={n} /> : <div key={n} data-kind={one.kind}><dt>{one.left}</dt><dd>{one.right}</dd></div>))}</dl>{of.by ? <p>{of.by}</p> : null}<p>{of.foot}</p></article>
}
