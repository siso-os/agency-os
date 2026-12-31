// origin: siso build. Revenue share. The address says where one is: revshare, revshare/new, revshare/<invoice>, revshare/sales, revshare/rates.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { PageTabs } from '../base/list.tsx'
import { NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { Invoices, NewInvoice, OneInvoice } from './invoices.tsx'
import { useInvoices } from './look.ts'
import { NewRate, Rates } from './rates.tsx'
import { NewSale } from './new-sale.tsx'
import { Sales } from './sales.tsx'
import { daysOf, useT } from './words.ts'
import './revshare.css'

export default function Revshare({ path: [at] }: { path: string[] }) {
  const t = useT(), box = useBox(), [adding, setAdding] = useState(false), invoices = useInvoices()
  const tab = at === 'sales' || at === 'rates' ? at : 'invoices', one = tab === 'invoices' && at && at !== 'new' ? invoices.find((each) => each.id === at) : undefined
  if (tab === 'invoices' && at && at !== 'new' && !one) return <NotHere title={t.gone} back={['revshare']} backLabel={t.back} />
  const add = { invoices: t.newInvoice, sales: t.newSale, rates: t.newRate }[tab], open = () => (tab === 'invoices' ? go('revshare', 'new') : setAdding(true)), shut = () => setAdding(false)
  return (
    <div className="ws-sheet ws-work rv-page">
      <Head title={t.title}><Do icon={<Plus aria-hidden="true" />} label={add} onClick={open} /></Head>
      <PageTabs label={t.title} at={tab} all={[{ id: 'invoices', label: t.tabInvoices, href: to('revshare') }, { id: 'sales', label: t.tabSales, href: to('revshare', 'sales') }, { id: 'rates', label: t.tabRates, href: to('revshare', 'rates') }]} />
      {tab === 'invoices' ? <Invoices /> : tab === 'sales' ? <Sales /> : <Rates />}
      <Opened open={at === 'new'} onClose={() => go('revshare')} title={t.newInvoice}>{at === 'new' ? <NewInvoice onDone={(id) => go('revshare', id)} /> : null}</Opened>
      <Opened open={!!one} onClose={() => go('revshare')} title={one ? daysOf(one) : ''}>{one ? <OneInvoice one={one} /> : null}</Opened>
      <Opened open={adding && tab !== 'invoices'} onClose={shut} title={add}>{!adding ? null : tab === 'sales' ? <NewSale onDone={shut} /> : <NewRate onDone={shut} />}</Opened>
    </div>
  )
}
