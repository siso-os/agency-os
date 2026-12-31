// origin: a partner's screen, taken over as code and set on the box. The batches an agent writes: how far each is, and opened, every product in it.
import { useState } from 'react'
import { Button, SearchInput, StatusBadge, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, DataTable, EmptyLine, Fold, best } from '@siso-blocks/bos/desk'
import { useBox, usePeople } from '../../base/box.ts'
import { Two } from '../../base/list.tsx'
import { Nothing } from '../../base/nothing.tsx'
import { go, to } from '../../base/words.ts'
import { Opened } from '../../base/opened.tsx'
import { hourOf } from '../dates.ts'
import { stamp } from '../post.ts'
import { fill } from '../said.ts'
import { stopBatch } from './acts.ts'
import { foundIn, placeOf, type Batch, type BatchState } from './batch.ts'
import { passes } from './check.ts'
import { Beside, Finds } from './parts.tsx'
import { useCopyWords } from './said.ts'

const SHADE: Record<BatchState, 'quiet' | 'info' | 'warn' | 'ok' | 'crit'> = { waits: 'quiet', writing: 'info', check: 'warn', done: 'ok', stopped: 'crit' }, ONE = { todo: 'quiet', asks: 'warn', yes: 'ok', no: 'crit' } as const
export function Batches({ batches, open, others, may }: { batches: Batch[]; open?: string; others: Parameters<typeof foundIn>[2]; may: boolean }) {
  const t = useCopyWords(), people = usePeople(), [query, setQuery] = useState(''), picked = batches.find((one) => one.id === open), nameOf = (one: Batch) => one.name || t.unnamed
  if (!batches.length) return <Nothing scene="reading-room" under title={t.noneBatchYet} line={t.noneBatch} />
  return <>
    {batches.length > 8 ? <div className="dk-tools"><SearchInput label={t.search} value={query} onValueChange={setQuery} placeholder={t.search} /></div> : null}
    <DataTable label={t.batches} maxHeight="none" memoryKey="words-batches" rows={best(query, batches, (one) => ({ label: nameOf(one), more: [people.get(one.by)?.name ?? ''] }))} rowKey={(one) => one.id} columnFilters={false} onOpen={(one) => go('words', 'batches', one.id)} onClearFilters={() => setQuery('')} empty={{ title: t.noneFound }} columns={[
      { id: 'name', header: t.c_batch, value: nameOf, cell: (one) => <Two top={nameOf(one)} under={people.get(one.job?.agent ?? one.by)?.name} who={people.get(one.job?.agent ?? one.by)?.name ?? ''} /> },
      { id: 'state', header: t.c_state, phone: 'end', value: (one) => t[`b_${one.state}`], cell: (one) => <StatusBadge tone={SHADE[one.state]}>{t[`b_${one.state}`]}</StatusBadge> },
      { id: 'passed', header: t.c_passed, numeric: true, phone: 'sub', value: (one) => one.passed / one.copies.length, cell: (one) => fill(t.passedOf, { n: formatNumber(one.passed), all: formatNumber(one.copies.length) }) },
      { id: 'fix', header: t.c_fix, numeric: true, priority: 2, value: (one) => one.fix, cell: (one) => (one.fix ? formatNumber(one.fix) : '') },
      { id: 'at', header: t.c_made, priority: 2, value: (one) => one.at, cell: (one) => <span className="ws-mk-num">{hourOf(stamp(new Date(one.at)))}</span> },
    ]} />
    <Opened open={!!open} onClose={() => go('words', 'batches')} title={picked ? nameOf(picked) : t.batches}>{picked ? <One batch={picked} others={others} may={may} name={nameOf(picked)} /> : <EmptyLine>{t.goneBatch}</EmptyLine>}</Opened>
  </>
}
function One({ batch, others, may, name }: { batch: Batch; others: Parameters<typeof foundIn>[2]; may: boolean; name: string }) {
  const t = useCopyWords(), box = useBox(), people = usePeople(), { toast } = useToast(), reads = batch.copies.some((one) => one.state === 'asks'), runs = may && batch.copies.some((one) => one.state === 'todo' || one.state === 'no')
  return (
    <div className="ws-mk-batch">
      <p className="ws-mk-line"><span className="ws-mk-badges"><StatusBadge tone={SHADE[batch.state]}>{t[`b_${batch.state}`]}</StatusBadge><span className="ws-mk-small">{fill(t.wroteBy, { who: people.get(batch.job?.agent ?? batch.by)?.name ?? '', when: hourOf(stamp(new Date(batch.at))) })}</span></span>{batch.job ? <a className="ws-mk-go" href={to('agents', batch.job.id)}>{t.toJob}</a> : null}</p>
      <ul className="ws-mk-rows">{batch.copies.map((one) => { const at = placeOf(box, one.good), found = one.state === 'asks' ? foundIn(box, one, others) : []; return at ? <li key={one.id}>{one.state === 'todo' ? <p className="ws-mk-out"><b>{at.name}</b><StatusBadge tone={ONE.todo}>{t.s_todo}</StatusBadge></p>
        : <Fold title={at.name} says={<StatusBadge tone={passes(found) ? ONE[one.state] : 'crit'}>{passes(found) ? t[`s_${one.state}`] : t.c_fix}</StatusBadge>}><div className="ws-mk-text">{one.said?.no ? <p className="ws-mk-small" data-wrong="">{one.said.no}</p> : null}{one.state === 'asks' ? <Finds found={found} /> : null}<Beside at={at} draft={one} /></div></Fold>}</li> : null })}</ul>
      {runs || reads ? <ActionFoot stick>{runs ? <Button variant="outline" onClick={() => { stopBatch(box, batch); go('words', 'batches'); toast({ type: 'success', title: fill(t.stopped, { name }), action: { label: t.undo, onClick: () => { box.undo() } } }) }}>{t.stop}</Button> : null}{reads ? <Button onClick={() => go('words', 'check')}>{t.readThem}</Button> : null}</ActionFoot> : null}
    </div>
  )
}
