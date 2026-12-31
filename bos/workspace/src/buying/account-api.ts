import { isOwner } from '../base/line.ts'
import { newId, type Change } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import type { ScopedSecrets, ServerHere } from '../base/server-kind.ts'
import type { Seal } from '../server/seal.ts'
import type { Keep } from '../server/sql.ts'
import { changeBank, emptyBank, finance, type Accounts, type Action } from './accounts.ts'

// Run under the server's write lock. The revision points to an immutable sealed value.
// Old revisions can never replace newer instructions by retrying a request.
export async function bankCall(
  here: ServerHere,
  who: string,
  secrets: ScopedSecrets,
  input: Record<string, unknown>,
  save: (changes: Change[]) => Promise<boolean>,
): Promise<Response> {
  const reply = (status: number, body: object = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
  if (!finance(here, here.one('person', who))) return reply(403)
  if (!secrets.ready) return reply(503)
  const seller = input.seller
  if (typeof seller !== 'string' || !here.one('row', seller)) return reply(404)
  const had = here.one('supplierBank', seller) ?? null
  const before = had ?? emptyBank(seller)
  if (input.revision !== before.revision) return reply(409)
  const key = (revision: string) => encodeURIComponent(seller) + '/' + revision
  const opened = before.revision ? await secrets.get(key(before.revision)) : '{}'
  if (!opened) return reply(503)
  const values: Accounts = JSON.parse(opened)
  if (input.action === 'read') {
    const account = before.accounts.find(a => a.id === input.id)
    return account ? reply(200, values[account.id]!) : reply(404)
  }
  const result = changeBank(before, values, input as Action, who, Date.now())
  if (typeof result === 'string') return reply(result === 'same' ? 200 : result === 'invalid' ? 422 : 409, { result })
  const { bank, details } = result
  await secrets.put(key(bank.revision), JSON.stringify(details))
  const label = bank.last ? ' •••• ' + bank.last : ''
  const words = here.one('house', 'house')?.lang === 'vi' ? 'Đã cập nhật tài khoản nhà cung cấp' : 'Supplier bank details updated'
  const changes: Change[] = [
    { id: newId(), of: 'supplierBank', item: seller, was: had, now: bank, by: who, at: bank.at },
    ...here.all('person')
      .filter(owner => isOwner(owner) && owner.id !== who)
      .map((owner): Change => {
        const id = newId()
        return { id: newId(), of: 'notice', item: id, was: null, now: { id, to: owner.id, by: who, at: bank.at, words: words + label, on: { of: 'row', id: seller } }, by: who, at: bank.at }
      }),
  ]
  await save(changes)
  return reply(200, { revision: bank.revision })
}

export async function bankRequest(box: Box, who: string, keep: Pick<Keep,'secrets'>, seal: Seal, input: Record<string, unknown>) {
  const secrets: ScopedSecrets = {
    get ready() { return seal.ready },
    async get(k) { const name = 'supplier-bank/' + k; const raw = await keep.secrets.get(name); return raw ? await seal.open(name, raw) : null },
    async put(k, value) { const name = 'supplier-bank/' + k; await keep.secrets.put(name, await seal.shut(name, value)) },
  }
  return bankCall(box, who, secrets, input, async (changes) => {
    box.together(() => { for (const c of changes) if (c.now) box.put(c.of, c.now) })
    await box.settled()
    return true
  })
}
