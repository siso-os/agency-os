import { fold } from '../base/fold.ts'
import type { Answer, FlowStep } from '../base/model.ts'
import type { FlowField } from './kinds.ts'

const key = (text: string) => fold(text).replace(/[^a-z0-9]/g, '')
const forbidden = (text: string) => /^(cost|costprice|unitcost|supplierprice|purchaseprice|buyprice|margin|profitmargin|grossmargin|giavon|gianhap|giancc|bienloinhuan)$/.test(key(text))
const unique = (items: {id:string}[]) => items.every(i => i && typeof i.id === 'string' && !!i.id && !Object.hasOwn(Object.prototype,i.id)) && new Set(items.map(i=>i.id)).size === items.length
export const approvalRole = (id: string) => id === '*above' || id === '*owners' || /^@.+/.test(id)

export function validSteps(steps: FlowStep[]): boolean {
  if (!Array.isArray(steps) || !unique(steps)) return false
  return steps.every(step => {
    if (!Array.isArray(step.fill) || !unique(step.fill) || !Array.isArray(step.who) || step.who.some(who => typeof who !== 'string')) return false
    if (step.hours !== undefined && (!Number.isFinite(step.hours) || step.hours <= 0)) return false
    if (step.yes && (step.fill.length || !step.who.length || !step.who.every(approvalRole))) return false
    if (step.late) {
      const {after,tell,takeover} = step.late
      if (!step.hours || !Number.isSafeInteger(after) || after < 0 || !['holder','*above','*owners','*opener'].includes(tell)) return false
      if (takeover !== undefined && (step.yes || typeof takeover !== 'string' || !takeover)) return false
    }
    if (step.personal && step.sendToAi) return false
    return step.fill.every(field => typeof field.words === 'string' && !forbidden(field.id) && !forbidden(field.words)
      && !((step.personal || field.personal) && (step.sendToAi || field.sendToAi))
      && (!field.format || (field.format === 'money' && field.ask === 'number') || (field.format === 'date' && field.ask === 'words')))
  })
}

function validValue(field: FlowField, value: unknown) {
  if (field.format === 'money') return typeof value === 'number' && value >= 0 && Number.isSafeInteger(value)
  if (field.format === 'date') return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
  switch (field.ask) {
    case 'number': return typeof value === 'number' && Number.isFinite(value)
    case 'choice': return typeof value === 'string' && field.choices?.includes(value)
    case 'tick': return value === true
    case 'photo':
    case 'words': return typeof value === 'string'
    default: return false
  }
}
export function validAnswers(step: FlowStep, answers: Record<string,Answer>, agent = false) {
  return !step.yes && !!answers && typeof answers === 'object' && !Array.isArray(answers) && Object.entries(answers).every(([id,answer]) => {
    const field = step.fill.find(f => f.id === id)
    return !!field && !!answer && typeof answer.by === 'string' && Number.isFinite(answer.at)
      && (answer.note === undefined || typeof answer.note === 'string')
      && !(agent && (field.personal || step.personal)) && validValue(field,answer.value)
  })
}
