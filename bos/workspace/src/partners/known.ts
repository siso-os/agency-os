// origin: siso build. "I know somebody" registration engine: four questions on a phone, duplicate detection without leaking who sent them,
// consent-first forwarding message when they do not yet know we will write, and optional bridge to `reach` leads when that module is present.
import type { Box } from '../base/box.ts'
import { newId, type Known, type Row } from '../base/model.ts'
import { startReach } from '../reach/queue.ts'
import { hasPhone, digits } from '../base/phones.ts'
import { termsAt } from '../trade/sent.ts'
import type { Here } from '../trade/terms.ts'

const DAY_MS = 86_400_000

export interface KnownInput {
  name: string
  contact: string
  need: string
  knows: boolean
}

export type KnownResult =
  | { ok: true; known: Known; textOnly: boolean; forwardText?: string }
  | { ok: false; error: 'empty' | 'exists' }

const normMail = (s: string) => s.trim().toLowerCase()
const isMail = (s: string) => s.includes('@')

/** Check whether this contact already belongs to an existing customer row or an active `known` hold. Never reveals who sent them or what they bought. */
export function isKnownAlready(here: Here, contact: string, now = Date.now()): boolean {
  const raw = contact.trim(); if (!raw) return false
  const mail = isMail(raw) ? normMail(raw) : undefined
  const phone = !mail ? digits(raw) : undefined
  if (here.all('known').some((k) => {
    if (k.until < now || !k.contact) return false
    return mail ? normMail(k.contact) === mail : !!phone && phone.length >= 7 && hasPhone(here, raw)(k.contact)
  })) return true
  for (const row of here.all('row')) {
    if (row.bin) continue
    const table = here.one('table', row.table); if (!table) continue
    for (const field of table.fields) {
      const value = row.values[field.id]
      if (typeof value !== 'string' || !value.trim()) continue
      if (mail && field.type === 'email' && normMail(value) === mail) return true
      if (phone && phone.length >= 7 && field.type === 'phone' && hasPhone(here, raw)(value)) return true
    }
  }
  return false
}

export function forwardMessage(houseName: string, contactName: string, partnerName: string, code?: string, link?: string): string {
  const tail = link ? ` ${link}` : code ? ` (${code})` : ''
  return `Hi ${contactName.trim()}, ${partnerName.trim()} thought ${houseName} could help you. Would you like us to write to you?${tail}`
}

/** Find a people/customers table to lay a new lead row in. */
function leadTableOf(box: Box) {
  return box.all('table').find((t) => t.fields.some((f) => f.type === 'phone' || f.type === 'email'))
}

/** Register a known person. Creates a customer row with a hold; puts it in line in Outreach under whoever writes it down. */
export function registerKnown(box: Box, partnerRow: string, input: KnownInput, now = Date.now()): KnownResult {
  const name = input.name.trim(), contact = input.contact.trim(), need = input.need.trim()
  if (!name || !contact) return { ok: false, error: 'empty' }
  if (isKnownAlready(box, contact, now)) return { ok: false, error: 'exists' }
  const terms = termsAt(box, now)
  const holdDays = terms?.holdLeadDays ?? 60
  const until = now + holdDays * DAY_MS
  const houseName = box.one('house', 'house')?.name ?? ''
  const partnerBuyer = box.one('buyer', partnerRow)
  const partnerRoute = box.all('route').find((r) => r.partner === partnerRow && !r.off)
  const link = partnerRoute ? `/r/${partnerRoute.code}` : undefined
  const forwardText = !input.knows ? forwardMessage(houseName, name, partnerRow, partnerBuyer?.partner?.code, link) : undefined
  let leadId = newId()
  box.together(() => {
    const table = leadTableOf(box)
    if (table && input.knows) {
      const nameField = table.fields[0]?.id ?? 'name'
      const phoneField = table.fields.find((f) => f.type === 'phone')?.id
      const mailField = table.fields.find((f) => f.type === 'email')?.id
      const values: Record<string, string> = { [nameField]: name }
      if (isMail(contact) && mailField) values[mailField] = contact
      else if (!isMail(contact) && phoneField) values[phoneField] = contact
      const made: Row = box.put('row', { id: leadId, table: table.id, order: box.all('row').length + 1, by: box.me, at: now, made: now, values } as Row)
      leadId = made.id
      startReach(box, leadId, { source: 'partner' })
    }
    const known: Known = {
      id: newId(),
      partner: partnerRow,
      lead: leadId,
      name,
      contact,
      ...(need ? { need } : {}),
      knows: input.knows,
      ...(input.knows ? {} : { textOnly: true as const }),
      step: 'received',
      until,
      steps: [{ to: 'received', by: box.me, at: now }],
      by: box.me,
      at: now,
    }
    box.put('known', known)
  })
  const created = box.all('known').find((k) => k.partner === partnerRow && k.at === now && k.name === name)!
  return { ok: true, known: created, textOnly: !input.knows, ...(forwardText ? { forwardText } : {}) }
}

/** Advance a registered person's step. */
export function moveKnownStep(box: Box, id: string, to: Known['step'], note?: string, now = Date.now()): boolean {
  const cur = box.one('known', id); if (!cur || cur.step === to) return false
  box.patch('known', id, { step: to, steps: [...cur.steps, { to, by: box.me, at: now, ...(note?.trim() ? { note: note.trim() } : {}) }] })
  return true
}

/** Privacy-safe view of a registered lead for a partner's own page: first name or "a customer", step, and never sums/phones/addresses. */
export function partnerKnownView(k: Known, fallbackLabel: string): { id: string; label: string; step: Known['step']; until: number; textOnly: boolean } {
  const first = k.name.trim().split(/\s+/)[0]
  return { id: k.id, label: first || fallbackLabel, step: k.step, until: k.until, textOnly: !!k.textOnly }
}
