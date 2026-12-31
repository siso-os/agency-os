// origin: a partner's screen, taken over as code and set on the box.
// The stores in their drawer: the list, or one of them (or a new one) in its place. Stores that were only seen until now are written down with the first change.
import { useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Button, Field, Input, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, DataTable, Drawer, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { newId, type Store } from '../base/model.ts'
import { count } from '../base/words.ts'
import { round3 } from '../stock/lots.ts'
import { Two } from './bits.tsx'
import { putStore } from './stores.ts'
import type { Stock } from './use.ts'
import { fill, useT } from './words.ts'

export function Places({ open, stock, onClose }: { open: boolean; stock: Stock; onClose: () => void }) {
  const t = useT(), [at, setAt] = useState<Store | 'new'>(), holds = (store: Store) => { const here = stock.all.map((one) => one.at.get(store.id) ?? 0).filter((n) => n > 0); return { things: here.length, pieces: round3(here.reduce((n, one) => n + one, 0)) } }
  const columns: DeskColumn<Store>[] = [
    { id: 'name', header: t.name, sortable: false, cell: (store) => <Two top={store.name} under={store.line || t.noAddress} /> },
    { id: 'holds', header: t.left, numeric: true, sortable: false, phone: 'sub', cell: (store) => { const { things, pieces } = holds(store); return <span className="text-muted-foreground">{fill(t.hold, { p: count(pieces, t.pieces), t: count(things, t.things) })}</span> } },
    { id: 'state', header: t.state, sortable: false, phone: 'end', cell: (store) => (store.off ? <span className="text-muted-foreground">{t.closed}</span> : store.main ? t.main : '') },
  ]
  const close = () => { setAt(undefined); onClose() }
  return (
    <Drawer open={open} onClose={close} title={at === 'new' ? t.newStore : at ? at.name : t.stores} closeLabel={t.close}>
      {at ? <One key={at === 'new' ? 'new' : at.id} stock={stock} had={at === 'new' ? undefined : at} lies={at !== 'new' && holds(at).pieces > 0} onBack={() => setAt(undefined)} /> : <div className="so-form">
        <DataTable label={t.stores} rows={stock.stores} columns={columns} rowKey={(store) => `s ${store.id}`} columnFilters={false} memoryKey={false} maxHeight="none" onOpen={stock.owner ? (store) => setAt(store) : undefined} />
        <ActionFoot stick note={stock.owner ? undefined : t.onlyOwner}>{stock.owner ? <Button onClick={() => setAt('new')}><Plus aria-hidden="true" />{t.addStore}</Button> : null}</ActionFoot>
      </div>}
    </Drawer>
  )
}
function One({ stock, had, lies, onBack }: { stock: Stock; had?: Store; lies: boolean; onBack: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [name, setName] = useState(had?.name ?? ''), [line, setLine] = useState(had?.line ?? ''), [wrong, setWrong] = useState('')
  const put = (part: Partial<Store> = {}) => { if (part.off && lies) { setWrong(t.stillHere); return } if (!putStore(box, stock.stores, { ...(had ?? { id: newId() }), name, line, ...part })) { setWrong(t.needName); return } toast({ type: 'success', title: t.saved }); onBack() }
  return (
    <div className="so-form">
      <Field label={t.name}>{(own) => <Input {...own} value={name} maxLength={60} onChange={(event) => { setName(event.target.value); setWrong('') }} />}</Field>
      <Field label={t.address} optional>{(own) => <Input {...own} value={line} maxLength={200} onChange={(event) => setLine(event.target.value)} />}</Field>
      {had && !had.main ? <div className="so-acts">{had.off ? <Button variant="outline" onClick={() => put({ off: undefined })}>{t.openIt}</Button> : <><Button variant="outline" onClick={() => put({ main: true })}>{t.makeMain}</Button><Button variant="ghost" onClick={() => put({ off: true })}>{t.closeIt}</Button></>}</div> : null}
      <ActionFoot stick note={wrong ? <span className="text-crit" role="alert">{wrong}</span> : undefined}><Button variant="outline" onClick={onBack}><ArrowLeft aria-hidden="true" />{t.back}</Button><Button onClick={() => put()}>{t.save}</Button></ActionFoot>
    </div>
  )
}
