// origin: siso build. One automation. It reads as a sentence down the page, and every underlined word of it can be pressed. Beside it
// what it would do with a real row (including both roads of a fork), and each run shown as a step-by-step road.
import { useState, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronDown, Copy, Ellipsis, Funnel, KeyRound, Trash2 } from 'lucide-react'
import { Button, Switch, TimeBox } from '@siso-blocks/bos/ui'
import { RepeatPicker } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { type Rule, type Table, type When } from '../base/model.ts'
import { EditName } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, when as whenSaid, words } from '../base/words.ts'
import { today } from '../checks/rounds.ts'
import { newKey } from '../doors/keys.ts'
import { stockOf } from '../stock/stock.ts'
import { Tests } from '../tables/menus.tsx'
import { allActs, canDo, factsOf, isWhole } from './run.ts'
import { turn } from './rules.tsx'
import { RunRoad, TryIt } from './road.tsx'
import { daysSaid, namesOf, Said, Tile, useRuleWords, useSayRule, WHEN_ICON, WHENS } from './say.tsx'
import { StepList, usePicks, Value } from './steps.tsx'

const useT = words(
  {
    all: 'Automations', on: 'On', off: 'Off', only: 'Only if', addTest: 'Only if …', more: 'More', bin: 'Delete it',
    change: 'What sets it off', name: 'What is it called?', whole: 'Something is still open',
    hookUrl: 'The address to send to', hookOpen: 'Take unsigned messages too',
    hookOpenLine: 'For apps that cannot sign. Then the address is the key: give it only to that app.',
    hookNew: 'New address', hookFirst: 'Let that app send one message first. The names of its fields then stand below, ready to press.',
    hookHint: 'Every message is signed: X-Hook-Signature, HMAC-SHA256.', hookSecret: 'New signing key',
    hookOnce: 'Shown once. Keep it safe:', copy: 'Copy', copied: 'Copied', calls: 'Last 20 messages',
    callsNone: 'Nothing has come or gone yet.', callIn: 'Came in', callOut: 'Sent', callOk: 'arrived',
    callTries: 'tried {n} times', callNext: 'again at {time}',
    y_address: 'needs a full https address', y_inside: 'not an address on the open internet',
    y_redirect: 'it sends us on to another address', y_signature: 'not signed with your key',
    y_json: 'could not be read', y_network: 'it did not answer', y_full: 'too many still wait', y_http: 'it answered {n}',
  },
  {
    all: 'Tự động hoá', on: 'Đang bật', off: 'Đang tắt', only: 'Chỉ khi', addTest: 'Chỉ khi …', more: 'Thêm', bin: 'Xoá',
    change: 'Điều gì khởi động', name: 'Tên là gì?', whole: 'Còn chỗ chưa điền',
    hookUrl: 'Địa chỉ để gửi tới', hookOpen: 'Nhận cả tin không ký',
    hookOpenLine: 'Dành cho ứng dụng không ký được. Khi đó địa chỉ chính là chìa khoá: chỉ đưa cho ứng dụng ấy.',
    hookNew: 'Đổi địa chỉ', hookFirst: 'Hãy để ứng dụng ấy gửi một tin trước. Tên các trường của tin sẽ hiện bên dưới để bấm chọn.',
    hookHint: 'Mỗi tin đều được ký: X-Hook-Signature, HMAC-SHA256.', hookSecret: 'Tạo khoá ký mới',
    hookOnce: 'Chỉ hiện một lần. Hãy cất kỹ:', copy: 'Sao chép', copied: 'Đã sao chép', calls: '20 tin gần nhất',
    callsNone: 'Chưa có tin nào đến hoặc đi.', callIn: 'Nhận', callOut: 'Gửi', callOk: 'đã đến',
    callTries: 'đã thử {n} lần', callNext: 'thử lại lúc {time}',
    y_address: 'cần địa chỉ https đầy đủ', y_inside: 'không phải địa chỉ trên internet',
    y_redirect: 'bên kia chuyển sang địa chỉ khác', y_signature: 'không ký bằng khoá của bạn',
    y_json: 'không đọc được', y_network: 'bên kia không trả lời', y_full: 'còn quá nhiều tin đang chờ', y_http: 'bên kia trả lời {n}',
  },
)
const DAYS = [-30, -14, -7, -3, -2, -1, 0, 1, 2, 3, 7, 14, 30]

export function RulePage({ rule }: { rule: Rule }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), said = useSayRule()
  const ran = useAll('ran').filter((one) => one.rule === rule.id).sort((a, z) => z.at - a.at)
  const tables = useAll('table'), whole = isWhole(box, rule)
  useAll('row'); useAll('person'); useAll('order')
  const set = (part: Partial<Rule>) => box.patch('rule', rule.id, { ...part, at: Date.now() })
  const table = 'table' in rule.when ? tables.find((one) => one.id === (rule.when as { table: string }).table) : undefined
  const names = factsOf(box, rule, lang)
  const hasHooks = rule.when.is === 'hook' || allActs(rule.then).some((act) => act.do === 'send') || !!rule.calls?.length

  return (
    <div className="ws-sheet ws-rule">
      <header>
        <a data-up="" className="ws-quiet" href={to('rules')}><ArrowLeft aria-hidden="true" />{t.all}</a>
        <div>
          <h1><EditName value={rule.name ?? ''} label={t.name} placeholder={said(rule)} onChange={(name) => set({ name: name || undefined })} /></h1>
          <span className="ws-rule-on" data-on={rule.on || undefined} title={whole ? undefined : t.whole}>
            <Switch checked={rule.on} disabled={!whole && !rule.on} label={rule.on ? t.on : t.off} onCheckedChange={(on: boolean) => turn(box, rule, on)} />
          </span>
          <Pop label={t.more} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>
            <button type="button" data-danger="" onClick={() => { go('rules'); box.drop('rule', rule.id) }}><Trash2 aria-hidden="true" />{t.bin}</button>
          </Pop>
        </div>
      </header>
      <div className="ws-rule-in">
        <ol className="ws-rule-flow">
          <li>
            <Tile of={WHEN_ICON[rule.when.is]} />
            <div>
              <WhenLine rule={rule} table={table} onChange={(next) => set({ when: next, tests: 'table' in next && 'table' in rule.when && next.table === rule.when.table ? rule.tests : [], then: rule.then.filter((one) => canDo({ when: next }, one.do)) })} />
            </div>
          </li>
          {table ? rule.tests.length ? (
            <li>
              <i className="ws-tile" aria-hidden="true"><Funnel /></i>
              <div><p>{t.only}</p><Tests table={table} tests={rule.tests} any={rule.any} left={['mine', 'team']} onChange={set} /></div>
            </li>
          ) : (
            <li data-add="">
              <button type="button" className="ws-quiet" onClick={() => { const field = table.fields.find((one) => one.type === 'choice') ?? table.fields[0]!; set({ tests: [{ field: field.id, is: field.type === 'choice' ? 'is' : 'filled' }] }) }}><Funnel aria-hidden="true" />{t.addTest}</button>
            </li>
          ) : null}
          <StepList rule={rule} acts={rule.then} table={table} names={names} onChange={(then) => set({ then })} />
        </ol>
        <aside>
          {ran.some((one) => one.state === 'waiting' || one.state === 'running' || one.state === 'failed') ? (
            <><RunRoad runs={ran} /><TryIt rule={rule} /></>
          ) : (
            <><TryIt rule={rule} /><RunRoad runs={ran} /></>
          )}
          {hasHooks ? <HookCalls rule={rule} /> : null}
        </aside>
      </div>
    </div>
  )
}

function WhenLine({ rule, table, onChange }: { rule: Rule; table?: Table; onChange: (next: When) => void }) {
  const box = useBox(), t = useT(), w = useRuleWords(), pick = usePicks(), { when } = rule
  const names = namesOf(box, w, rule, when, () => '')
  const stockTables = box.all('table').filter((one) => !!stockOf(one))
  const own = table?.id ?? (when.is === 'low' ? stockTables[0]?.id : pick.tables[0]?.id) ?? ''
  const start = (is: When['is']): When => {
    const of = box.one('table', is === 'low' ? stockTables[0]?.id ?? own : own)
    const field = (test: (one: Table['fields'][number]) => boolean) => of?.fields.find(test)?.id ?? of?.fields[0]?.id ?? ''
    if (is === 'added') return { is, table: own }
    if (is === 'low') return { is, table: stockTables[0]?.id ?? own }
    if (is === 'becomes') return { is, table: own, field: field((one) => one.type === 'choice') }
    if (is === 'day') return { is, table: own, field: field((one) => one.type === 'date'), days: -1 }
    if (is === 'round') return { is, repeat: { every: 'week', days: [1] }, start: today(), time: '09:00' }
    if (is === 'said' || is === 'writes') return { is, words: '' }
    if (is === 'hook') return { is, key: newKey() }
    return { is }
  }
  const set = (part: object) => onChange({ ...when, ...part } as When)
  const field = (kinds?: (one: { id: string }) => boolean) => 'field' in when ? <Fill label={w.k_becomes} said={names.field || w.choose} items={pick.fields(table).filter(kinds ?? (() => true))} chosen={[when.field]} onPick={(id) => set({ field: id, ...(when.is === 'becomes' ? { value: undefined } : {}) })} /> : null
  const dates = new Set(table?.fields.filter((one) => one.type === 'date').map((one) => one.id))
  const tableItems = when.is === 'low' ? pick.tables.filter((one) => stockTables.some((s) => s.id === one.id)) : pick.tables
  const parts: Record<string, ReactNode> = {
    table: <Fill label={w.k_added} said={names.table || w.choose} items={tableItems.length ? tableItems : pick.tables} chosen={[own]} onPick={(id) => { const next = box.one('table', id)!; set({ table: id, ...('field' in when ? { field: next.fields.find((one) => (when.is === 'day' ? one.type === 'date' : one.type === 'choice'))?.id ?? '', ...(when.is === 'becomes' ? { value: undefined } : {}) } : {}) }) }} />,
    field: field(when.is === 'day' ? (one) => dates.has(one.id) : undefined),
    value: when.is === 'becomes' ? <Value table={table} field={when.field} value={when.value} or={w.any} onChange={(value) => set({ value: Array.isArray(value) && !value.length ? undefined : value })} /> : null,
    days: when.is === 'day' ? <Fill label={w.k_day} said={daysSaid(w, when.days)} items={DAYS.map((one) => ({ id: String(one), label: daysSaid(w, one) }))} chosen={[String(when.days)]} onPick={(id) => set({ days: Number(id) })} /> : null,
    time: when.is === 'round' ? <TimeBox className="ws-fill" aria-label={w.k_round} required value={when.time} onChange={(event) => { if (event.target.value) set({ time: event.target.value }) }} /> : null,
    repeat: null,
    words: when.is === 'said' || when.is === 'writes' ? <input className="ws-fill" aria-label={w[`k_${when.is}`]} value={when.words} placeholder={when.is === 'writes' ? w.anyWords : '…'} onChange={(event) => set({ words: event.target.value })} /> : null,
    only: when.is === 'writes' ? <Fill label={w.k_writes} said={names.only} items={[{ id: '', label: w.always }, { id: 'first', label: w.first }, { id: 'closed', label: w.closed }]} chosen={[when.only ?? '']} onPick={(id) => set({ only: id || undefined })} /> : null,
    room: when.is === 'said' ? <Fill label={w.anyRoom} said={names.room} items={[{ id: '', label: w.anyRoom }, ...pick.rooms]} chosen={[when.room ?? '']} onPick={(id) => set({ room: id || undefined })} /> : null,
  }
  return <>
    <p><Pop label={t.change} trigger={<button type="button" className="ws-fill" data-kind="">{w.when}<ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.change} find={false} chosen={[when.is]} items={WHENS.map((one) => ({ id: one, label: w[`k_${one}`], mark: <Tile of={WHEN_ICON[one]} size={30} /> }))} onPick={(id) => { if (id !== when.is) onChange(start(id as When['is'])); close() }} />}</Pop> <Said text={w[when.is].replace(', {repeat}', '')} parts={parts} /></p>
    {when.is === 'round' ? <RepeatPicker value={when.repeat} start={when.start} onChange={(repeat) => set({ repeat, start: today() })} /> : null}
    {when.is === 'hook' ? <HookBox rule={rule} when={when} /> : null}
  </>
}

function HookBox({ rule, when }: { rule: Rule; when: Extract<When, { is: 'hook' }> }) {
  const box = useBox(), { source } = box, t = useT(), [copied, setCopied] = useState(false), [secret, setSecret] = useState(''), [busy, setBusy] = useState(false)
  const url = `${typeof location !== 'undefined' && location.origin !== 'null' ? location.origin : ''}/in/hook/${when.key}`
  const copy = () => { void navigator.clipboard?.writeText(url).then(() => setCopied(true), () => setCopied(false)) }
  const mint = async () => { if (!source.hooks) return; setBusy(true); try { const one = await source.hooks.secret(rule.id); setSecret(one.secret) } finally { setBusy(false) } }
  const set = (part: Partial<typeof when>) => { setCopied(false); box.patch('rule', rule.id, { when: { ...when, ...part } }) }
  return (
    <div className="ws-hook-box">
      <small>{t.hookUrl}</small>
      <div><input className="ws-box" readOnly value={url} aria-label={t.hookUrl} onFocus={(event) => event.target.select()} /><Button variant="outline" size="sm" onClick={copy}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? t.copied : t.copy}</Button></div>
      <div className="ws-hook-open"><Switch checked={!!when.open} label={t.hookOpen} onCheckedChange={(open) => set({ open: open || undefined })} /><small>{when.open ? t.hookOpenLine : t.hookHint}</small></div>
      <nav>{source.hooks && !when.open ? <Button variant="outline" size="sm" disabled={busy} onClick={() => void mint()}><KeyRound aria-hidden="true" />{t.hookSecret}</Button> : null}<button type="button" className="ws-quiet" onClick={() => set({ key: newKey() })}>{t.hookNew}</button></nav>
      {rule.calls?.some((one) => one.names?.length) ? null : <small>{t.hookFirst}</small>}
      {secret && !when.open ? <p className="ws-hook-secret" role="status"><small>{t.hookOnce}</small><code>{secret}</code></p> : null}
    </div>
  )
}

function HookCalls({ rule }: { rule: Rule }) {
  const t = useT(), calls = (rule.calls ?? []).slice(0, 20), why = (one: NonNullable<Rule['calls']>[number]) => one.why?.startsWith('http_') ? t.y_http.replace('{n}', one.why.slice(5)) : (t as Record<string, string>)[`y_${one.why}`] ?? t.y_network
  return (
    <section>
      <h2>{t.calls}</h2>
      {calls.length ? (
        <ul className="ws-hook-calls">
          {calls.map((one) => (
            <li key={one.id} data-ok={one.ok || undefined} data-waits={one.next ? '' : undefined}>
              <time dateTime={new Date(one.at).toISOString()}>{whenSaid(one.at)}</time>
              <b>{one.dir === 'in' ? t.callIn : t.callOut} · {one.ok ? t.callOk : why(one)}</b>
              {one.next || (one.tries ?? 0) > 1 ? <small>{[(one.tries ?? 0) > 1 ? t.callTries.replace('{n}', String(one.tries)) : '', one.next ? t.callNext.replace('{time}', whenSaid(one.next)) : ''].filter(Boolean).join(' · ')}</small> : null}
            </li>
          ))}
        </ul>
      ) : <p className="ws-none">{t.callsNone}</p>}
    </section>
  )
}
