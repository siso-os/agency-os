// uihub: siso:bos-account-menu
// Everything about you behind your own face: who you are and whether you are free, your page, how the screen looks, the
// settings, another account, and the way out. Choosing a state or an account opens in place, under its own row, so the
// menu never sends the hand sideways.
import { useMemo, useState, type ReactElement, type ReactNode } from 'react'
import { ArrowLeftRight, Check, ChevronDown, ExternalLink, LogOut, Plus } from 'lucide-react'
import { Menu } from '@base-ui/react/menu'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT, type BosKey } from './say.ts'
import { pulledDown } from './use-sheet.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/face.tsx'
import './loved.css'

export type Availability = 'free' | 'busy' | 'away' | 'off'
const STATES: Availability[] = ['free', 'busy', 'away', 'off']
const say = (state: Availability): BosKey => `me.${state}`

export interface AccountLink {
  id: string
  label: string
  icon?: ReactNode
  /** What it is now, at the end of the row: the look's name, a number waiting. */
  value?: string
  /** A drawing at the end of the row, and whether it is on: the row is then the switch (`DaySky`). */
  drawing?: ReactNode
  checked?: boolean
  /** A small filled word: "New", "-20%". */
  tag?: string
  href?: string
  /** Leaves this app: opens beside it, and says so with an arrow. */
  external?: boolean
  onPick?: () => void
  /** Leaves the menu open: a switch of light and dark, seen at once. */
  stay?: boolean
}
export interface AccountRef { id: string; name: string; line?: string; photo?: string }

export interface AccountMenuProps extends BosCommon {
  person: { name: string; line?: string; photo?: string }
  availability?: Availability
  onAvailability?: (next: Availability) => void
  /** Rows, in groups with a line between them. */
  groups?: AccountLink[][]
  /** Others this person may be: another business they own, another role in a demo. */
  accounts?: AccountRef[]
  account?: string
  onAccount?: (id: string) => void
  onAddAccount?: () => void
  /** The words over the accounts; "Switch account" when left out. */
  accountsLabel?: string
  onSignOut?: () => void
  /** After a row that leaves the menu: a phone's side sheet closes behind it. */
  onPicked?: () => void
  /** What opens it: their face (a top bar), their face and name (the foot of a side nav), your own button, or `open`: no
   *  button at all, the menu drawn in place (inside a phone's sheet, on a settings page). */
  face?: 'avatar' | 'row' | 'open' | ReactElement
  side?: 'top' | 'bottom' | 'inline-end'
  align?: 'start' | 'center' | 'end'
}

interface RowProps { flat: boolean; stay?: boolean; href?: string; external?: boolean; onPick?: () => void; children: ReactNode; className?: string; [data: `data-${string}`]: string | boolean | undefined; 'aria-expanded'?: boolean; 'aria-checked'?: boolean; role?: string }
function Row({ flat, stay, href, external, onPick, children, className, ...rest }: RowProps) {
  const look = ['bos-me-row', className].filter(Boolean).join(' '), away = external ? { target: '_blank', rel: 'noreferrer' } : {}
  if (flat) return href ? <a {...rest} className={look} href={href} {...away} onClick={onPick}>{children}</a> : <button {...rest} type="button" className={look} onClick={onPick}>{children}</button>
  return <Menu.Item {...rest} className={look} closeOnClick={!stay} onClick={onPick} render={href ? <a href={href} {...away} /> : undefined}>{children}</Menu.Item>
}

export function AccountMenu({
  person, availability, onAvailability, groups = [], accounts = [], account, onAccount, onAddAccount, accountsLabel, onSignOut, onPicked,
  face = 'avatar', side = 'bottom', align = 'end', status, why, onRetry, readOnly, className,
}: AccountMenuProps) {
  const t = useBosT(), [unfolded, unfold] = useState<'state' | 'accounts' | null>(null), [on, setOn] = useState(false), pull = useMemo(() => pulledDown(() => setOn(false)), [])
  const flat = face === 'open', others = accounts.filter((one) => one.id !== account), changes = !readOnly
  const photo = (size: number) => <span className="bos-me-face"><Face name={person.name} src={person.photo} size={size} />{availability ? <i data-state={availability} aria-hidden="true" /> : null}</span>
  const gone = (then?: () => void) => () => { then?.(); onPicked?.() }
  const fold = (which: 'state' | 'accounts') => unfold((now) => (now === which ? null : which))

  const panel = (
    <>
      <div className="bos-me-head">
        {photo(40)}
        <span className="bos-me-who"><Trunc className="bos-me-name">{person.name}</Trunc>{person.line ? <Trunc className="bos-me-line">{person.line}</Trunc> : null}</span>
        {availability && !onAvailability ? <span className="bos-me-chip" data-state={availability}>{t(say(availability))}</span> : null}
      </div>
      {availability && onAvailability ? (
        <div className="bos-me-group">
          <Row flat={flat} stay onPick={changes ? () => fold('state') : undefined} aria-expanded={unfolded === 'state'} data-row="state">
            <span className="bos-me-dot" data-state={availability} aria-hidden="true" /><span className="bos-me-label">{t(say(availability))}</span>
            {changes ? <><span className="bos-me-value">{t('me.change')}</span><ChevronDown className="bos-me-turn" data-open={unfolded === 'state' || undefined} aria-hidden="true" /></> : null}
          </Row>
          {unfolded === 'state' ? <div className="bos-me-fold">{STATES.map((one) => (
            <Row key={one} flat={flat} stay role={flat ? 'radio' : 'menuitemradio'} aria-checked={one === availability} data-pick={one} onPick={() => { onAvailability(one); unfold(null) }}>
              <span className="bos-me-dot" data-state={one} aria-hidden="true" /><span className="bos-me-label">{t(say(one))}</span>{one === availability ? <Check aria-hidden="true" /> : null}
            </Row>
          ))}</div> : null}
        </div>
      ) : null}
      {groups.filter((group) => group.length).map((group, i) => (
        <div className="bos-me-group" key={i}>{group.map((link) => (
          <Row key={link.id} flat={flat} stay={link.stay} href={link.href} external={link.external} onPick={link.stay ? link.onPick : gone(link.onPick)} data-row={link.id} role={link.checked === undefined ? undefined : flat ? 'switch' : 'menuitemcheckbox'} aria-checked={link.checked}>
            {link.icon ? <span className="bos-me-icon" aria-hidden="true">{link.icon}</span> : null}
            <Trunc className="bos-me-label">{link.label}</Trunc>
            {link.tag ? <span className="bos-me-tag">{link.tag}</span> : null}
            {link.value ? <span className="bos-me-value">{link.value}</span> : null}{link.drawing}
            {link.external ? <ExternalLink className="bos-me-out" aria-label={t('me.newTab')} /> : null}
          </Row>
        ))}</div>
      ))}
      {(changes && ((others.length && onAccount) || onAddAccount)) || onSignOut ? (
        <div className="bos-me-foot">
          {changes && ((others.length && onAccount) || onAddAccount) ? <>
            <Row flat={flat} stay onPick={() => fold('accounts')} aria-expanded={unfolded === 'accounts'} data-row="accounts">
              <span className="bos-me-icon" aria-hidden="true"><ArrowLeftRight /></span><span className="bos-me-label">{accountsLabel ?? t('me.switch')}</span>
              {unfolded === 'accounts' ? null : <span className="bos-me-stack" aria-hidden="true">{others.slice(0, 3).map((one) => <Face key={one.id} name={one.name} src={one.photo} size={20} />)}</span>}
              <ChevronDown className="bos-me-turn" data-open={unfolded === 'accounts' || undefined} aria-hidden="true" />
            </Row>
            {unfolded === 'accounts' ? <div className="bos-me-fold bos-me-accounts">
              {others.slice(0, 40).map((one) => <Row key={one.id} flat={flat} data-account={one.id} onPick={gone(() => onAccount?.(one.id))}><Face name={one.name} src={one.photo} size={28} /><span className="bos-me-who"><Trunc className="bos-me-label">{one.name}</Trunc>{one.line ? <Trunc className="bos-me-line">{one.line}</Trunc> : null}</span></Row>)}
              {onAddAccount ? <Row flat={flat} data-account="new" onPick={gone(onAddAccount)}><span className="bos-me-icon" aria-hidden="true"><Plus /></span><span className="bos-me-label">{t('me.add')}</span></Row> : null}
            </div> : null}
          </> : null}
          {onSignOut ? <Row flat={flat} data-sign-out="" onPick={gone(onSignOut)}><span className="bos-me-icon" aria-hidden="true"><LogOut /></span><span className="bos-me-label">{t('me.out')}</span></Row> : null}
        </div>
      ) : null}
    </>
  )

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('me.label')} height={flat ? 320 : 48}>{() => flat
      ? <section className={['bos bos-me', className].filter(Boolean).join(' ')} data-flat="" aria-label={t('me.label')}>{panel}</section>
      : (
        <Menu.Root open={on} onOpenChange={(open) => { setOn(open); if (!open) unfold(null) }}>
          {typeof face === 'object' ? <Menu.Trigger render={face} /> : (
            <Menu.Trigger className={['bos bos-me-open', className].filter(Boolean).join(' ')} data-face={face} data-person="" aria-label={`${t('me.label')}: ${person.name}`}>
              {photo(face === 'row' ? 34 : 36)}
              {face === 'row' ? <><span className="bos-me-who"><Trunc className="bos-me-name">{person.name}</Trunc>{person.line ? <Trunc className="bos-me-line">{person.line}</Trunc> : null}</span><ChevronDown aria-hidden="true" /></> : null}
            </Menu.Trigger>
          )}
          <Menu.Portal><Menu.Positioner className="bos-me-place" side={side} align={align} sideOffset={8}><Menu.Popup ref={pull} className="bos bos-me">{panel}</Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      )}</BosFrame>
  )
}
