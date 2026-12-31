// origin: a partner's screen, taken over as code and set on the box. Matching the money: every paper in one table, what was let through in a month, and the
// lines of the bank beside what they look like. The address says where one is: bank/papers, bank/odd, bank/lines. An owner looks at the papers first;
// whoever keeps the books for them comes to match the statement, so theirs opens on that.
import { ClipboardPaste, Download, FileUp, ListChecks, Repeat, Scale } from 'lucide-react'
import { TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll, useBox, useMe } from '../base/box.ts'
import { openTabs } from '../base/reading.ts'
import { isOwner } from '../base/line.ts'
import { Bar } from '../base/page-bar.tsx'
import { go, to } from '../base/words.ts'
import { limitsOf, lotOf } from '../roles/api.ts'
import { useClosed } from '../roles/sees.ts'
import { useWaiting } from './use-bank.ts'
import { Lines } from './rec-lines.tsx'
import { Odds } from './rec-odds.tsx'
import { useT } from './rec-say.ts'
import { PaperPage } from './rec-paper.tsx'
import { Received, useColumnWords } from './rec-received.tsx'
import { canReceive } from './received.ts'
import { Table, useTable } from './rec-table.tsx'
import '../base/frame.css'
import '../buying/buying.css'
import './reconcile.css'

export default function Reconcile({ path: [at, id, more] }: { path: string[] }) {
  const t = useT(), w = useColumnWords(), box = useBox(), me = useMe(), owner = isOwner(me), tab = at === 'odd' || at === 'lines' ? at : at || owner ? 'papers' : 'lines', table = useTable(), waits = useWaiting().length, noLines = !!useClosed(['entry'], true)
  const papers = { value: 'papers', label: t.papers }, lines = { value: 'lines', label: t.lines, count: waits || undefined }, odd = { value: 'odd', label: t.odds }, brings = useAll('entry').length > 0 && tab === 'lines' && (owner || limitsOf(box, me).every(({ roles }) => roles.some((role) => lotOf(role, 'bills').add)))
  return (
    <div className="ws-sheet ws-work">
      <Bar title={t.title} say={t.more} act={brings ? { icon: <FileUp aria-hidden="true" />, label: t.bring, run: () => go('money', 'bank', 'in') } : undefined} more={[
          !brings && { id: 'in', label: t.bring, icon: <FileUp aria-hidden="true" />, render: <a href={to('money', 'bank', 'in')} /> }, { id: 'one', label: t.oneByOne, icon: <ListChecks aria-hidden="true" />, render: <a href={to('money', 'bank')} /> },
          { id: 'rules', label: t.rules, icon: <Repeat aria-hidden="true" />, render: <a href={to('money', 'bank', 'rules')} /> }, { id: 'proof', label: t.proof, icon: <Scale aria-hidden="true" />, render: <a href={to('money', 'bank', 'proof')} /> },
          tab === 'papers' && at !== 'paper' && table.rows.some(canReceive) && { id: 'paste', label: w.paste, icon: <ClipboardPaste aria-hidden="true" />, onSelect: table.openPaste },
          tab === 'papers' && table.rows.length > 0 && { id: 'excel', label: w.excel, icon: <Download aria-hidden="true" />, onSelect: table.excel },
          tab === 'papers' && { id: 'out', label: t.out, icon: <Download aria-hidden="true" />, disabled: !table.rows.length, onSelect: table.out },
        ]} />
      <Tabs label={t.title} value={tab} onValueChange={(next) => go('bank', next)} items={openTabs(owner ? [papers, odd, lines] : [lines, papers, odd], tab, { papers: noLines, odd: noLines })}>
        <TabPanel value="papers">{at === 'paper' ? <PaperPage key={id} one={table.every.find((one) => one.key === id)} letting={more === 'let'} /> : tab === 'papers' ? <Table of={table} /> : null}</TabPanel>
        <TabPanel value="odd">{tab === 'odd' ? <Odds /> : null}</TabPanel>
        <TabPanel value="lines">{tab === 'lines' ? <Lines /> : null}</TabPanel>
      </Tabs>
      {table.paste ? <Received rows={table.paste} today={table.today} close={() => table.setPaste(undefined)} /> : null}
    </div>
  )
}
