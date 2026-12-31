// origin: siso build. What the customer pages draw the same way: a sum, a day, and how to reach somebody.
import { CopyText } from '@siso-blocks/bos'
import { MessageCircle } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { dialOf, digits, numberOf, numbersIn } from '../base/phones.ts'
import { day } from '../base/money-say.ts'
import { exact } from '../till/said.ts'
import { dayKey } from '../fields/values.ts'
import { talksOf } from './book.ts'
import { useT } from './said.ts'
import type { Customer } from './use.ts'
import { faceOf } from './who.ts'

export const sums = (all: Map<string, number>) => [...all].map(([currency, n]) => exact(n, currency)).join(' + ')
/** One short word that tells two of the same name apart: where they live. */
export const beside = ({ table, row }: Pick<Customer, 'table' | 'row'>) => { const { address, rest } = faceOf(table), said = (field?: { id: string }) => String((field && row.values[field.id]) ?? '').split('\n')[0]!; return said(rest.find((one) => one.type === 'text')) || said(address) }
export const dayOn = (at: number) => day(dayKey(at))
/** Their number, and where to write: the talk we have with them, or the app everybody here writes with. */
export function Reach({ row, phone, icon }: { row?: string; phone?: string; icon?: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), talk = talksOf(useAll('thread'), row ?? '-')[0], vi = lang === 'vi'
  if (!phone && !talk) return <span className="ws-cust-soft">–</span>
  return (
    <span className="ws-cust-reach">
      {phone ? [...new Set(numbersIn(phone).length > 1 ? numbersIn(phone) : [phone])].map((one) => <CopyText key={one} text={one}><a href={`tel:${dialOf(one)}`}>{one}</a></CopyText>) : null}
      {talk ? <a className="ws-cust-write" href={to('inbox', talk.id)}>{icon ? <MessageCircle aria-hidden="true" /> : null}{t.message}</a>
        : phone ? <a className="ws-cust-write" href={vi ? `https://zalo.me/${digits(dialOf(phone))}` : `https://wa.me/${numberOf(box, phone)}`} target="_blank" rel="noreferrer">{vi ? 'Zalo' : 'WhatsApp'}</a> : null}
    </span>
  )
}
