// Convert measurements before storing them. Bare numbers are allowed only in a single, explicitly labelled cell.
import type { Field } from '../base/model.ts'
import { fold } from '../base/fold.ts'

export const units: Record<string, [string,number]> = {
  mm: ['length',1], cm: ['length',10], m: ['length',1000], in: ['length',25.4], ft: ['length',304.8],
  mg: ['mass',.001], g: ['mass',1], kg: ['mass',1000], lb: ['mass',453.59237],
  ml: ['volume',1], L: ['volume',1000], W: ['power',1], kW: ['power',1000], V: ['voltage',1], kV: ['voltage',1000],
  mA: ['current',1], A: ['current',1000], Hz: ['frequency',1], kHz: ['frequency',1000],
}
const measure = /^(-?\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?){0,2})\s*([a-z]+)?$/i
export function amounts(text: string, unit: string, explicit: boolean) {
  const match = measure.exec(text), suffix = match?.[2]
  if (!match || (!suffix && (explicit || /[x×]/i.test(text)))) return
  const source = suffix ? Object.keys(units).find(u => u.toLowerCase() === suffix.toLowerCase()) : unit
  if (!source || !Object.hasOwn(units,unit) || units[source]![0] !== units[unit]![0]) return
  const ns = match[1]!.split(/[x×]/i).map(v => Number((Number(v.trim().replace(',','.')) * units[source]![1] / units[unit]![1]).toFixed(8)))
  return ns.every(Number.isFinite) ? ns : undefined
}
export function readFact(field: Field, raw: string, explicit = false): string | number | null {
  const text = raw.trim(), unit = field.fact?.unit
  if (!text) return null
  if (unit) {
    const ns = amounts(text,unit,explicit)
    return !ns ? null : field.type === 'number' ? (ns.length === 1 ? ns[0]! : null) : ns.join('×') + ' ' + unit
  }
  if (/^\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?){1,2}$/i.test(text)) return null
  if (field.type === 'number') return /^-?\d+(?:[.,]\d+)?$/.test(text) && Number.isFinite(Number(text.replace(',','.'))) ? Number(text.replace(',','.')) : null
  if (field.type === 'choice') return field.options?.find(o => o.id === text || fold(o.label) === fold(text))?.id ?? null
  return ['text','long'].includes(field.type) ? text : null
}
