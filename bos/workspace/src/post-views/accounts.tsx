// origin: siso build. The accounts of the clients: whose each is, when it was read last, and whether it is counted.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { ActionFoot, DataTable, RowMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SearchSelect, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { ClientPick, useClients } from '../base/clients.tsx'
import { Two } from '../base/list.tsx'
import { when } from '../base/words.ts'
import { addAccount, setAccount } from './acts.ts'
import type { ViewAccount } from './kinds.ts'
import { healthOf } from './look.ts'
import { SUPPORTED_PLATFORMS, type PostViewsErrorCode, type SocialPlatform } from './model.ts'
import { NAMES, STATE_TONE, useT, wrongSays } from './words.ts'

function useTell() { const { toast } = useToast(), { lang } = useHouse(); return (wrong: PostViewsErrorCode | undefined) => { if (wrong) toast({ type: 'error', title: wrongSays(wrong, lang === 'vi') }); return !wrong } }
export function Accounts() {
  const t = useT(), box = useBox(), tell = useTell(), { name } = useClients(), all = useAll('viewaccount'), snaps = useAll('viewsnap'), now = useNow(60_000), health = useMemo(() => healthOf(all, snaps, now), [all, snaps, now])
  const columns: DeskColumn<ViewAccount>[] = [
    { id: 'handle', header: t.account, sortable: false, value: (one) => one.handle, cell: (one) => <Two top={<span translate="no">{one.handle}</span>} under={`${NAMES[one.platform]} · ${name(one.client)}`} /> },
    { id: 'read', header: t.read, sortable: false, priority: 2, cell: (one) => { const seen = health.get(one.id); return <span className={seen?.stale ? 'text-warn-ink' : 'text-muted-foreground'}>{seen?.last ? when(seen.last) : t.never}</span> } },
    { id: 'state', header: t.state, sortable: false, phone: 'end', value: (one) => t[one.status], cell: (one) => { const late = one.status === 'connected' && health.get(one.id)?.stale; return <StatusBadge tone={late ? 'warn' : STATE_TONE[one.status]}>{late ? t.stale : t[one.status]}</StatusBadge> } },
    { id: 'more', header: '', sortable: false, phone: 'menu', cell: (one) => one.status === 'disconnected' ? null : <RowMenu items={[one.status === 'paused' ? { id: 'on', label: t.resume, onSelect: () => tell(setAccount(box, one, 'connected')) } : { id: 'rest', label: t.pause, onSelect: () => tell(setAccount(box, one, 'paused')) }, { id: 'end', label: t.end, separated: true, onSelect: () => tell(setAccount(box, one, 'disconnected')) }]} /> },
  ]
  return <DataTable<ViewAccount> label={t.tabAccounts} columns={columns} rows={all} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" />
}
export function NewAccount({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), tell = useTell(), { list } = useClients(), [client, setClient] = useState(''), [platform, setPlatform] = useState<SocialPlatform>('instagram'), [handle, setHandle] = useState(''), ready = !!client && !!handle.trim()
  return (
    <form className="pv-form" onSubmit={(event) => { event.preventDefault(); if (ready && tell(addAccount(box, { client, platform, handle }))) onDone() }}>
      <ClientPick list={list} value={client} onPick={setClient} />
      <SearchSelect label={t.platform} options={SUPPORTED_PLATFORMS.map((one) => ({ value: one, label: NAMES[one] }))} value={platform} onValueChange={(next) => { if (next) setPlatform(next as SocialPlatform) }} />
      <Field label={t.handle} help={t.handleHelp}>{(part) => <Input {...part} value={handle} maxLength={80} autoCapitalize="none" spellCheck={false} onChange={(event) => setHandle(event.target.value)} />}</Field>
      <ActionFoot stick note={ready ? undefined : t.accountNeeds}><Button type="submit" disabled={!ready}>{t.add}</Button></ActionFoot>
    </form>
  )
}
