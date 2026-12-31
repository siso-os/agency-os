// origin: siso build. Client drive. The address says where one is: client-drive, client-drive/<client>, client-drive/<client>/all, client-drive/<client>/away, client-drive/<client>/<file>.
import { useMemo, useState } from 'react'
import { CheckCheck, Upload } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { ClientPick, useClients } from '../base/clients.tsx'
import { Do } from '../base/do.tsx'
import { PageTabs } from '../base/list.tsx'
import { Nothing, NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { AddFiles } from './add.tsx'
import { Files } from './files.tsx'
import { calledOf, lastDrive, shelvesOf, type Shelf } from './look.ts'
import { OneFile } from './one.tsx'
import { lookAtAll } from './acts.ts'
import { useT } from './words.ts'
import './client-drive.css'

export default function ClientDrive({ path: [who, at] }: { path: string[] }) {
  const t = useT(), box = useBox(), { list } = useClients(), items = useAll('driveitem'), marks = useAll('drivemark'), [adding, setAdding] = useState(false)
  const client = (who && list.some((one) => one.id === who) ? who : lastDrive(items)) ?? list[0]?.id ?? '', shelf: Shelf = at === 'all' || at === 'away' ? at : 'new', one = at && at === shelf ? undefined : box.one('driveitem', at)
  const shelves = useMemo(() => shelvesOf(items, marks, client, box.me), [items, marks, client, box.me])
  if (at && at !== shelf && one?.client !== client) return <NotHere title={t.gone} back={['client-drive']} backLabel={t.backTo} />
  const tab = (id: Shelf, label: string) => ({ id, label: shelves[id].length ? `${label} ${shelves[id].length}` : label, href: id === 'new' ? to('client-drive', client) : to('client-drive', client, id) })
  return (
    <div className="ws-sheet ws-work cd-page">
      <Head title={t.title}>{!client ? null : <>{shelf === 'new' && shelves.new.length > 1 ? <Do data-quiet="" icon={<CheckCheck aria-hidden="true" />} label={t.lookedAll} onClick={() => lookAtAll(box, client)} /> : null}<Do icon={<Upload aria-hidden="true" />} label={t.add} onClick={() => setAdding(true)} /></>}</Head>
      {!client ? <Nothing under scene="stock-room" title={t.noClients} line={t.noClientsLine} /> : <>
        <div className="cd-pick"><ClientPick always list={list} value={client} onPick={(id) => { if (id) go('client-drive', id) }} /></div>
        <PageTabs label={t.title} at={shelf} all={[tab('new', t.tabNew), tab('all', t.tabAll), tab('away', t.tabAway)]} />
        <Files onAll={() => go('client-drive', client, 'all')} shelf={shelf} rows={shelves[shelf]} any={shelves.all.length > 0} onOpen={(id) => go('client-drive', client, id)} />
      </>}
      <Opened open={!!one} onClose={() => go('client-drive', client)} title={one ? calledOf(box, one) : ''}>{one ? <OneFile key={one.id} one={one} /> : null}</Opened>
      <Opened open={adding} onClose={() => setAdding(false)} title={t.add}>{adding ? <AddFiles client={client} onDone={() => { setAdding(false); go('client-drive', client) }} /> : null}</Opened>
    </div>
  )
}
