// uihub: siso:bos-invite-people
// Paste many email addresses at once, assign a role to each (or apply one to all), flag invalid entries before sending,
// and track who has not answered yet with resend and revoke.
import { useMemo, useState } from 'react'
import { Check, RefreshCw, Send, Trash2, X } from 'lucide-react'
import { Button, Textarea, formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './account.css'

export interface InviteRoleOption {
  id: string
  label: string
}

export interface PendingInvite {
  id: string
  email: string
  roleId: string
  daysWaiting: number
}

export interface InvitePeopleProps extends BosCommon {
  roles: readonly InviteRoleOption[]
  pending: readonly PendingInvite[]
  /** Optional list of existing staff/customer emails to reject immediately at entry time (case-insensitive). */
  blockedEmails?: readonly string[]
  onSend?: (entries: Array<{ email: string; roleId: string }>) => void
  onResend?: (id: string) => void
  onRevoke?: (id: string) => void
  defaultText?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function parseEmails(raw: string): string[] {
  const parts = raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
  return [...new Set(parts)]
}

export function InvitePeople({
  roles,
  pending,
  blockedEmails = [],
  onSend,
  onResend,
  onRevoke,
  defaultText = '',
  status,
  why,
  onRetry,
  readOnly,
  className,
}: InvitePeopleProps) {
  const t = useBosT()
  const firstRole = roles[0]?.id ?? ''
  const [raw, setRaw] = useState(defaultText)
  const [bulkRole, setBulkRole] = useState(firstRole)
  const [roleOverrides, setRoleOverrides] = useState<Record<string, string>>({})
  const [dropped, setDropped] = useState<Record<string, boolean>>({})
  const [resentIds, setResentIds] = useState<Record<string, boolean>>({})
  const win = useWindow(pending, 15)

  const blockedSet = useMemo(() => {
    const set = new Set<string>()
    for (const e of blockedEmails) set.add(e.trim().toLowerCase())
    for (const p of pending) set.add(p.email.trim().toLowerCase())
    return set
  }, [blockedEmails, pending])

  const parsed = useMemo(() => {
    return parseEmails(raw)
      .filter((e) => !dropped[e])
      .map((email) => {
        const formatOk = EMAIL_RE.test(email)
        const blocked = formatOk && blockedSet.has(email)
        return { email, valid: formatOk && !blocked, blocked, roleId: roleOverrides[email] ?? bulkRole }
      })
  }, [raw, dropped, roleOverrides, bulkRole, blockedSet])

  const valid = parsed.filter((p) => p.valid)
  const blockedCount = parsed.filter((p) => p.blocked).length
  const invalidCount = parsed.length - valid.length - blockedCount
  const roleLabel = (id: string) => roles.find((r) => r.id === id)?.label ?? id

  const handleApplyAll = () => {
    setRoleOverrides({})
  }

  const handleSend = () => {
    if (!valid.length) return
    onSend?.(valid.map(({ email, roleId }) => ({ email, roleId })))
    setRaw('')
    setRoleOverrides({})
    setDropped({})
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('acctInv.label')} height={360}>
      {() => (
        <div className={['bos bos-inv', className].filter(Boolean).join(' ')}>
          <header className="bos-acct-section-head">
            <h2 className="bos-acct-h2">{t('acctInv.title')}</h2>
          </header>

          {!readOnly ? (
            <div className="bos-inv-compose">
              <div className="bos-inv-paste">
                <label className="bos-acct-h3" htmlFor="bos-inv-area">{t('acctInv.pasteLabel')}</label>
                <Textarea
                  id="bos-inv-area"
                  rows={3}
                  value={raw}
                  placeholder="linh@harbour.test, mark@harbour.test"
                  onChange={(e) => { setRaw(e.target.value); setDropped({}) }}
                />
                <small className="bos-muted">{t('acctInv.pasteHint')}</small>
              </div>

              <div className="bos-inv-bulk">
                <label className="bos-inv-bulk-field">
                  <span className="bos-muted">{t('acctInv.defaultRole')}</span>
                  <select className="bos-acct-select" value={bulkRole} onChange={(e) => setBulkRole(e.target.value)}>
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </label>
                {parsed.length > 1 ? (
                  <Button variant="ghost" size="sm" onClick={handleApplyAll}>{t('acctInv.applyAll')}</Button>
                ) : null}
              </div>

              {parsed.length ? (
                <div className="bos-inv-staging">
                  <div className="bos-inv-staging-head">
                    <b>{t('acctInv.toSend', { count: formatNumber(valid.length) })}</b>
                    {invalidCount ? <span className="bos-chip" data-tone="crit">{t('acctInv.badCount', { count: formatNumber(invalidCount) })}</span> : null}
                    {blockedCount ? <span className="bos-chip" data-tone="warn">{t('acctInv.blockedCount', { count: formatNumber(blockedCount) })}</span> : null}
                  </div>
                  <ul className="bos-inv-rows">
                    {parsed.slice(0, 40).map((row) => (
                      <li key={row.email} data-bad={!row.valid || undefined}>
                        <span className="bos-inv-email"><Trunc>{row.email}</Trunc></span>
                        {row.valid ? (
                          <select
                            className="bos-acct-select bos-inv-role"
                            value={row.roleId}
                            aria-label={t('acctInv.roleFor', { email: row.email })}
                            onChange={(e) => setRoleOverrides((prev) => ({ ...prev, [row.email]: e.target.value }))}
                          >
                            {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                          </select>
                        ) : row.blocked ? (
                          <span className="bos-chip" data-tone="warn">{t('acctInv.blockedBadge')}</span>
                        ) : null}
                        <button
                          type="button"
                          className="bos-bill-rm"
                          onClick={() => setDropped((prev) => ({ ...prev, [row.email]: true }))}
                          aria-label={t('acctInv.removeRow', { email: row.email })}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="bos-inv-send">
                <Button disabled={!valid.length} onClick={handleSend}>
                  <Send size={14} aria-hidden="true" />
                  {valid.length ? t('acctInv.send', { count: formatNumber(valid.length) }) : t('acctInv.sendEmpty')}
                </Button>
              </div>
            </div>
          ) : null}

          <section className="bos-acct-section" aria-labelledby="bos-inv-pend-h">
            <h3 id="bos-inv-pend-h" className="bos-acct-h3">{t('acctInv.pending', { count: formatNumber(pending.length) })}</h3>
            {pending.length ? (
              <>
                <ul className="bos-inv-pending">
                  {win.shown.map((p) => {
                    const resent = Boolean(resentIds[p.id])
                    return (
                      <li key={p.id}>
                        <div className="bos-inv-pend-main">
                          <b><Trunc>{p.email}</Trunc></b>
                          <small>
                            {roleLabel(p.roleId)}
                            {' · '}
                            {p.daysWaiting <= 0 ? t('acctInv.sentToday') : t('acctInv.sentAgo', { days: formatNumber(p.daysWaiting) })}
                          </small>
                        </div>
                        {!readOnly ? (
                          <div className="bos-inv-pend-acts">
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={resent}
                              onClick={() => {
                                setResentIds((prev) => ({ ...prev, [p.id]: true }))
                                onResend?.(p.id)
                              }}
                            >
                              {resent ? <Check size={13} aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
                              {resent ? t('acctInv.resent') : t('acctInv.resend')}
                            </Button>
                            <Button variant="ghost" size="xs" onClick={() => onRevoke?.(p.id)} aria-label={`${t('acctInv.revoke')}: ${p.email}`}>
                              <Trash2 size={13} aria-hidden="true" />
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
                {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
              </>
            ) : (
              <p className="bos-acct-empty">{t('acctInv.nonePending')}</p>
            )}
          </section>
        </div>
      )}
    </BosFrame>
  )
}
