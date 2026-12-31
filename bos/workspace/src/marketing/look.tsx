// origin: a partner's screen, taken over as code and set on the box. Preview the expanded post against the selected account's limits.
import { useState } from 'react'
import { formatNumber, SegmentedControl, Button } from '@siso-blocks/bos/ui'
import type { GroundName } from '@siso-blocks/bos/grounds'
import { PickOne } from '@siso-blocks/bos/desk'
import { usePicture } from '../files/use-kept.ts'
import type { Outlet, Net } from '../base/model.ts'
import { Ground } from '../base/art.tsx'
import { Mark } from './mark.tsx'
import { groundFor } from './ground.ts'
import { usePostWords, fill } from './said.ts'
import { breaksOf, cleanBreaks, pieces, hasPrice, SPEC, NETS, WALL } from './post.ts'

interface Preview {
  words: string; price: string; outlets: Outlet[]; saved?: boolean
  picture?: string; id?: string; name?: string; ground?: GroundName
}
function LineReview({ raw }: { raw: string }) {
  const t = usePostWords(), [expanded, toggle] = useState(false)
  if (!raw.trim()) return null
  const { lines, parts, blanks, warns } = breaksOf(raw)
  const entries = cleanBreaks(raw).replace(/^\n+|\n+$/g, '').split('\n')
  return <div className="ws-mk-ends">
    <p className="ws-mk-small"><span>{fill(t.breaks, { a: parts, b: lines, c: blanks })}</span>
      <Button size="sm" variant="ghost" aria-pressed={expanded} onClick={() => toggle(!expanded)}>{expanded ? t.noMarks : t.marks}</Button>
    </p>
    {warns.map(issue => <p key={issue} role="status" data-wrong className="ws-mk-small">{fill(t[`b_${issue}`], { n: WALL })}</p>)}
    {expanded && <ol>{entries.map((entry, i) => <li key={i}>{entry || <em>{t.blank}</em>}<i aria-hidden> ¶</i></li>)}</ol>}
  </div>
}
function Network({ choices, value, select }: { choices: Net[]; value: Net; select: (net: Net) => void }) {
  const label = usePostWords().network_
  if (choices.length <= 1) return null
  const compact = choices.length <= 3, pick = (item: string) => select(item as Net)
  const options = choices.map(net => ({ value: net, label: compact ? SPEC[net].short : SPEC[net].name }))
  return compact ? <SegmentedControl options={options} value={value} label={label} onValueChange={pick} />
    : <PickOne options={options} value={value} label={label} onChange={pick} plain />
}

export function Look({ words: raw, outlets, price, picture, saved, name, ground, id }: Preview) {
  const [preferred, select] = useState<Net>('facebook'), [expanded, toggle] = useState(false)
  const t = usePostWords(), image = usePicture(picture), words = cleanBreaks(raw)
  const accounts = new Set(outlets.map(page => page.net))
  const choices = accounts.size ? NETS.filter(net => accounts.has(net)) : NETS
  const net = choices.includes(preferred) ? preferred : choices[0]!
  const page = outlets.find(account => account.net === net)?.name ?? t.ourPage
  const spec = SPEC[net], [width, height] = spec.shape, ratio = width + ' / ' + height
  const style = { aspectRatio: ratio, maxInlineSize: 'min(100%, calc(20rem * ' + ratio + '))' }
  const needsImage = !image && spec.picture
  function media() {
    if (image && !ground) return <img alt={name ?? ''} style={style} src={image} />
    if (saved && !spec.picture && !ground) return null
    const art = ground ?? groundFor('post', id || name || words || 'draft')
    return <div style={style} className="ws-mk-look-none" data-wrong={needsImage || undefined}>
      <Ground name={art} quiet still /><span>{needsImage ? fill(t.needs, { net: spec.name }) : name || t.noImage}</span>
    </div>
  }
  const { long, pieces: fragments } = pieces(words, spec.letters, price)
  const excess = long - spec.letters, collapsible = long > 280 || words.split('\n').length > 6
  const count = fill(excess > 0 ? t.tooLong : t.letters, { net: spec.name, n: formatNumber(excess > 0 ? excess : long), most: formatNumber(spec.letters) })
  const body = <div className="ws-mk-look-words">
    <p data-cut={collapsible && !expanded || undefined}>{!words.trim() ? <em>{t.nothing}</em> : fragments.map(({ text, price, over }, i) =>
      price || over ? <mark data-over={over} key={i}>{text}</mark> : <span key={i}>{text}</span>)}</p>
    {collapsible && <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => toggle(!expanded)}>{expanded ? t.less : t.more_}</Button>}
  </div>
  return <section aria-label={t.looks} className="ws-mk-look">
    <header><h3>{t.looks}</h3><Network choices={choices} value={net} select={select} /></header>
    <figure>
      <figcaption><Mark net={net} /><span><b>{page}</b><small>{t.nowJust} · {spec.name}</small></span></figcaption>
      {spec.picture && media()}{body}{!spec.picture && media()}
    </figure>
    <p aria-live="polite" className="ws-mk-small" data-wrong={excess > 0 || undefined}>{count}{!saved && hasPrice(words) && ' · ' + fill(t.priceIs, { price })}</p>
    {!saved && <LineReview raw={raw} />}
  </section>
}
