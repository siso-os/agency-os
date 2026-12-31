// Review movements by fund and date, record adjustments, and handle supplier payment requests.
import { useState } from 'react'
import { Landmark, Pencil, Store, Calculator, Wallet } from 'lucide-react'
import { Drawer, TabPanel, Tabs, periodDays } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { openTabs } from '../base/reading.ts'
import { go, to } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { Bar } from '../base/page-bar.tsx'
import { inDays } from '../money/sums.ts'
import { useClosed } from '../roles/sees.ts'
import { Safe } from './boxes.tsx'
import { List } from './list.tsx'
import { usePay } from './pay-say.ts'
import { One } from './row.tsx'
import { Run } from './run.tsx'
import { runsOf } from './runs.ts'
import { nameOf, useT } from './say.ts'
import { Suppliers } from './suppliers.tsx'
import { Tills, useTillsAt } from './tills.tsx'
import { useBook, usePayables } from './use.ts'
import { Opening, Write } from './write.tsx'
import '../base/frame.css'
import '../buying/buying.css'
import './cash.css'

type Form = 'write' | 'opening' | 'safe'
const forms = { write: Write, opening: Opening, safe: Safe }
export default function Cash({ path }: { path: string[] }) {
  const box = useBox(), t = useT(), pay = usePay(), book = useBook(), bills = usePayables().all, tills = useTillsAt()
  const [days, setDays] = useState(() => periodDays('month', inDays(0)))
  const [drawer, set] = useState<{ name: Form; open: boolean }>({ name: 'write', open: false })
  const show = (name: Form) => () => set({ name, open: true })
  const close = () => set({ ...drawer, open: false }), FormView = forms[drawer.name]
  const suppliers = path[0] === 'pay', tab = suppliers ? 'pay' : 'book', counting = path[0] === 'tills'
  const key = suppliers || counting ? null : path.join('/') || null
  const request = suppliers ? path[1] ?? null : null
  const row = key && book.rows.find(r => r.key === key), run = request && runsOf(box).find(r => r.id === request)
  const home = () => go('cash'), payments = () => go('cash', 'pay'), openRow = (id: string) => go('cash', ...id.split('/'))
  const late = bills.filter(b => b.late && !b.asked).length
  const tabs = openTabs([{ label: t.book, value: 'book' }, { label: t.pay, value: 'pay', count: late || undefined }], tab, { pay: !!useClosed(['bill'], true) && !bills.length })
  return <div className="ws-sheet ws-work">
    <Bar title={t.title} say={t.more} act={suppliers ? undefined : { label: t.write, icon: <Pencil aria-hidden="true" />, run: show('write') }} more={[
      { id: 'opening', label: t.opening, icon: <Wallet aria-hidden="true" />, onSelect: show('opening') },
      ...(book.now ? [{ id: 'safe', label: t.countSafe, icon: <Calculator aria-hidden="true" />, onSelect: show('safe') }] : []),
      { id: 'bank', label: t.bank, icon: <Landmark aria-hidden="true" />, render: <a href={to('money', 'bank')} /> },
      ...(tills ? [{ id: 'till', label: t.drawers, icon: <Store aria-hidden="true" />, render: <a href={tills} /> }] : []),
    ]} />
    <Tabs items={tabs} label={t.title} value={tab} onValueChange={next => next === 'pay' ? payments() : home()}>
      <TabPanel value="book">{!suppliers && <List days={days} setDays={setDays} book={book} onSafe={show('safe')} onOpening={show('opening')} open={key} onOpen={openRow} />}</TabPanel>
      <TabPanel value="pay">{suppliers && <Suppliers onOpen={id => go('cash', 'pay', id)} open={request} />}</TabPanel>
    </Tabs>
    <Opened title={row ? nameOf(t, row) : ''} onClose={home} open={!!key}>
      {row ? <One row={row} key={row.key} onRow={openRow} onClose={home} /> : <NotHere bare backLabel={t.book} onBack={home} title={t.cantGone} />}
    </Opened>
    <Opened title={t.drawers} onClose={home} open={counting}>{counting && <Tills />}</Opened>
    <Opened title={run && run.bills.length === 1 ? run.bill.who : pay.request} onClose={payments} open={!!request}>
      {run ? <Run run={run} key={run.id} onClose={payments} /> : <NotHere bare backLabel={t.pay} back={['cash', 'pay']} title={pay.gone} />}
    </Opened>
    <Drawer title={t[drawer.name]} closeLabel={t.close} onClose={close} open={drawer.open}>
      <FormView key={drawer.name === 'opening' ? 'opening' : String(drawer.open)} onClose={close} />
    </Drawer>
  </div>
}
