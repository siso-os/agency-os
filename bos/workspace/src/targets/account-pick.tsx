// origin: siso build. One account of a client (`post-views/`), by its name and whose it is.
import { SearchSelect } from '@siso-blocks/bos/ui'
import { useAll } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { openAccounts } from './look.ts'
import { useT } from './words.ts'

export function AccountPick({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const t = useT(), { name } = useClients(), all = openAccounts(useAll('viewaccount'))
  return <SearchSelect label={t.account} options={all.map((one) => ({ value: one.id, label: one.handle, hint: name(one.client) }))} value={value || null} onValueChange={(next) => onPick(next ?? '')} />
}
