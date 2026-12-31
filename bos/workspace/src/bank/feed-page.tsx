// origin: siso build. The bank that reports itself, on a page of its own: which account has a door, how it goes, and the shape anybody can send.
import { useState, type FormEvent } from 'react'
import { Check, ClipboardCopy, KeyRound, Landmark, Send, Trash2 } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox, useMe, useHouse } from '../base/box.ts'
import { automatic } from './auto.ts'
import { isOwner } from '../base/line.ts'
import { to, when } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { HEADS, tryBody, type FeedKind, type Feeding, type Tried } from './feed.ts'
import { useF } from './feed-words.ts'
import { useFeeds } from './use-feeds.ts'
import './feed.css'

const fill = (words: string, given: Record<string, string>) => words.replace(/\{(\w+)\}/g, (_, name: string) => given[name] ?? '')
export function FeedPage() {
  const t = useF(), { had, does, busy } = useFeeds(), accounts = useAll('account'), [made, setMade] = useState<{ feed: Feeding; key: string } | null>(null), [tried, setTried] = useState<(Tried & { id: string }) | null>(null), [kind, setKind] = useState<FeedKind>('plain'), { toast } = useToast()
  if (!had) return null
  const { ready, all } = had, make = async (account: string, by: FeedKind, own?: string) => { const got = await does('make', (feeds) => feeds.make(account, by, own)); if (got) { setMade(got); setTried(null) } }, free = accounts.filter((one) => !all.some((each) => each.account === one.id))
  return (
    <div className="ws-feed">
      <p className="ws-bank-why">{t.line}</p>
      {all.length ? <ul className="ws-feed-all">{all.map((one) => <Row key={one.id} one={one} name={accounts.find((each) => each.id === one.account)?.name ?? ''} currency={accounts.find((each) => each.id === one.account)?.currency ?? ''} tried={tried?.id === one.id ? tried : undefined} busy={!!busy} onTry={async () => { const got = await does('try', (feeds) => feeds.try(one.id)); if (got) setTried({ ...got, id: one.id }) }} onKey={() => void make(one.account, one.kind)} onEnd={async () => { await does('end', (feeds) => feeds.end(one.id)); setMade(null); toast({ title: t.ended }) }} />)}</ul> : null}
      {made ? <Once made={made} onDone={() => setMade(null)} /> : !ready ? <p role="status">{t.sealed}</p> : !accounts.length ? <p>{t.nobody}</p> : free.length ? <Add key={all.length} accounts={free} kind={kind} onKind={setKind} busy={!!busy} onMake={make} first={!all.length} /> : null}
      <Shape kind={made?.feed.kind ?? all[0]?.kind ?? kind} account={accounts.find((one) => one.id === (made?.feed.account ?? all[0]?.account)) ?? accounts[0]} />
    </div>
  )
}

function Row({ one, name, currency, tried, busy, onTry, onKey, onEnd }: { one: Feeding; name: string; currency: string; tried?: Tried; busy: boolean; onTry: () => void; onKey: () => void; onEnd: () => void }) {
  const t = useF(), box = useBox(), owner = isOwner(useMe()), account = box.one('account', one.account)
  return (
    <li>
      <Landmark aria-hidden="true" /><div><b>{name}</b><p>{one.kind === 'sepay' ? t.sepay : t.plain}. {one.last ? <>{fill(t.many, { n: String(one.many) })}, {fill(t.heard, { when: when(one.last) })}</> : t.never}</p>
        {owner && account ? <div className="ws-feed-auto">
          <Switch label={t.auto} checked={automatic(account)} onCheckedChange={autoFeed => box.patch('account', account.id, { autoFeed })} />
          <p>{automatic(account) ? <a href={to('money', 'bank', 'lines', 'auto')}>{t.automatic}</a> : t.manual} · {t.review}</p>
        </div> : null}
        {one.quiet ? <p data-bad="">{fill(t.quiet, { n: String(Math.floor(one.quiet / 86_400_000)) })}</p> : null}{one.wrong && !tried?.ok ? <p data-bad="">{fill(t.wrong, { when: when(one.wrong.at), why: t[one.wrong.why] })}</p> : null}
        {tried ? <p role="status" data-ok={tried.ok || undefined} data-bad={tried.ok ? undefined : ''}>{tried.ok && tried.line ? fill(t.works, { day: dayWords(tried.line.on), sum: minor(tried.line.cents, currency, undefined, true), words: tried.line.words }) : fill(t.turned, { why: t[tried.why ?? 'read'] })}</p> : null}</div>
      <span><Button variant="outline" size="sm" disabled={busy} onClick={onTry}><Send aria-hidden="true" />{t.try}</Button><button type="button" className="ws-quiet" disabled={busy} title={t.opens} onClick={onKey}><KeyRound aria-hidden="true" />{t.again}</button><button type="button" className="ws-quiet" disabled={busy} aria-label={`${t.end}: ${name}`} onClick={onEnd}><Trash2 aria-hidden="true" /></button></span>
    </li>
  )
}
function Copied({ label, text, secret }: { label: string; text: string; secret?: boolean }) {
  const t = useF(), [done, setDone] = useState(false)
  return <div><span>{label}</span><code data-secret={secret || undefined}>{text}</code><Button variant="outline" size="sm" aria-label={`${t.copy}: ${label}`} onClick={() => void navigator.clipboard.writeText(text).then(() => setDone(true), () => {})}>{done ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{done ? t.copied : t.copy}</Button></div>
}
function Once({ made, onDone }: { made: { feed: Feeding; key: string }; onDone: () => void }) {
  const t = useF()
  return <section className="ws-feed-once" role="status"><p>{t.once}</p><Copied label={t.at} text={location.origin + made.feed.path} /><Copied label={t.key} text={made.key} secret /><Button onClick={onDone}>{t.shut}</Button></section>
}
function Add({ accounts, kind, onKind, busy, onMake, first }: { accounts: { id: string; name: string; number?: string }[]; kind: FeedKind; onKind: (kind: FeedKind) => void; busy: boolean; onMake: (account: string, kind: FeedKind, own?: string) => void; first: boolean }) {
  const t = useF(), [account, setAccount] = useState(accounts[0]!.id), bare = kind === 'sepay' && !accounts.find((one) => one.id === account)?.number
  const send = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onMake(account, kind, String(new FormData(event.currentTarget).get('key') ?? '').trim() || undefined) }
  return (
    <form className="ws-feed-add" onSubmit={send}>
      {first ? null : <h2>{t.add}</h2>}
      <PickOne
        label={t.which}
        showLabel
        value={account}
        onChange={setAccount}
        options={accounts.map((one) => ({ value: one.id, label: one.name, hint: one.number }))}
      />
      <PickOne
        label={t.who}
        showLabel
        plain
        value={kind}
        onChange={(value) => onKind(value as FeedKind)}
        options={[{ value: 'plain', label: t.plain }, { value: 'sepay', label: t.sepay }]}
      />
      <label><span>{t.own}</span><input className="ws-box" name="key" type="password" autoComplete="off" minLength={24} maxLength={200} placeholder={t.ownHint} /></label>
      {bare ? <p data-bad="">{t.noNumber}</p> : null}
      <Button type="submit" disabled={busy || bare}><KeyRound aria-hidden="true" />{t.make}</Button>
    </form>
  )
}
/** What a sender has to write, with this very account in it. */
function Shape({ kind, account }: { kind: FeedKind; account?: { number?: string; currency: string } }) {
  const t = useF(), { currency } = useHouse(), day = dayKey(Date.now()), of = account ?? { currency }, { time, sign } = HEADS[kind]
  const body = kind === 'sepay' ? tryBody('sepay', of, day) : JSON.stringify({ ...(of.number ? { account: of.number } : {}), lines: [{ id: '20417', day, amount: '125.00', words: 'INV-1042', who: 'Rosa Weber' }], balance: { day, amount: '8410.00' } }, null, 2)
  return (
    <section className="ws-feed-shape"><h2>{t.how}</h2><p>{kind === 'sepay' ? t.howSepay : t.howPlain}</p>
      <h3>{t.headers}</h3><pre tabIndex={0}>{`content-type: application/json\n${time}: ${Math.floor(Date.now() / 1000)}\n${sign}: sha256=HMAC-SHA256(key, time + "." + body)`}</pre>
      <h3>{t.body}</h3><pre tabIndex={0}>{body}</pre>
      <ul>{(kind === 'sepay' ? [t.yes, t.alone] : [t.idLine, t.signLine, t.balanceLine, t.yes, t.alone]).map((one) => <li key={one}>{one}</li>)}</ul>
    </section>
  )
}
