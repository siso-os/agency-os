// origin: workspace. Credentials and the person change share the same SQLite transaction.
// Only after commit may we close live connections (a rejected change must leave them intact).
import type { Person } from '../base/model.ts'
import { onPersonWrite } from './foundation.ts'
import type { Keep, Run, Written } from './sql.ts'

type Departure = { person: string; sessions: { key: string; id: string }[] }
export function onDeparture(keep: Keep, close: (gone: Departure) => void) {
  onPersonWrite(keep, (run, changes) => {
    const departed = revokeDepartures(run, changes)
    return () => { for (const gone of departed) close(gone) }
  })
}

function revokeDepartures(run: Run, changes: Written[]) {
  const departed: Departure[] = []
  for (const { of, item: person, whole } of changes) {
    if (of !== 'person' || (whole && !(whole as Person).left)) continue
    const sessions: Departure['sessions'] = []
    // Use exact ids and prefix boundaries. Keep the external username binding so that
    // another login cannot provision a new workspace identity for the same account.
    const remove = (key: string) => run('DELETE FROM secrets WHERE key = ?', key)
    for (const key of ['word', 'step', 'passkey', 'recovery', 'sso', 'device']) remove(key + '/' + person)
    for (const kind of ['known', 'passkey', 'recovery', 'sso', 'device']) {
      const prefix = kind + '/' + person + '/'
      run('DELETE FROM secrets WHERE substr(key, 1, length(?)) = ?', prefix, prefix)
    }
    // The keys to their own Google calendar (`gcal.ts`): what they let in, where it was read to, and what we wrote there.
    const last = '/' + person
    run("DELETE FROM secrets WHERE key GLOB 'gcal/*' AND substr(key, -length(?)) = ?", last, last)
    const grants = new Set<string>(), chats = new Set<string>()
    const now = Date.now()
    run("DELETE FROM secrets WHERE key GLOB 'denied-link/*' AND CAST(value AS INTEGER) <= ?", now)
    for (const { key, value } of run(`SELECT key, value FROM secrets WHERE
      key GLOB 'session/*' OR key GLOB 'link/*' OR key GLOB 'key/*' OR key GLOB 'phone/*'
      OR key GLOB 'app/*' OR key GLOB 'chat/*'`)) {
      const name = String(key), one = JSON.parse(String(value))
      if (one.person !== person && one.agent !== person && one.by !== person) continue
      if (name.startsWith('session/')) sessions.push({ key: name, id: one.id })
      // Until the original expiry, distinguish a revoked invitation from an expired one.
      // Retain only the digest and expiry, never the person or the invitation.
      if (name.startsWith('link/') && one.until > now)
        run('INSERT OR REPLACE INTO secrets (key, value) VALUES (?, ?)', 'denied-' + name, String(one.until))
      if (name.startsWith('app/')) grants.add(one.id)
      if (name.startsWith('chat/')) chats.add(one.id)
      remove(name)
    }
    for (const { id } of sessions) remove('app-ticket/' + id)
    if (grants.size || chats.size) for (const { key, value } of run("SELECT key, value FROM secrets WHERE key GLOB 'apptoken/*' OR key GLOB 'card/*'")) {
      const one = JSON.parse(String(value))
      if (grants.has(one.grant) || chats.has(one.link)) remove(String(key))
    }
    departed.push({ person, sessions })
  }
  return departed
}

const live = new WeakMap<Request, () => boolean>()
export function guardResponse(request: Request, current: () => boolean) { live.set(request, current) }
export function revoked(request: Request) { return live.get(request)?.() === false }
