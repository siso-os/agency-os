// Historical source recorded in partner.jsonl.
import { useState } from 'react'
import { Button, buttonVariants, useToast } from '@siso-blocks/bos/ui'
import { Facts, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { inDays } from '../money/sums.ts'
import { askedFrom, rowShown, shownIn, type Holds } from '../proof/papers.ts'
import { Papers } from '../proof/papers.tsx'
import { Reasons, useReason } from '../proof/reason.tsx'
import { reasonSays } from '../proof/reasons.ts'
import { useT as useProof } from '../proof/say.ts'
import { cantTake, noteOf, takeBack } from './acts.ts'
import { both, type Row } from './book.ts'
import { cantSays, day, kindSays, nameOf, useMoney, useSigned, useT, whereSays } from './say.ts'
import { usePaper } from './use.ts'

interface Detail { row: Row; onClose(): void; onRow(key: string): void }

export function One({ row, onClose, onRow }: Detail) {
  const box = useBox(), house = useHouse(), users = usePeople(), t = useT(), proof = useProof()
  const money = useMoney(), signed = useSigned(), paper = usePaper(row), { toast } = useToast()
  const [confirm, ask] = useState(false), { said, setSaid, ready } = useReason()
  useAll('odd'); useAll('file')
  const source = rowShown(shownIn(box))(row), related = row.taken ?? row.takes
  const block = row.hand ? cantTake(box, row.id) : 'gone'
  const title = nameOf(t, row), count = row.of === 'count' && box.one('drawer', row.id)?.closed
  const { why, correction } = noteOf(box, row)
  function evidence() {
    if (source === 'bank' || source === 'till' || source === 'let') return proof[source]
    if (source === 'missing' && row.day >= askedFrom(box, inDays(0))) return <span className="ws-proof-missing">{proof.missing}</span>
    return null
  }
  function reverse() {
    const result = said ? takeBack(box, row.id, said) : 'why'
    if (typeof result === 'string') return toast({ title: cantSays(t, result), type: 'error' })
    toast({ title: t.tookBack, type: 'success' }); onClose()
  }
  const { left } = row
  const balance = left ? <>{money(both(left))}<small className="ws-cash-small">{t.cash} {money(left.cash)} · {t.bank} {money(left.bank)}</small></> : null
  const amount = row.to ? signed(Math.abs(row.cents), true) : signed(row.cents)
  const footer = confirm ? <>
    <Button onClick={() => ask(false)} variant="ghost">{t.keep}</Button>
    <Button onClick={reverse} disabled={!ready || !!block} variant="destructive">{t.take}</Button>
  </> : <>
    {paper && <a href={paper.at} className={buttonVariants({ variant: 'outline' })}>{paper.says}</a>}
    {related && <Button onClick={() => onRow(related)} variant="outline">{row.taken ? t.openRow : t.openWas}</Button>}
    {!block && <Button onClick={() => ask(true)} variant="outline">{t.take}</Button>}
  </>
  return <Paper>
    <PaperHead facts={[day(row.day), whereSays(t, row)]} state={row.taken ? <small className="text-crit">{t.taken}</small> : null}
      name={<span data-off={row.taken ? '' : undefined} data-in={row.cents > 0 && !row.to ? '' : undefined} className="ws-cash-sum">{amount}</span>} />
    <Facts rows={[
      [t.note, title], [t.kind, kindSays(t, row)],
      [t.isCounted, count ? money(count.count) : null], [t.nowIn, count ? money(count.expected) : null],
      [t.who, row.who && row.who !== title ? row.who : null], [t.heap, row.heap ?? null], [t.by, users.get(row.by)?.name ?? null],
      [t.after, balance], [t.why, why || null],
      [proof.back, related ? reasonSays(house, row.reason ?? correction?.reason) ?? null : null], [proof.paper, evidence()],
    ]} />
    {confirm ? <><p className="ws-cash-note">{t.takeSays}</p><Reasons onSaid={setSaid} said={said} /></>
      : source !== 'own' && source !== 'pair' && <Papers currency={house.currency} sum={Math.abs(row.cents)} on={{ of: row.of as Holds, id: row.id }} />}
    {!!(paper || related || !block) && <ThingFoot note={block === 'bank' ? t.cantBank : undefined} asks={confirm}>{footer}</ThingFoot>}
  </Paper>
}
