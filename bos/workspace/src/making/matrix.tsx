// origin: siso build. One product in several kinds: what they differ in, and every kind there would be, before any of them is made.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { fill } from '../base/money-say.ts'
import { TypedMoney, TypedNumber, TypedText } from '../base/type-over.tsx'
import { AXES, axesOf, valuesOf } from '../goods/kinds.ts'
import type { Thing } from '../goods/list.ts'
import { applyMatrix, planMatrix, type AxisInput, type MatrixPick, type MatrixRow } from './family.ts'
import { useMakeT } from './words.ts'
import './making.css'

const split = (typed: string) => typed.split(/[,;\n]/).map((one) => one.trim()).filter(Boolean)
type Typed = Pick<MatrixPick, 'code' | 'priceCents' | 'stock'>

export function MatrixSheet({ one, open, onClose }: { one: Thing; open: boolean; onClose: () => void }) {
  const box = useBox(), house = useHouse(), t = useMakeT(), { toast } = useToast(), fixed = axesOf(one.table)
  const [axes, setAxes] = useState<AxisInput[]>(() => (fixed.length ? fixed.map((field, n) => { const own = valuesOf(one, fixed)[n]; return { name: field.name, values: own ? [own] : [] } }) : [{ name: t.colour, values: [] }, { name: t.size, values: [] }]))
  const [writing, setWriting] = useState<Record<number, string>>({}), [left, setLeft] = useState<ReadonlySet<string>>(new Set()), [typed, setTyped] = useState<Record<string, Typed>>({})
  const change = (at: number, part: Partial<AxisInput>) => setAxes((was) => was.map((each, n) => (n === at ? { ...each, ...part } : each)))
  const add = (at: number) => { const fresh = split(writing[at] ?? ''); if (fresh.length) change(at, { values: [...new Set([...axes[at]!.values, ...fresh])] }); setWriting({ ...writing, [at]: '' }) }
  const active = axes.filter((axis) => axis.name.trim() && axis.values.length), plan = active.length ? planMatrix(box, one, active, left) : undefined, fresh = plan?.tooMany ? [] : plan?.rows.filter((row) => !row.exists && !row.omitted) ?? []
  const more = [t.colour, t.size, t.material].filter((name) => !axes.some((axis) => axis.name.toLowerCase() === name.toLowerCase())), own = one.currency === house.currency
  const set = (key: string, part: Typed) => setTyped({ ...typed, [key]: { ...typed[key], ...part } })
  const take = (key: string) => { const next = new Set(left); if (!next.delete(key)) next.add(key); setLeft(next) }
  const make = () => {
    const over = applyMatrix(box, one.id, active, fresh.map(({ key, values }) => ({ key, values, ...typed[key] }))), n = over.added.length + (over.updated ? 1 : 0)
    toast({ type: 'success', title: n === 1 ? t.created1 : fill(t.createdN, { n }), action: { label: t.undo, onClick: () => { box.undo() } } }); onClose()
  }
  const line = (row: MatrixRow) => {
    const said = row.values.join(' · '), mine = typed[row.key], off = !!row.omitted
    return (
      <tr key={row.key} data-off={off || row.exists ? '' : undefined}>
        <th scope="row"><label>{row.exists ? null : <input type="checkbox" aria-label={fill(t.take, { name: said })} checked={!off} onChange={() => take(row.key)} />}<span>{said}</span></label></th>
        {row.exists || off ? <td colSpan={3} className="mk-soft">{row.exists ? t.here : ''}</td> : <>
          <td data-in={t.code}><TypedText cell bare label={`${t.code}: ${said}`} holder={t.code} value={mine?.code ?? ''} onSave={(code) => set(row.key, { code })} /></td>
          <td data-in={t.price} data-num=""><TypedMoney cell label={`${t.price}: ${said}`} value={mine?.priceCents ?? one.price} currency={one.currency} own={own} onSave={(priceCents) => set(row.key, { priceCents })} /></td>
          <td data-in={t.stock} data-num="">{one.table.stock ? <TypedNumber cell label={`${t.stock}: ${said}`} value={mine?.stock ?? 0} onSave={(stock) => set(row.key, { stock })} /> : null}</td>
        </>}
      </tr>
    )
  }
  return (
    <Sheet open={open} onClose={onClose} title={t.familyAdd} description={fill(t.comes, { name: one.name })}>
      <div className="mk-plan">
        <div className="mk-axes">
          {axes.map((axis, at) => (
            <div key={at} role="group" aria-label={axis.name}>
              {fixed.length ? <b>{axis.name}</b> : <TypedText label={t.axisName} value={axis.name} onSave={(name) => change(at, { name })} />}
              {axis.values.map((value) => <span key={value} className="mk-chip">{value}<button type="button" aria-label={fill(t.dropValue, { name: value })} onClick={() => change(at, { values: axis.values.filter((each) => each !== value) })}><X aria-hidden="true" /></button></span>)}
              <Input aria-label={`${axis.name}: ${t.addValue}`} placeholder={axis.values.length ? t.addValue : t.valuesHint} value={writing[at] ?? ''} autoComplete="off" enterKeyHint="done" onChange={(event) => setWriting({ ...writing, [at]: event.target.value })} onBlur={() => add(at)} onKeyDown={(event) => { if ((event.key === 'Enter' || event.key === ',') && !event.nativeEvent.isComposing) { event.preventDefault(); add(at) } }} />
              {!fixed.length && axes.length > 1 ? <button type="button" className="ws-tool" aria-label={t.dropAxis} title={t.dropAxis} onClick={() => setAxes(axes.filter((_, n) => n !== at))}><X aria-hidden="true" /></button> : null}
            </div>
          ))}
          {!fixed.length && axes.length < AXES && more.length ? <p><Fill label={t.axisName} said={<><Plus aria-hidden="true" />{t.addAxis}</>} items={more.map((name) => ({ id: name, label: name }))} chosen={[]} onPick={(name) => setAxes([...axes, { name, values: [] }])} /></p> : null}
        </div>
        {plan?.tooMany ? <p className="mk-below" role="alert">{t.tooMany}</p> : plan?.rows.length ? <table className="mk-kinds" data-in-sheet=""><thead><tr><th scope="col">{t.kind}</th><th scope="col">{t.code}</th><th scope="col" data-num="">{t.price}</th><th scope="col" data-num="">{one.table.stock ? t.stock : ''}</th></tr></thead><tbody>{plan.rows.map(line)}</tbody></table> : null}
        <ActionFoot><Button disabled={!fresh.length} onClick={make}>{fresh.length === 1 ? t.create1 : fill(t.createN, { n: fresh.length || '' }).replace('  ', ' ')}</Button></ActionFoot>
      </div>
    </Sheet>
  )
}
