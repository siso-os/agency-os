// origin: siso build. Post targets. The address says where one is: targets, targets/<target>, targets/posts.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { Do } from '../base/do.tsx'
import { PageTabs } from '../base/list.tsx'
import { monthSays } from '../base/month-pick.tsx'
import { Nothing, NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { Targets } from './month.tsx'
import { NewPost } from './new-post.tsx'
import { NewTarget } from './new.tsx'
import { OneTarget } from './one.tsx'
import { Posts } from './posts.tsx'
import { useT } from './words.ts'
import './targets.css'

export default function TargetsPage({ path: [at] }: { path: string[] }) {
  const t = useT(), box = useBox(), { name } = useClients(), accounts = useAll('viewaccount'), [adding, setAdding] = useState(false); useAll('posttarget')
  const tab = at === 'posts' ? 'posts' : 'targets', one = tab === 'targets' && at ? box.one('posttarget', at) : undefined, shut = () => setAdding(false), add = tab === 'posts' ? t.addPost : t.addTarget
  if (tab === 'targets' && at && !one) return <NotHere title={t.gone} back={['targets']} backLabel={t.back} />
  return (
    <div className="ws-sheet ws-work tg-page">
      <Head title={t.title}>{accounts.length ? <Do icon={<Plus aria-hidden="true" />} label={add} onClick={() => setAdding(true)} /> : null}</Head>
      {!accounts.length ? <Nothing under scene="road-map" title={t.noAccounts} line={t.noAccountsLine}><Button onClick={() => go('post-views', 'accounts')}>{t.toAccounts}</Button></Nothing> : <>
        <PageTabs label={t.title} at={tab} all={[{ id: 'targets', label: t.tabTargets, href: to('targets') }, { id: 'posts', label: t.tabPosts, href: to('targets', 'posts') }]} />
        {tab === 'posts' ? <Posts /> : <Targets onAdd={() => setAdding(true)} />}
      </>}
      <Opened open={!!one} onClose={() => go('targets')} title={one ? `${name(one.client)}, ${monthSays(one.month)}` : ''}>{one ? <OneTarget one={one} /> : null}</Opened>
      <Opened open={adding} onClose={shut} title={add}>{!adding ? null : tab === 'posts' ? <NewPost onDone={shut} /> : <NewTarget onDone={shut} />}</Opened>
    </div>
  )
}
