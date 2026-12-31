// origin: own build. A reward as a paper lantern on a string: it burns when there are points enough for it, and what it is falls as a shadow on the paper.
import type { CSSProperties, ReactNode } from 'react'
import '../scenery/living.css'
import './lantern.css'

/** The papers a string of lanterns is made of, one after the other. */
const PAPERS = ['#e0703a', '#c8485c', '#d99a2b', '#3f8f86', '#8a5bb0', '#4f7fc0']
/** The ribs: hoops that lie closer together towards the top and the bottom, as on a round thing. */
const HOOPS = [-.86, -.62, -.36, -.12, .12, .36, .62, .86]
export function Lantern({ shade, n, lit, children }: { /** What it is, as a line drawing: it falls as a shadow on the paper. */ shade: ReactNode; n: number; lit: boolean; children: ReactNode }) {
  return <li className="ql-one" data-lit={lit || undefined} style={{ '--paper': PAPERS[n % PAPERS.length], '--n': n } as CSSProperties}>
    <span className="ql-hang" aria-hidden="true"><i /><span className="ql-body"><svg viewBox="0 0 120 116" preserveAspectRatio="none">{HOOPS.map((at) => { const half = 58 * Math.sqrt(1 - at * at), y = 58 + at * 56; return <path key={at} d={`M${60 - half} ${y}Q60 ${y + 7 + at * 5} ${60 + half} ${y}`} /> })}</svg>{shade}</span><b /></span>
    <span className="ql-says">{children}</span>
  </li>
}
export const Lanterns = ({ children }: { children: ReactNode }) => <ul className="ql-string">{children}</ul>
