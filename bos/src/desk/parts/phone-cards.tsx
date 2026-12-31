// origin: siso build. Reusable phone-first table-to-card part: on desktop renders the existing table untouched;
// on a phone (< 768 px) renders single-column bordered cards with 20-item paging, eager priority on first 3 items,
// 44 px touch targets, and a quiet "Open table view" escape toggle.
import { useState, type MouseEvent, type ReactNode } from 'react'
import { LayoutGrid, Table2 } from 'lucide-react'
import { usePhone } from './use-over.ts'
import { usePartT } from '../../parts/words.ts'
import './phone-cards.css'

export interface PhoneCardField {
  id: string
  label: ReactNode
  value: ReactNode
  tone?: 'neutral' | 'ok' | 'warn' | 'crit' | 'action'
  numeric?: boolean
}

export interface PhoneCardSpec {
  key: string
  title: ReactNode
  subtitle?: ReactNode
  aside?: ReactNode
  media?: ReactNode
  badge?: ReactNode
  lead?: ReactNode
  fields?: PhoneCardField[]
  actions?: ReactNode
  selected?: boolean
  onOpen?: () => void
}

export interface PhoneCardListProps<T> {
  items: readonly T[]
  /** Build one card from an item. `eager` is true for the first 3 cards (above the fold on a phone). */
  renderCard: (item: T, meta: { index: number; eager: boolean }) => PhoneCardSpec
  /** The desktop table, rendered untouched above phone width (or when user opens table view). */
  table: ReactNode
  /** Accessible name for the card list. */
  label: string
  /** Cards per page on a phone (default 20). */
  pageSize?: number
  /** Offer a quiet "Open table view" button at the bottom on phones (default true). */
  allowTable?: boolean
  /** Rendered when `items` is empty on a phone. */
  empty?: ReactNode
  /** Optional explicit override for phone mode (defaults to `usePhone()`, < 768 px). */
  phone?: boolean
}

function isInnerControl(target: EventTarget | null, root: HTMLElement): boolean {
  if (!(target instanceof Element)) return false
  const hit = target.closest('a, button, input, select, textarea, label, [role="button"]')
  return !!hit && hit !== root
}

export function PhoneCardList<T>({
  items,
  renderCard,
  table,
  label,
  pageSize = 20,
  allowTable = true,
  empty = null,
  phone: forcedPhone,
}: PhoneCardListProps<T>) {
  const detected = usePhone()
  const isPhone = forcedPhone ?? detected
  const t = usePartT()
  const [shown, setShown] = useState(pageSize)
  const [asTable, setAsTable] = useState(false)

  // On desktop, return the table untouched with zero extra wrapper.
  if (!isPhone) return <>{table}</>

  if (!items.length) return <>{empty}</>

  if (asTable) {
    return (
      <div className="ds-cards-wrap">
        <div className="ds-cards-bar">
          <button type="button" className="ds-cards-toggle" onClick={() => setAsTable(false)}>
            <LayoutGrid aria-hidden="true" />
            <span>{t('cards.backToCards')}</span>
          </button>
        </div>
        {table}
      </div>
    )
  }

  const visible = items.slice(0, shown)
  const remaining = items.length - visible.length
  const nextStep = Math.min(pageSize, remaining)

  return (
    <div className="ds-cards-wrap">
      <ul className="ds-cards" aria-label={label}>
        {visible.map((item, index) => {
          const card = renderCard(item, { index, eager: index < 3 })
          const onClick = card.onOpen
            ? (event: MouseEvent<HTMLLIElement>) => {
                if (event.defaultPrevented || isInnerControl(event.target, event.currentTarget)) return
                if (window.getSelection()?.toString()) return
                card.onOpen!()
              }
            : undefined
          return (
            <li
              key={card.key}
              className="ds-card"
              data-open={card.onOpen ? '' : undefined}
              data-selected={card.selected ? '' : undefined}
              onClick={onClick}
            >
              <div className="ds-card-head">
                {card.lead ? <div className="ds-card-lead">{card.lead}</div> : null}
                {card.media ? <div className="ds-card-media">{card.media}</div> : null}
                <div className="ds-card-main">
                  <div className="ds-card-title">{card.title}</div>
                  {card.subtitle ? <div className="ds-card-sub">{card.subtitle}</div> : null}
                  {card.badge ? <div className="ds-card-badge">{card.badge}</div> : null}
                </div>
                {card.aside ? <div className="ds-card-aside">{card.aside}</div> : null}
              </div>
              {card.fields?.length ? (
                <dl className="ds-card-fields">
                  {card.fields.map((field) => (
                    <div key={field.id} className="ds-card-field" data-tone={field.tone}>
                      <dt>{field.label}</dt>
                      <dd data-num={field.numeric ? '' : undefined}>{field.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {card.actions ? <div className="ds-card-actions">{card.actions}</div> : null}
            </li>
          )
        })}
      </ul>
      {remaining > 0 ? (
        <button type="button" className="ds-cards-more" onClick={() => setShown((n) => n + pageSize)}>
          {t('cards.loadMore', { n: nextStep, left: remaining })}
        </button>
      ) : null}
      {allowTable ? (
        <div className="ds-cards-foot">
          <button type="button" className="ds-cards-toggle" onClick={() => setAsTable(true)}>
            <Table2 aria-hidden="true" />
            <span>{t('cards.openTable')}</span>
          </button>
        </div>
      ) : null}
    </div>
  )
}
