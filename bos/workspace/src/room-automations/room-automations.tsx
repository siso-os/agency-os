// origin: siso build. Room automations. The address says where one is: room-automations, room-automations/<rule>, room-automations/rooms.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { PageTabs } from '../base/list.tsx'
import { Nothing, NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { GiveRoom, Rooms } from './rooms.tsx'
import { OneRule } from './one.tsx'
import { Rules } from './list.tsx'
import { RuleForm } from './form.tsx'
import { useT } from './words.ts'
import './room-automations.css'

export default function RoomAutomations({ path: [at] }: { path: string[] }) {
  const t = useT(), box = useBox(), rooms = useAll('clientroom'), rules = useAll('roomrule'), [adding, setAdding] = useState(false)
  const tab = at === 'rooms' || !rooms.length ? 'rooms' : 'rules', one = tab === 'rules' && at ? box.one('roomrule', at) : undefined, add = tab === 'rooms' ? t.giveRoom : t.add, shut = () => setAdding(false)
  if (tab === 'rules' && at && !one) return <NotHere title={t.gone} back={['room-automations']} backLabel={t.back} />
  return (
    <div className="ws-sheet ws-work ra-page">
      <Head title={t.title}>{rooms.length ? <Do icon={<Plus aria-hidden="true" />} label={add} onClick={() => setAdding(true)} /> : null}</Head>
      {!rooms.length ? <Nothing under scene="sorting-letters" title={t.noRooms} line={t.noRoomsLine}><Button onClick={() => setAdding(true)}>{t.giveRoom}</Button></Nothing> : <>
        <PageTabs label={t.title} at={tab} all={[{ id: 'rules', label: t.tabRules, href: to('room-automations') }, { id: 'rooms', label: t.tabRooms, href: to('room-automations', 'rooms') }]} />
        {tab === 'rooms' ? <Rooms /> : rules.length ? <Rules rules={rules} /> : <Nothing under scene="night-desk" title={t.empty} line={t.emptyLine}><Button onClick={() => setAdding(true)}>{t.add}</Button></Nothing>}
      </>}
      <Opened open={!!one} onClose={() => go('room-automations')} title={one?.name ?? ''}>{one ? <OneRule key={one.id} one={one} /> : null}</Opened>
      <Opened open={adding} onClose={shut} title={add}>{!adding ? null : tab === 'rooms' ? <GiveRoom onDone={shut} /> : <RuleForm onDone={shut} />}</Opened>
    </div>
  )
}
