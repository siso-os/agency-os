// origin: siso build. Plain-sentence step editor for Automations: actions, waits, branches (up to 3 deep), for-each loops, and per-step failure rules.
import { useRef, type ReactNode } from 'react'
import { Plus, ShieldAlert, X } from 'lucide-react'
import { AgentFace, Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Fill } from '../base/fill.tsx'
import { Glyph } from '../base/glyph.tsx'
import { newId, type Act, type Doing, type Rule, type Table, type Test } from '../base/model.ts'
import type { Check, CheckOp, OnFail, StepOp, WaitUnit } from './kinds.ts'
import { PickList, Pop, type Pickable } from '../base/pop.tsx'
import { FACT_SAME } from './flow.ts'
import { fold, to, words } from '../base/words.ts'
import { TEMPLATES } from '../docs/templates.ts'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { dayKey, fixed } from '../fields/values.ts'
import { USUAL } from '../remind/remind.ts'
import { Change } from '../tables/fields.tsx'
import { BARE, testSaid, testsOf } from '../tables/menus.tsx'
import { useTableWords } from '../tables/table-words.ts'
import { caretTo } from '../tables/use-today.ts'
import { roomName } from '../talk/rooms.ts'
import { daysOn } from '../base/clock.ts'
import { canDo, DOINGS, MAX_IF_DEPTH } from './run.ts'
import { DO_ICON, daysSaid, namesOf, Said, Tile, useRuleWords, type RuleWords } from './say.tsx'

const useT = words(
  {
    then: 'Then', take: 'Take it out', words: 'What should it say?', name: 'What is it called?', put: 'Put in',
    owners: 'The owners', theOwners: 'the owners', who: 'Whoever it is about', in: 'Whoever is in', see: 'See who gets it',
    waitMode: 'Wait for what?', waitFor: 'for', waitDay: 'until a date', waitCount: 'How long', waitUnit: 'Minutes, hours or days', atMost: 'at most', anyValue: 'to anything',
    ev_answer: 'until they answer', ev_paid: 'until the bill is paid', ev_done: 'until it is done', ev_becomes: 'until this changes:',
    metRoad: 'If it happens in time', elseRoad: 'If not',
    onlyIf: 'Only if', and: 'and', or: 'or', both: 'All of it, or any of it?', how: 'How it must be',
    ifYes: 'Then', ifNo: 'Otherwise', addCheck: 'And one more thing', onFact: 'What came in', onStep: 'A step before this one',
    op_is: 'is', op_not: 'is not', op_has: 'contains', op_over: 'is over', op_under: 'is under',
    op_empty: 'is empty', op_filled: 'is filled', op_ok: 'worked', op_failed: 'did not work',
    eachOver: 'For each what?', eachRows: 'row in', eachLines: 'line of the order',
    where: 'where', onlySome: 'Only some of them', eachLimit: 'At most 200 at a time. It says so when there are more.',
    failLabel: 'If it fails', failStop: 'stop', failRetry: 'try again', failSkip: 'go on without it', failTell: 'and tell',
    failTimes: 'times', failMins: 'minutes apart', failDefault: 'If it fails: stop and tell', failList: 'If it fails: tell, and go on with the others',
    failThenStop: 'then stop', failThenSkip: 'then go on',
    checkKey: 'What does it ask about?', checkValue: 'What?',
  },
  {
    then: 'Thì', take: 'Bỏ ra', words: 'Nói gì?', name: 'Tên là gì?', put: 'Chèn',
    owners: 'Chủ sở hữu', theOwners: 'chủ sở hữu', who: 'Người liên quan', in: 'Người trong cột', see: 'Xem ai sẽ nhận',
    waitMode: 'Chờ gì?', waitFor: 'trong', waitDay: 'đến một ngày', waitCount: 'Bao lâu', waitUnit: 'Phút, giờ hay ngày', atMost: 'nhiều nhất', anyValue: 'thành gì cũng được',
    ev_answer: 'đến khi khách trả lời', ev_paid: 'đến khi hoá đơn được trả', ev_done: 'đến khi xong', ev_becomes: 'đến khi cột này đổi:',
    metRoad: 'Nếu kịp', elseRoad: 'Nếu không',
    onlyIf: 'Chỉ khi', and: 'và', or: 'hoặc', both: 'Tất cả, hay chỉ cần một?', how: 'Phải thế nào',
    ifYes: 'Thì làm', ifNo: 'Nếu không thì', addCheck: 'Thêm một điều kiện', onFact: 'Dữ liệu gửi đến', onStep: 'Một bước trước đó',
    op_is: 'bằng', op_not: 'khác', op_has: 'chứa', op_over: 'lớn hơn', op_under: 'nhỏ hơn',
    op_empty: 'trống', op_filled: 'có giá trị', op_ok: 'thành công', op_failed: 'thất bại',
    eachOver: 'Với mỗi cái gì?', eachRows: 'dòng trong', eachLines: 'món trong đơn hàng',
    where: 'có', onlySome: 'Chỉ một số thôi', eachLimit: 'Mỗi lần nhiều nhất 200. Còn nữa thì sẽ nói rõ.',
    failLabel: 'Nếu bước này lỗi', failStop: 'dừng', failRetry: 'thử lại', failSkip: 'bỏ qua và đi tiếp', failTell: 'và báo cho',
    failTimes: 'lần', failMins: 'phút một lần', failDefault: 'Nếu lỗi: dừng và báo', failList: 'Nếu lỗi: báo, rồi chạy tiếp các mục khác',
    failThenStop: 'rồi dừng', failThenSkip: 'rồi đi tiếp',
    checkKey: 'Xét điều gì?', checkValue: 'Gì?',
  },
)

const DAYS = [-30, -14, -7, -3, -2, -1, 0, 1, 2, 3, 7, 14, 30]
const UNITS: WaitUnit[] = ['minutes', 'hours', 'days']
const FACT_OPS: CheckOp[] = ['is', 'not', 'has', 'over', 'under', 'empty', 'filled']
const STEP_OPS: StepOp[] = ['ok', 'failed', 'has', 'is', 'not', 'over', 'under', 'empty', 'filled']

export function usePicks() {
  const box = useBox(), people = usePeople()
  return {
    tables: [...useAll('table')].sort((a, z) => a.order - z.order).map((one): Pickable => ({ id: one.id, label: one.name, mark: <Glyph icon={one.icon} size={16} /> })),
    rooms: [...useAll('room')].sort((a, z) => a.order - z.order).map((one): Pickable => ({ id: one.id, label: roomName(one, box.me, people) })),
    lists: useAll('list').filter((one) => !one.bin).map((one): Pickable => ({ id: one.id, label: one.name, mark: <Glyph icon={one.icon} size={16} /> })),
    fields: (table?: Table) => (table?.fields ?? []).filter((one) => !fixed(one)).map((one): Pickable => { const Icon = FIELD_ICON[one.type]; return { id: one.id, label: one.name, mark: <Icon aria-hidden="true" /> } }),
  }
}

export function Value({ table, field: id, value, or, onChange }: { table?: Table; field: string; value: unknown; or: string; onChange: (value: unknown) => void }) {
  const field = table?.fields.find((one) => one.id === id)
  return field && table ? <span className="ws-fill ws-fill-value"><Change none={or} table={table} field={field} row={{ id: 'rule', table: table.id, order: 0, by: '', at: 0, made: 0, values: { [id]: value } }} onChange={onChange} /></span> : null
}

/** An act as it starts: with what is most likely meant already in it. */
export function freshAct(box: ReturnType<typeof useBox>, rule: Rule, kind: Doing, tableOverride?: Table): Act {
  const id = newId(), table = tableOverride ?? ('table' in rule.when ? box.one('table', rule.when.table) : undefined)
  const person = table?.fields.find((one) => one.type === 'person'), first = table?.fields[0]
  const byOrder = <T extends { order: number }>(all: T[]) => [...all].sort((a, z) => a.order - z.order)[0]
  const wordsText = first ? `{${first.name}}` : ''
  switch (kind) {
    case 'tell': return { id, do: kind, who: [person ? `@${person.id}` : '*owners'], words: wordsText }
    case 'say': return { id, do: kind, room: byOrder(box.all('room').filter((one) => one.kind === 'room'))?.id ?? '', words: wordsText }
    case 'set': { const field = table?.fields.find((one) => one.type === 'choice') ?? table?.fields[1]; return { id, do: kind, field: field?.id ?? '', value: undefined } }
    case 'add': return { id, do: kind, table: byOrder(box.all('table').filter((one) => one.id !== table?.id))?.id ?? '', words: wordsText }
    case 'job': return { id, do: kind, agent: box.all('person').find((one) => one.agent)?.id ?? '', words: '' }
    case 'list': return { id, do: kind, list: byOrder(box.all('list').filter((one) => !one.bin))?.id ?? '' }
    case 'write': return { id, do: kind, words: table ? USUAL[box.one('house', 'house')?.lang ?? 'en'] : wordsText }
    case 'page': return { id, do: kind, words: wordsText }
    case 'give': return { id, do: kind, who: [] }
    case 'send': return { id, do: kind, url: 'https://', words: wordsText }
    case 'wait': return { id, do: kind, for: { is: 'for', count: 3, unit: 'days' } }
    case 'if': {
      const choice = table?.fields.find((one) => one.type === 'choice') ?? table?.fields[0]
      const check: Check = choice ? { on: 'row', field: choice.id, is: choice.type === 'choice' ? 'is' : 'filled' } : { on: 'fact', key: rule.when.is === 'asked' ? 'score' : 'words', is: rule.when.is === 'asked' ? 'under' : 'filled', ...(rule.when.is === 'asked' ? { value: 3 } : {}) }
      return { id, do: kind, checks: [check], yes: [{ id: newId(), do: 'tell', who: ['*owners'], words: wordsText || '{Who}' }], no: [] }
    }
    case 'each': {
      const isOrder = rule.when.is === 'quote' || rule.when.is === 'asked' || rule.when.is === 'late'
      const firstTable = byOrder(box.all('table'))
      return { id, do: kind, over: isOrder ? { is: 'lines' } : { is: 'rows', table: table?.id ?? firstTable?.id ?? '', tests: [] }, then: [{ id: newId(), do: 'tell', who: ['*owners'], words: isOrder ? '{Item}' : '{Name}' }] }
    }
  }
}

export function StepList({
  rule, acts, table, depth = 0, prior = [], names, nested = false, inList = false, onChange,
}: {
  rule: Rule; acts: Act[]; table?: Table; depth?: number; prior?: Act[]; names: string[]; nested?: boolean; inList?: boolean; onChange: (next: Act[]) => void
}) {
  const box = useBox(), t = useT(), w = useRuleWords(), { lang } = useHouse()
  const setOne = (id: string, part: Partial<Act>) => onChange(acts.map((one) => (one.id === id ? ({ ...one, ...part } as Act) : one)))
  const dropOne = (id: string) => onChange(acts.filter((one) => one.id !== id))
  const addOne = (kind: Doing) => onChange([...acts, freshAct(box, rule, kind, table)])
  const available = DOINGS.filter((one) => canDo(rule, one, depth, !!table))

  return (
    <>
      {acts.map((act, idx) => {
        const before = [...prior, ...acts.slice(0, idx)]
        const actNames = act.do === 'write' && table ? [...(lang === 'vi' ? ['Ai', 'Lúc', 'Nhà'] : ['Who', 'When', 'House']), ...names] : names
        return (
          <li key={act.id} data-flow={act.do === 'wait' || act.do === 'if' || act.do === 'each' ? act.do : undefined}>
            <Tile of={DO_ICON[act.do]} size={nested ? 34 : 40} />
            <div>
              {act.do === 'wait' ? <WaitLine inList={inList} rule={rule} act={act} table={table} depth={depth} prior={before} names={names} onChange={(part) => setOne(act.id, part)} />
                : act.do === 'if' ? <IfLine inList={inList} rule={rule} act={act} table={table} depth={depth} prior={before} names={names} onChange={(part) => setOne(act.id, part)} />
                  : act.do === 'each' ? <EachLine rule={rule} act={act} depth={depth} prior={before} names={names} onChange={(part) => setOne(act.id, part)} />
                    : <>
                        <LeafLine rule={rule} act={act} table={table} names={actNames} onChange={(part) => setOne(act.id, part)} />
                        {act.onFail ? <FailLine act={act} table={table} inList={inList} onChange={(onFail) => setOne(act.id, { onFail })} /> : null}
                      </>}
            </div>
            <span className="ws-rule-ends">
              {act.onFail || act.do === 'wait' || act.do === 'if' || act.do === 'each' ? null : <FailLine act={act} table={table} inList={inList} onChange={(onFail) => setOne(act.id, { onFail })} />}
              <button type="button" className="ws-out" aria-label={`${t.take}: ${w[`d_${act.do}`]}`} onClick={() => dropOne(act.id)}><X aria-hidden="true" /></button>
            </span>
          </li>
        )
      })}
      <li data-add="">
        <Pop label={t.then} trigger={<button type="button" className={nested ? 'ws-quiet ws-then-sub' : 'ws-then'}><Plus aria-hidden="true" />{t.then} …</button>}>
          {(close) => <PickList label={t.then} find={false} items={available.map((one) => ({ id: one, label: w[`d_${one}`], mark: <Tile of={DO_ICON[one]} size={30} /> }))} onPick={(id) => { addOne(id as Doing); close() }} />}
        </Pop>
      </li>
    </>
  )
}

function WaitLine({ rule, act, table, depth, prior, names, inList, onChange }: { inList: boolean; rule: Rule; act: Extract<Act, { do: 'wait' }>; table?: Table; depth: number; prior: Act[]; names: string[]; onChange: (part: Partial<Act>) => void }) {
  const t = useT(), w = useRuleWords(), pick = usePicks()
  const wf = act.for
  const dateFields = (table?.fields ?? []).filter((one) => one.type === 'date')
  const unitLabel = (unit: WaitUnit) => (unit === 'minutes' ? w.minutes : unit === 'hours' ? w.hours : w.days).split('|').at(-1) ?? unit
  const event = wf.is === 'until' ? wf.event : undefined, now = event?.is ?? wf.is
  const kinds: Pickable[] = [
    { id: 'for', label: t.waitFor }, { id: 'answer', label: t.ev_answer }, { id: 'paid', label: t.ev_paid }, { id: 'done', label: t.ev_done },
    ...(table ? [{ id: 'becomes', label: t.ev_becomes }] : []), ...(dateFields.length ? [{ id: 'day', label: t.waitDay }] : []),
  ]
  const setKind = (is: string) => {
    if (is === 'for') onChange({ for: { is, count: 3, unit: 'days' } })
    else if (is === 'day') onChange({ for: { is, field: dateFields[0]?.id ?? '', days: 0 } })
    else {
      const next = is === 'becomes' ? { is, field: table?.fields.find((one) => one.type === 'choice')?.id ?? table?.fields[0]?.id ?? '' } as const : { is: is as 'answer' | 'paid' | 'done' }
      onChange({ for: wf.is === 'until' ? { ...wf, event: next } : { is: 'until', event: next, count: 3, unit: 'days', met: [], else: [] } })
    }
  }
  const span = wf.is === 'day' ? null : <>
    <input type="number" min={1} max={365} className="ws-fill ws-rule-num" aria-label={t.waitCount} value={wf.count} onChange={(e) => onChange({ for: { ...wf, count: Math.max(1, Math.min(365, Number(e.target.value) || 1)) } })} />{' '}
    <Fill label={t.waitUnit} said={unitLabel(wf.unit)} items={UNITS.map((one) => ({ id: one, label: unitLabel(one) }))} chosen={[wf.unit]} onPick={(unit) => onChange({ for: { ...wf, unit: unit as WaitUnit } })} />
  </>
  return (
    <>
      <p className="ws-rule-line">
        {w.d_wait}{' '}<Fill label={t.waitMode} said={kinds.find((one) => one.id === now)?.label ?? w.choose} items={kinds} chosen={[now]} onPick={setKind} />{' '}
        {wf.is === 'day' ? <>
          <Fill label={w.k_day} said={daysSaid(w, wf.days ?? 0)} items={DAYS.map((one) => ({ id: String(one), label: daysSaid(w, one) }))} chosen={[String(wf.days ?? 0)]} onPick={(id) => onChange({ for: { ...wf, days: Number(id) } })} />{' '}
          <Fill label={t.waitDay} said={dateFields.find((one) => one.id === wf.field)?.name ?? w.choose} items={pick.fields(table).filter((one) => dateFields.some((date) => date.id === one.id))} chosen={[wf.field]} onPick={(field) => onChange({ for: { ...wf, field } })} />
        </> : null}
        {event?.is === 'becomes' && wf.is === 'until' ? <>
          <Fill label={w.k_becomes} said={table?.fields.find((one) => one.id === event.field)?.name ?? w.choose} items={pick.fields(table)} chosen={[event.field]} onPick={(field) => onChange({ for: { ...wf, event: { is: 'becomes', field } } })} />{' '}
          <Value table={table} field={event.field} value={event.value} or={t.anyValue} onChange={(value) => onChange({ for: { ...wf, event: { ...event, value } } })} />{' '}
        </> : null}
        {wf.is === 'until' ? `${t.atMost} ` : null}{span}
      </p>
      {wf.is === 'until' ? (
        <div className="ws-rule-branches">
          <section className="ws-rule-branch">
            <h3>{t.metRoad}</h3>
            <ol className="ws-rule-flow ws-rule-sub">
              <StepList rule={rule} acts={wf.met ?? []} table={table} depth={depth} prior={prior} names={names} nested inList={inList} onChange={(met) => onChange({ for: { ...wf, met } })} />
            </ol>
          </section>
          <section className="ws-rule-branch">
            <h3>{t.elseRoad}</h3>
            <ol className="ws-rule-flow ws-rule-sub">
              <StepList rule={rule} acts={wf.else ?? []} table={table} depth={depth} prior={prior} names={names} nested inList={inList} onChange={(elseActs) => onChange({ for: { ...wf, else: elseActs } })} />
            </ol>
          </section>
        </div>
      ) : null}
    </>
  )
}

/** What came in by its one name, however it was written: "Điểm" is the score. */
const meant = (name: string) => FACT_SAME[fold(name)] ?? fold(name)
const checkId = (check: Check, facts: string[]) => (check.on === 'fact' ? `fact:${facts.find((one) => meant(one) === meant(check.key)) ?? check.key}` : check.on === 'step' ? `step:${check.step}` : `row:${check.field}`)

/** What must be so, as one sentence: what it asks about, how it must be, and what. About the row, what came in, or a step before this one. */
function Asks({ lead, table, checks, any, facts = [], prior = [], left = [], least = 0, onChange }: { lead: string; table?: Table; checks: Check[]; any?: boolean; facts?: string[]; prior?: Act[]; left?: Test['is'][]; least?: number; onChange: (part: { checks?: Check[]; any?: boolean }) => void }) {
  const box = useBox(), t = useT(), w = useRuleWords(), tw = useTableWords(), pick = usePicks()
  const swap = (at: number, next: Check) => onChange({ checks: checks.map((one, n) => (n === at ? next : one)) })
  const about: Pickable[] = [
    ...pick.fields(table).map((one) => ({ ...one, id: `row:${one.id}` })), ...facts.map((name) => ({ id: `fact:${name}`, label: name, line: table ? t.onFact : undefined })),
    ...prior.map((one, n) => ({ id: `step:${one.id}`, label: `${n + 1}. ${w[`d_${one.do}`]}`, line: t.onStep, mark: <Tile of={DO_ICON[one.do]} size={24} /> })),
  ]
  const opsOf = (check: Check) => (check.on === 'step' ? STEP_OPS : check.on === 'fact' ? FACT_OPS : fieldOf(check.field) ? testsOf(box, table!, fieldOf(check.field)!).filter((one) => !left.includes(one)) : [])
  const fieldOf = (id: string) => table?.fields.find((one) => one.id === id)
  const opSaid = (check: Check, is: Check['is']) => (check.on === 'step' || check.on === 'fact' ? t[`op_${is as StepOp}`] : testSaid(tw, fieldOf(check.field), is as Test['is']))
  const asked = (id: string): Check => {
    const cut = id.indexOf(':'), of = id.slice(0, cut), key = id.slice(cut + 1)
    if (of === 'step') return { on: 'step', step: key, is: 'ok' }
    if (of === 'fact') return { on: 'fact', key, is: 'is' }
    return { on: 'row', field: key, is: opsOf({ on: 'row', field: key, is: 'is' })[0] as Test['is'] ?? 'filled' }
  }
  const more = () => onChange({ checks: [...checks, asked(table ? `row:${(table.fields.find((one) => one.type === 'choice') ?? table.fields[0])?.id ?? ''}` : `fact:${facts[0] ?? ''}`)] })
  if (!checks.length) return <button type="button" className="ws-quiet ws-rule-more" onClick={more}><Plus aria-hidden="true" />{t.onlySome}</button>
  return (
    <div className="ws-rule-asks">
      {checks.map((check, at) => {
        const id = checkId(check, facts), bare = check.is === 'ok' || check.is === 'failed' || BARE.includes(check.is)
        const says = (value: unknown) => swap(at, { ...check, value } as Check)
        return (
          <p key={at} className="ws-rule-line">
            {at === 0 ? lead : at === 1 ? <Fill label={t.both} said={any ? t.or : t.and} items={[{ id: 'and', label: t.and }, { id: 'or', label: t.or }]} chosen={[any ? 'or' : 'and']} onPick={(one) => onChange({ any: one === 'or' })} /> : any ? t.or : t.and}{' '}
            <Fill label={t.checkKey} said={about.find((one) => one.id === id)?.label ?? (id.slice(id.indexOf(':') + 1) || w.choose)} items={about} chosen={[id]} onPick={(one) => swap(at, asked(one))} />{' '}
            <Fill label={t.how} said={opSaid(check, check.is)} items={opsOf(check).map((one) => ({ id: one, label: opSaid(check, one) }))} chosen={[check.is]} onPick={(is) => swap(at, { ...check, is } as Check)} />{' '}
            {bare ? null : check.on === 'fact' || check.on === 'step' ? <input className="ws-fill ws-rule-says" aria-label={t.checkValue} placeholder="…" size={Math.max(3, Math.min(24, String(check.value ?? '').length + 1))} value={String(check.value ?? '')} onChange={(event) => says(event.target.value)} /> : <Value table={table} field={check.field} value={check.value} or={w.choose} onChange={says} />}
            {checks.length > least ? <button type="button" className="ws-quiet ws-rule-off" aria-label={t.take} onClick={() => onChange({ checks: checks.filter((_, n) => n !== at) })}><X aria-hidden="true" /></button> : null}
          </p>
        )
      })}
      <button type="button" className="ws-quiet ws-rule-more" onClick={more}><Plus aria-hidden="true" />{t.addCheck}</button>
    </div>
  )
}

function IfLine({ rule, act, table, depth, prior, names, inList, onChange }: { inList: boolean; rule: Rule; act: Extract<Act, { do: 'if' }>; table?: Table; depth: number; prior: Act[]; names: string[]; onChange: (part: Partial<Act>) => void }) {
  const t = useT()
  const facts = names.filter((name) => !table?.fields.some((one) => one.name === name))
  return (
    <>
      <Asks lead={t.onlyIf} table={table} checks={act.checks} any={act.any} facts={facts} prior={prior} least={1} onChange={onChange} />
      <div className="ws-rule-branches" data-depth={depth + 1}>
        <section className="ws-rule-branch">
          <h3>{t.ifYes}</h3>
          <ol className="ws-rule-flow ws-rule-sub">
            <StepList rule={rule} acts={act.yes} table={table} depth={depth + 1} prior={prior} names={names} nested inList={inList} onChange={(yes) => onChange({ yes })} />
          </ol>
        </section>
        {depth + 1 <= MAX_IF_DEPTH ? (
          <section className="ws-rule-branch">
            <h3>{t.ifNo}</h3>
            <ol className="ws-rule-flow ws-rule-sub">
              <StepList rule={rule} acts={act.no ?? []} table={table} depth={depth + 1} prior={prior} names={names} nested inList={inList} onChange={(no) => onChange({ no })} />
            </ol>
          </section>
        ) : null}
      </div>
    </>
  )
}

function EachLine({ rule, act, depth, prior, names, onChange }: { rule: Rule; act: Extract<Act, { do: 'each' }>; depth: number; prior: Act[]; names: string[]; onChange: (part: Partial<Act>) => void }) {
  const box = useBox(), t = useT(), w = useRuleWords(), pick = usePicks(), { lang } = useHouse()
  const over = act.over
  const loopTable = over.is === 'rows' ? box.one('table', over.table) : undefined
  const loopNames = over.is === 'lines'
    ? (lang === 'vi' ? ['Món', 'Số lượng', 'Giá', 'Tổng', ...names] : ['Item', 'Count', 'Price', 'Total', ...names])
    : loopTable ? [...loopTable.fields.filter((f) => !['picture', 'file'].includes(f.type)).map((f) => f.name), ...names] : names
  const overItems: Pickable[] = [{ id: 'rows', label: t.eachRows }, { id: 'lines', label: t.eachLines }]
  return (
    <>
      <p className="ws-rule-line">
        <span>{w.d_each}</span>{' '}
        <Fill label={t.eachOver} said={over.is === 'rows' ? t.eachRows : t.eachLines} items={overItems} chosen={[over.is]} onPick={(kind) => onChange({ over: kind === 'lines' ? { is: 'lines' } : { is: 'rows', table: pick.tables[0]?.id ?? '', tests: [] } })} />
        {over.is === 'rows' ? <>
          {' '}
          <Fill label={w.k_added} said={loopTable?.name ?? w.choose} items={pick.tables} chosen={[over.table]} onPick={(table) => onChange({ over: { is: 'rows', table, tests: [] } })} />
        </> : null}
      </p>
      {over.is === 'rows' && loopTable ? <Asks lead={t.where} table={loopTable} checks={over.tests} any={over.any} left={['mine', 'team']} onChange={({ checks, any }) => onChange({ over: { ...over, ...(checks ? { tests: checks as Test[] } : {}), ...(any === undefined ? {} : { any }) } })} /> : null}
      <small className="ws-rule-hint">{t.eachLimit}</small>
      <div className="ws-rule-branches">
        <section className="ws-rule-branch">
          <ol className="ws-rule-flow ws-rule-sub">
            <StepList rule={rule} acts={act.then} table={loopTable} depth={depth} prior={prior} names={loopNames} nested inList onChange={(then) => onChange({ then })} />
          </ol>
        </section>
      </div>
    </>
  )
}

function FailLine({ act, table, inList, onChange }: { act: Act; table?: Table; inList: boolean; onChange: (next: OnFail | undefined) => void }) {
  const t = useT(), people = [...usePeople().values()]
  const fail = act.onFail
  const whom: Pickable[] = [
    ...(table?.fields.filter((one) => one.type === 'person') ?? []).map((one) => ({ id: `@${one.id}`, label: `${t.in} ${one.name}` })),
    { id: '*owners', label: t.owners },
    ...people.filter((one) => !one.agent && !one.left).map((one) => ({ id: one.id, label: one.name, mark: <Who person={one} size={24} /> })),
  ]
  const whoText = (fail?.who?.length ? fail.who : ['*owners']).map((id) => (id === '*owners' ? t.theOwners : id.startsWith('@') ? `${t.in} ${table?.fields.find((f) => f.id === id.slice(1))?.name ?? '…'}` : called(people.find((p) => p.id === id)) || '…')).join(', ')
  const ways: Pickable[] = [{ id: 'stop', label: t.failStop }, { id: 'retry', label: t.failRetry }, { id: 'skip', label: t.failSkip }], label = inList ? t.failList : t.failDefault
  const setMode = (next: string) => onChange(next === 'retry' ? { is: 'retry', times: 3, wait: 300_000, then: inList ? 'skip' : 'stop', who: fail?.who } : next === 'skip' ? { is: 'skip', who: fail?.who } : { is: 'stop', who: fail?.who ?? ['*owners'] })
  if (!fail) return <Pop label={label} trigger={<button type="button" className="ws-out ws-rule-fail" aria-label={label} title={label}><ShieldAlert aria-hidden="true" /></button>}>{(close) => <PickList label={t.failLabel} find={false} items={ways} onPick={(id) => { setMode(id); close() }} />}</Pop>
  const whole = (value: string, most: number) => Math.max(1, Math.min(most, Math.round(Number(value)) || 1))
  return (
    <p className="ws-rule-line ws-rule-failing">
      <ShieldAlert aria-hidden="true" />{t.failLabel}{' '}<Fill label={t.failLabel} said={ways.find((one) => one.id === fail.is)?.label} items={ways} chosen={[fail.is]} onPick={setMode} />{' '}
      {fail.is === 'retry' ? <>
        <input type="number" min={1} max={10} className="ws-fill ws-rule-num" aria-label={t.failTimes} value={fail.times} onChange={(event) => onChange({ ...fail, times: whole(event.target.value, 10) })} /> {t.failTimes}{' '}
        <input type="number" min={1} max={1440} className="ws-fill ws-rule-num" aria-label={t.failMins} value={Math.max(1, Math.round((fail.wait ?? 60_000) / 60_000))} onChange={(event) => onChange({ ...fail, wait: whole(event.target.value, 1440) * 60_000 })} /> {t.failMins}{' '}
        <Fill label={t.failLabel} said={fail.then === 'skip' ? t.failThenSkip : t.failThenStop} items={[{ id: 'stop', label: t.failThenStop }, { id: 'skip', label: t.failThenSkip }]} chosen={[fail.then ?? 'stop']} onPick={(id) => onChange({ ...fail, then: id as 'stop' | 'skip' })} />{' '}
      </> : null}
      <span className="ws-rule-last">{t.failTell}{' '}<Fill label={t.failTell} said={whoText}>{() => <PickList label={t.failTell} items={whom} chosen={fail.who?.length ? fail.who : ['*owners']} onPick={(id) => { const next = turned(fail.who?.length ? fail.who : ['*owners'], id); onChange({ ...fail, who: next.length ? next : ['*owners'] }) }} />}</Fill>
      <button type="button" className="ws-quiet ws-rule-off" aria-label={t.take} onClick={() => onChange(undefined)}><X aria-hidden="true" /></button></span>
    </p>
  )
}

function LeafLine({ rule, act, table, names, onChange }: { rule: Rule; act: Act; table?: Table; names: string[]; onChange: (part: Partial<Act>) => void }) {
  const box = useBox(), t = useT(), w: RuleWords = useRuleWords(), pick = usePicks(), people = [...usePeople().values()]
  const said = namesOf(box, w, rule, act, () => '', table?.id), agents = people.filter((one) => one.agent)
  const about = ['off', 'joins', 'said'].includes(rule.when.is)
  const whom: Pickable[] = [
    ...(table?.fields.filter((one) => one.type === 'person') ?? []).map((one) => ({ id: `@${one.id}`, label: `${t.in} ${one.name}` })),
    ...(about ? [{ id: '*about', label: t.who }] : []),
    { id: '*owners', label: t.owners },
    ...people.filter((one) => !one.agent && !one.left).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> })),
  ]
  const parts: Record<string, ReactNode> = {
    who: act.do === 'tell' ? <Fill label={w.d_tell} said={said.who}>{() => <PickList label={w.d_tell} items={whom} chosen={act.who} onPick={(id) => onChange({ who: turned(act.who, id) })} />}</Fill>
      : act.do === 'give' ? <Fill label={w.d_give} said={said.who}>{() => <PickList label={w.d_give} items={whom.filter((one) => !/^[@*]/.test(one.id))} chosen={act.who} onPick={(id) => onChange({ who: turned(act.who, id) })} />}</Fill> : null,
    room: act.do === 'say' ? <Fill label={w.d_say} said={said.room || w.choose} items={pick.rooms} chosen={[act.room]} onPick={(room) => onChange({ room })} /> : null,
    field: act.do === 'set' ? <Fill label={w.d_set} said={said.field || w.choose} items={pick.fields(table)} chosen={[act.field]} onPick={(field) => onChange({ field, value: undefined })} /> : null,
    value: act.do === 'set' ? <Value table={table} field={act.field} value={act.value} or={w.empty} onChange={(value) => onChange({ value })} /> : null,
    table: act.do === 'add' ? <Fill label={w.d_add} said={said.table || w.choose} items={pick.tables} chosen={[act.table]} onPick={(id) => onChange({ table: id })} /> : null,
    agent: act.do === 'job' ? <Fill label={w.d_job} said={said.agent || w.choose} items={agents.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <AgentFace person={one} size={26} /> }))} chosen={[act.agent]} onPick={(agent) => onChange({ agent })} /> : null,
    list: act.do === 'list' ? <Fill label={w.d_list} said={said.list || w.choose} items={pick.lists} chosen={[act.list]} onPick={(id) => onChange({ list: id })} /> : null,
    template: act.do === 'page' ? <Fill label={w.d_page} said={TEMPLATES.find((one) => one.id === act.template)?.[box.one('house', 'house')?.lang ?? 'en'][0] ?? w.empty} items={[{ id: '', label: w.empty }, ...TEMPLATES.filter((one) => !one.inside).map((one) => ({ id: one.id, label: one[box.one('house', 'house')?.lang ?? 'en'][0], mark: <Glyph icon={one.icon} size={16} /> }))]} chosen={[act.template ?? '']} onPick={(id) => onChange({ template: id || undefined })} /> : null,
    url: act.do === 'send' ? <input type="url" className="ws-fill" aria-label={w.d_send} placeholder="https://example.com/hook" value={act.url} onChange={(event) => onChange({ url: event.target.value })} /> : null,
  }
  return (
    <>
      <p><Said text={w[act.do]} parts={parts} /></p>
      {'words' in act ? <Wording value={act.words} names={names} label={act.do === 'add' || act.do === 'page' ? t.name : t.words} put={t.put} onChange={(wordsText) => onChange({ words: wordsText })} /> : null}
      {act.do === 'write' && table && rule.when.is === 'day' && rule.when.days < 0 ? <a className="ws-quiet" href={to('tables', table.id, 'remind', dayKey(daysOn(Date.now(), -rule.when.days)))}>{t.see}</a> : null}
    </>
  )
}

const turned = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((one) => one !== id) : [...ids, id])

/** Words with names of fields in them; a press on a name puts it where the caret is. */
function Wording({ value, names, label, put, onChange }: { value: string; names: string[]; label: string; put: string; onChange: (words: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null)
  const insert = (name: string) => { const at = area.current?.selectionStart ?? value.length, end = area.current?.selectionEnd ?? at; onChange(`${value.slice(0, at)}{${name}}${value.slice(end)}`); caretTo(area.current, at + name.length + 2) }
  return <><span className="ws-told" data-words={value || label}><textarea ref={area} rows={1} aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} /></span>{names.length ? <span className="ws-names" role="group" aria-label={put}>{names.slice(0, 14).map((name) => <button key={name} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(name)}>{name}</button>)}</span> : null}</>
}
