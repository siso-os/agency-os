// origin: siso build. What needs a yes here, one sentence each. For an owner every marked word of it can be pressed.
import { Ban, CircleX, Ellipsis, Funnel, KeyRound, PencilLine, Plus, Send, ShieldCheck, Trash2, Undo2 } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { Glyph, TONE } from '../base/glyph.tsx'
import type { Gate, Tone } from '../base/model.ts'
import { Pop, PickList } from '../base/pop.tsx'
import { count, to, words } from '../base/words.ts'
import { cents, minor } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { Goes } from './goes.tsx'
import { WhoPick } from './who-pick.tsx'
import { Said } from '../rules/say.tsx'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { Tests } from '../tables/menus.tsx'
import { fixed } from '../fields/values.ts'
import { addGate, readyGates, type GateKind } from './ready.ts'
import { canBeTwo, gateSays, gateWords, kindOf, partsOf, sums } from './say.ts'

const useT = words(
  { does: 'What happens', fields: 'Which fields', any: 'Anything in it', table: 'Which table', over: 'How large', who: 'Whose yes', owner: 'An owner', ownerLine: 'Any of them', above: 'Whoever they answer to', aboveLine: 'And everybody above', two: 'How many', one: 'One yes', both: 'Two yeses, from two people', only: 'Only if …', when: 'Only if', more: 'More', bin: 'Take it away', on: 'On', held: 'time|times', ready: 'You may want these too', first: 'Take one of these', every: 'Any invoice', sum: 'Another sum', none: 'Nothing needs a yes here.', add: 'Switch on', agentMay: 'What agents may do alone', agentMayLine: 'Set which actions agents do alone, ask first, or never — in one place.', open: 'Open' },
  { does: 'Việc gì', fields: 'Những trường nào', any: 'Bất cứ mục nào', table: 'Bảng nào', over: 'Lớn cỡ nào', who: 'Ai duyệt', owner: 'Chủ', ownerLine: 'Bất kỳ ai trong số họ', above: 'Cấp trên của họ', aboveLine: 'Và mọi người phía trên', two: 'Mấy người', one: 'Một người duyệt', both: 'Hai người khác nhau duyệt', only: 'Chỉ khi …', when: 'Chỉ khi', more: 'Thêm', bin: 'Bỏ đi', on: 'Bật', held: 'lần', ready: 'Có thể bạn cũng cần', first: 'Chọn một câu', every: 'Mọi hoá đơn', sum: 'Số khác', none: 'Ở đây không việc gì cần duyệt.', add: 'Bật', agentMay: 'Trợ lý được tự làm gì', agentMayLine: 'Chọn việc nào trợ lý tự làm, hỏi trước hay không bao giờ — ngay tại một chỗ.', open: 'Mở' },
)
const MARKS: Record<GateKind, [typeof Send, Tone]> = { send: [Send, 'info'], cancel: [Ban, 'crit'], refund: [Undo2, 'warn'], off: [CircleX, 'crit'], change: [PencilLine, 'action'], new: [Plus, 'ok'], gone: [Trash2, 'crit'], rights: [KeyRound, 'warn'] }
export function MARK({ of, size = 40 }: { of: GateKind; size?: number }) { const [Icon, tone] = MARKS[of]; return <i className="ws-yes-mark" style={{ ...TONE[tone], '--s': `${size}px` } as Record<string, string>} aria-hidden="true"><Icon /></i> }

export function Sentences() {
  const box = useBox(), t = useT(), { lang } = useHouse(), owner = isOwner(useMe()), gates = [...useAll('gate')].sort((a, z) => z.at - a.at), ready = owner ? readyGates(box) : []
  return <>
    {gates.length ? <ul className="ws-gates">{gates.map((one) => <Sentence key={one.id} gate={one} owner={owner} />)}</ul> : owner ? null : <p className="ws-none">{t.none}</p>}
    {owner ? <section><h2>{t.agentMay}</h2><ul className="ws-gates" data-ready=""><li><a href={to('agents', 'may')}><i className="ws-yes-mark" style={{ ...TONE.action, '--s': '40px' } as Record<string, string>} aria-hidden="true"><ShieldCheck /></i><span>{t.agentMayLine}</span><b>{t.open}</b></a></li></ul></section> : null}
    <Goes owner={owner} />
    {ready.length ? <section><h2>{gates.length ? t.ready : t.first}</h2><ul className="ws-gates" data-ready="">{ready.map((one) => { const says = gateSays(box, { ...one, id: '', by: '', at: 0 }, lang); return <li key={says}><button type="button" onClick={() => addGate(box, one)}><MARK of={kindOf(one)} /><span>{says}</span><b><Plus aria-hidden="true" />{t.add}</b></button></li> })}</ul></section> : null}
  </>
}
function Sentence({ gate, owner }: { gate: Gate; owner: boolean }) {
  const box = useBox(), t = useT(), { lang, currency } = useHouse(), says = gateWords(lang), kind = kindOf(gate), parts = partsOf(box, gate, lang), tables = useAll('table'), table = tables.find((one) => one.id === gate.table), many = useAll('deed').filter((one) => one.gates?.includes(gate.id)).length
  const set = (part: Partial<Gate>) => box.patch('gate', gate.id, { ...part, at: Date.now() }), twice = gate.two || canBeTwo(box, gate.who)
  const words = !owner ? Object.fromEntries(Object.entries(parts).map(([name, said]) => [name, <b key={name}>{said}</b>])) : {
    does: <Fill label={t.does} said={parts.does} chosen={[kind]} items={(['change', 'new', 'gone'] as const).map((one) => ({ id: one, label: says[`d_${one}`], mark: <MARK of={one} size={28} /> }))} onPick={(id) => set({ does: id as Gate['does'], ...(id === 'change' ? {} : { fields: undefined }) })} />,
    table: <Fill label={t.table} said={parts.table} chosen={[gate.table ?? '']} items={[...tables].sort((a, z) => a.order - z.order).map((one) => ({ id: one.id, label: one.name, mark: <Glyph icon={one.icon} size={16} /> }))} onPick={(id) => { if (id !== gate.table) set({ table: id, fields: undefined, tests: undefined }) }} />,
    fields: <Fill label={t.fields} said={parts.fields}>{() => <PickList label={t.fields} find={(table?.fields.length ?? 0) > 7} chosen={gate.fields?.length ? gate.fields : ['']} items={[{ id: '', label: t.any }, ...(table?.fields ?? []).filter((one) => !fixed(one)).map((one) => { const Icon = FIELD_ICON[one.type]; return { id: one.id, label: one.name, mark: <Icon aria-hidden="true" /> } })]} onPick={(id) => { const had = gate.fields ?? [], next = id ? (had.includes(id) ? had.filter((one) => one !== id) : [...had, id]) : []; set({ fields: next.length ? next : undefined }) }} />}</Fill>,
    over: <Fill label={t.over} said={parts.over}>{(close) => <PickList label={t.sum} placeholder={t.sum} chosen={[String(gate.over ?? '')]} items={[{ id: '', label: gate.on === 'refund' ? says.any_back : t.every }, ...sums(gate.over, currency).map((one) => ({ id: String(one), label: `> ${minor(one, currency, true)}` }))]} onPick={(id) => { set({ over: id ? Number(id) : undefined }); close() }} onMake={(typed) => { const sum = cents(typed, currency); if (sum) { set({ over: sum }); close() } }} />}</Fill>,
    who: <Fill label={t.who} said={parts.who}>{() => <WhoPick label={t.who} who={gate.who} usual={[{ id: 'owner', label: t.owner, line: t.ownerLine }, { id: 'above', label: t.above, line: t.aboveLine }]} onWho={(to) => set({ who: to as Gate['who'], ...(gate.two && !canBeTwo(box, to as Gate['who']) ? { two: undefined } : {}) })} />}</Fill>,
    two: twice ? <Fill label={t.two} said={parts.two} chosen={[gate.two ? 'both' : 'one']} items={[{ id: 'one', label: t.one }, { id: 'both', label: t.both }]} onPick={(id) => set({ two: id === 'both' || undefined })} /> : parts.two,
  }
  return (
    <li data-off={gate.off ? '' : undefined}>
      <MARK of={kind} />
      <div>
        <p><Said text={says[kind]} parts={words} /></p>
        {table && owner && gate.tests?.length ? <div className="ws-gate-only"><span>{t.when}</span><Tests table={table} tests={gate.tests} left={['mine']} onChange={({ tests }) => set({ tests: tests?.length ? tests : undefined })} /></div> : null}
      </div>
      <footer>{many ? <small>{count(many, t.held)}</small> : null}{owner ? <Pop label={t.more} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={`${t.more}: ${gateSays(box, gate, lang)}`}><Ellipsis aria-hidden="true" /></button>}>{(close) => <>{table && !gate.tests?.length ? <button type="button" onClick={() => { const field = table.fields.find((one) => one.type === 'choice') ?? table.fields[0]!; set({ tests: [{ field: field.id, is: field.type === 'choice' ? 'is' : 'filled' }] }); close() }}><Funnel aria-hidden="true" />{t.only}</button> : null}<button type="button" data-danger="" onClick={() => { box.drop('gate', gate.id); close() }}><Trash2 aria-hidden="true" />{t.bin}</button></>}</Pop> : null}<Switch checked={!gate.off} disabled={!owner} hideLabel label={`${t.on}: ${gateSays(box, gate, lang)}`} onCheckedChange={(on: boolean) => set({ off: on ? undefined : true })} /></footer>
    </li>
  )
}
