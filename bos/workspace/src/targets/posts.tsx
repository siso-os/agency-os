// origin: siso build. The posts for clients: planned, out, looked at by somebody else, taken down.
import { useState } from 'react'
import { DataTable, MoreMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, StatusBadge } from '@siso-blocks/bos/ui'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { Two } from '../base/list.tsx'
import { fill } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { formatDate } from '../base/words.ts'
import { lookedAt, takenDown } from './acts.ts'
import type { ClientPost } from './kinds.ts'
import { FORMS } from './kept.ts'
import { newestPosts, waitsForLook } from './look.ts'
import { Out } from './new-post.tsx'
import { useTell } from './use-tell.ts'
import { POST_TONE, useT } from './words.ts'

export function Posts() {
  const t = useT(), box = useBox(), tell = useTell(), people = usePeople(), { name } = useClients(), all = useAll('clientpost'), snaps = useAll('viewsnap'), [out, setOut] = useState<ClientPost>()
  if (!all.length) return <Nothing under scene="studio-set" title={t.noPosts} line={t.noPostsLine} />
  const columns: DeskColumn<ClientPost>[] = [
    { id: 'post', header: t.post, sortable: false, value: (one) => one.words, cell: (one) => <Two top={one.link ? <a className="tg-link" href={one.link} target="_blank" rel="noreferrer">{one.words}</a> : one.words} under={[name(one.client), box.one('viewaccount', one.account)?.handle, one.on ? formatDate(one.on) : ''].filter(Boolean).join(' · ')} /> },
    { id: 'form', header: t.form, sortable: false, priority: 3, value: (one) => one.form, cell: (one) => FORMS.map((form) => (form === one.form ? t[`form${form}`] : '')).join('') },
    { id: 'state', header: t.state, sortable: false, phone: 'sub', value: (one) => t[one.state], cell: (one) => { const waits = waitsForLook(one, snaps); return <StatusBadge tone={waits ? 'warn' : POST_TONE[one.state]}>{waits ? t.waitsCheck : one.state !== 'published' ? t[one.state] : one.checked ? fill(t.checked, { who: people.get(one.checked.by)?.name ?? '–' }) : t.read}</StatusBadge> } },
    { id: 'do', header: '', sortable: false, phone: 'end', cell: (one) => <span className="tg-do">{waitsForLook(one, snaps) && one.by !== box.me ? <Button variant="outline" onClick={() => tell(lookedAt(box, one))}>{t.check}</Button> : one.state === 'draft' || one.state === 'scheduled' ? <Button variant="outline" onClick={() => setOut(one)}>{t.itsOut}</Button> : null}<MoreMenu items={[...(one.state === 'published' ? [{ id: 'down', label: t.takeDown, onSelect: () => tell(takenDown(box, one)) }] : []), { id: 'out', label: t.remove, onSelect: () => box.drop('clientpost', one.id) }]} /></span> },
  ]
  return <><DataTable<ClientPost> label={t.tabPosts} columns={columns} rows={newestPosts(all)} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" />
    <Dialog open={!!out} onOpenChange={(next) => { if (!next) setOut(undefined) }}><DialogContent><DialogHeader><DialogTitle>{t.itsOut}</DialogTitle></DialogHeader>{out ? <Out one={out} onDone={() => setOut(undefined)} /> : null}</DialogContent></Dialog></>
}
