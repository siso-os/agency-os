// origin: siso build. Post views. The address says where one is: post-views, post-views/<client>, post-views/accounts.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useAll } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { Do } from '../base/do.tsx'
import { PageTabs } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { Button } from '@siso-blocks/bos/ui'
import { to } from '../base/words.ts'
import { Accounts, NewAccount } from './accounts.tsx'
import { lastClient } from './look.ts'
import { NewReading } from './new.tsx'
import { Posts } from './posts.tsx'
import { useT } from './words.ts'
import './post-views.css'

export default function PostViews({ path: [at] }: { path: string[] }) {
  const t = useT(), { list } = useClients(), accounts = useAll('viewaccount'), snaps = useAll('viewsnap'), [adding, setAdding] = useState<'account' | 'reading'>()
  const tab = at === 'accounts' ? 'accounts' : 'posts', client = tab === 'posts' && at && list.some((one) => one.id === at) ? at : lastClient(accounts, snaps), shut = () => setAdding(undefined), what = tab === 'accounts' ? 'account' : 'reading'
  return (
    <div className="ws-sheet ws-work pv-page">
      <Head title={t.title}>{accounts.length ? <Do icon={<Plus aria-hidden="true" />} label={what === 'account' ? t.addAccount : t.addReading} onClick={() => setAdding(what)} /> : null}</Head>
      {!accounts.length ? <Nothing under scene="market-stall" title={list.length ? t.empty : t.noClients} line={list.length ? t.emptyLine : t.noClientsLine}>{list.length ? <Button onClick={() => setAdding('account')}>{t.addAccount}</Button> : null}</Nothing> : <>
        <PageTabs label={t.title} at={tab} all={[{ id: 'posts', label: t.tabPosts, href: to('post-views') }, { id: 'accounts', label: t.tabAccounts, href: to('post-views', 'accounts') }]} />
        {tab === 'accounts' ? <Accounts /> : <Posts client={client} />}
      </>}
      <Opened open={!!adding} onClose={shut} title={adding === 'account' ? t.addAccount : t.addReading}>{adding === 'account' ? <NewAccount onDone={shut} /> : adding ? <NewReading client={client} onDone={shut} /> : null}</Opened>
    </div>
  )
}
