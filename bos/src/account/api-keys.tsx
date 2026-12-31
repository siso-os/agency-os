// uihub: siso:bos-api-keys
// Named API keys with what they may do, last used, shown once when created, and replaced cleanly with an overlap window
// so nothing breaks during rotation. Demo keys are plainly made up and masked; nothing is stored or logged.
import { useState } from 'react'
import { useBrief } from '../hooks/time.ts'
import { Check, Copy, KeyRound, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Input, StatusBadge } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { copyToClipboard, formatAcctDate } from './shared.tsx'
import './account.css'

export interface ApiKeyScope {
  id: string
  label: string
}

export interface ApiKeyRecord {
  id: string
  name: string
  /** Masked preview only, e.g. "sk_demo_••••9f2a". */
  prefix: string
  scopes: readonly string[]
  lastUsed?: string | null
  state: 'active' | 'rotating' | 'revoked'
  /** Set when rotating: when the old key stops working. */
  retiresOn?: string
}

export interface ApiKeysProps extends BosCommon {
  keys: readonly ApiKeyRecord[]
  scopes: readonly ApiKeyScope[]
  /** Return a newly minted (demo/masked) key string to display ONCE. */
  onCreate?: (name: string, scopeIds: string[]) => { key: string; record?: ApiKeyRecord } | string | void
  /** Replace without a gap: issue a new key while the old stays alive for `graceDays`. */
  onReplace?: (id: string, graceDays: number) => { key: string; retiresOn: string } | string | void
  onRevoke?: (id: string) => void
  /** Shown when a caller passes a one-time key externally. */
  onceKey?: string | null
  onDismissOnceKey?: () => void
  /** Reference date (ISO yyyy-mm-dd) for computing overlap retire date labels in demos. */
  today?: string
}

function dayPlus(iso: string, days: number): string {
  const base = Date.parse(`${iso}T12:00:00Z`)
  if (Number.isNaN(base)) return iso
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10)
}

export function ApiKeys({
  keys,
  scopes,
  onCreate,
  onReplace,
  onRevoke,
  onceKey: propOnce,
  onDismissOnceKey,
  today = '2026-12-23',
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ApiKeysProps) {
  const t = useBosT()
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [pickedScopes, setPickedScopes] = useState<string[]>([])
  const [formErr, setFormErr] = useState<string | null>(null)
  const [replaceTarget, setReplaceTarget] = useState<ApiKeyRecord | null>(null)
  const [graceDays, setGraceDays] = useState(7)
  const [innerOnce, setInnerOnce] = useState<string | null>(null)
  const [ackSaved, setAckSaved] = useState(false)
  const [copied, setCopied] = useBrief<boolean>(false, 1800)
  const win = useWindow(keys, 20)

  const shownOnce = propOnce !== undefined ? propOnce : innerOnce
  const scopeLabel = (id: string) => scopes.find((s) => s.id === id)?.label ?? id

  const toggleScope = (id: string) => {
    setFormErr(null)
    setPickedScopes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const submitCreate = () => {
    if (!newName.trim()) {
      setFormErr(t('acctKey.needName'))
      return
    }
    if (!pickedScopes.length) {
      setFormErr(t('acctKey.needScope'))
      return
    }
    const res = onCreate?.(newName.trim(), pickedScopes)
    const secret = typeof res === 'string' ? res : res?.key
    setCreateOpen(false)
    setNewName('')
    setPickedScopes([])
    setFormErr(null)
    if (secret) {
      setAckSaved(false)
      setCopied(false)
      setInnerOnce(secret)
    }
  }

  const submitReplace = () => {
    if (!replaceTarget) return
    const res = onReplace?.(replaceTarget.id, graceDays)
    const secret = typeof res === 'string' ? res : res?.key
    setReplaceTarget(null)
    if (secret) {
      setAckSaved(false)
      setCopied(false)
      setInnerOnce(secret)
    }
  }

  const handleCopy = async () => {
    if (!shownOnce) return
    const ok = await copyToClipboard(shownOnce)
    if (ok) {
      setCopied(true)
    }
  }

  const dismissOnce = () => {
    if (!ackSaved) return
    setInnerOnce(null)
    onDismissOnceKey?.()
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('acctKey.label')} height={280}>
      {() => (
        <div className={['bos bos-keys', className].filter(Boolean).join(' ')}>
          <header className="bos-acct-section-head">
            <h2 className="bos-acct-h2">{t('acctKey.title')}</h2>
            {!readOnly ? (
              <Button size="sm" onClick={() => { setFormErr(null); setCreateOpen(true) }}>
                <Plus size={14} aria-hidden="true" />
                {t('acctKey.create')}
              </Button>
            ) : null}
          </header>

          {keys.length ? (
            <>
              <div className="bos-keys-wrap">
                <table className="bos-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('acctKey.name')}</th>
                      <th scope="col">{t('acctKey.prefix')}</th>
                      <th scope="col">{t('acctKey.scopes')}</th>
                      <th scope="col">{t('acctKey.lastUsed')}</th>
                      <th scope="col">{t('acctKey.status')}</th>
                      {!readOnly ? <th scope="col" data-num=""><span className="bos-acct-sr">{t('acctKey.replace')}</span></th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {win.shown.map((k) => (
                      <tr key={k.id} data-revoked={k.state === 'revoked' || undefined}>
                        <th scope="row">
                          <span className="bos-keys-name">
                            <KeyRound size={14} aria-hidden="true" />
                            <Trunc>{k.name}</Trunc>
                          </span>
                        </th>
                        <td className="bos-acct-pill-mono bos-muted">{k.prefix}</td>
                        <td>
                          <div className="bos-keys-scopes">
                            {k.scopes.map((sid) => (
                              <span key={sid} className="bos-chip" data-tone="quiet">{scopeLabel(sid)}</span>
                            ))}
                          </div>
                        </td>
                        <td className="bos-num bos-muted">{k.lastUsed ? formatAcctDate(k.lastUsed) : t('acctKey.never')}</td>
                        <td>
                          <div className="bos-keys-state">
                            <StatusBadge tone={k.state === 'active' ? 'ok' : k.state === 'rotating' ? 'warn' : 'quiet'}>
                              {k.state === 'active' ? t('acctKey.active') : k.state === 'rotating' ? t('acctKey.rotating') : t('acctKey.revoked')}
                            </StatusBadge>
                            {k.retiresOn ? <small>{t('acctKey.retiresOn', { date: formatAcctDate(k.retiresOn) })}</small> : null}
                          </div>
                        </td>
                        {!readOnly ? (
                          <td data-num="">
                            {k.state !== 'revoked' ? (
                              <div className="bos-keys-acts">
                                <Button size="xs" variant="outline" onClick={() => setReplaceTarget(k)}>
                                  <RefreshCw size={13} aria-hidden="true" />
                                  {t('acctKey.replace')}
                                </Button>
                                <Button size="xs" variant="ghost" onClick={() => onRevoke?.(k.id)} aria-label={`${t('acctKey.revoke')}: ${k.name}`}>
                                  <Trash2 size={13} aria-hidden="true" />
                                </Button>
                              </div>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
            </>
          ) : (
            <p className="bos-acct-empty">{t('acctKey.empty')}</p>
          )}

          {/* Create key dialog */}
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{t('acctKey.create')}</DialogTitle>
              </DialogHeader>
              <div className="bos-keys-form">
                <Field label={t('acctKey.name')} required>
                  {(ctl) => (
                    <Input
                      {...ctl}
                      value={newName}
                      placeholder={t('acctKey.nameHint')}
                      onChange={(e) => { setNewName(e.target.value); if (formErr) setFormErr(null) }}
                    />
                  )}
                </Field>
                <fieldset className="bos-keys-scope-pick">
                  <legend>{t('acctKey.scopes')}</legend>
                  <div className="bos-keys-scope-list">
                    {scopes.map((s) => (
                      <label key={s.id}>
                        <input
                          type="checkbox"
                          checked={pickedScopes.includes(s.id)}
                          onChange={() => toggleScope(s.id)}
                        />
                        <span>{s.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                {formErr ? <p className="bos-bill-err" role="alert">{formErr}</p> : null}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>{t('acctKey.cancel')}</Button>
                <Button onClick={submitCreate}>{t('acctKey.make')}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Replace without gap dialog */}
          <Dialog open={Boolean(replaceTarget)} onOpenChange={(open) => { if (!open) setReplaceTarget(null) }}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{replaceTarget ? t('acctKey.replaceTitle', { name: replaceTarget.name }) : ''}</DialogTitle>
                <DialogDescription>{t('acctKey.replaceWarn', { date: formatAcctDate(dayPlus(today, graceDays)) })}</DialogDescription>
              </DialogHeader>
              <div className="bos-keys-grace">
                <span>{t('acctKey.graceDays')}</span>
                <div className="bos-keys-grace-opts" role="group" aria-label={t('acctKey.graceDays')}>
                  {[1, 7, 30].map((d) => (
                    <button key={d} type="button" aria-pressed={graceDays === d} onClick={() => setGraceDays(d)}>
                      {t('acctKey.daysUnit', { days: d })}
                    </button>
                  ))}
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setReplaceTarget(null)}>{t('acctKey.cancel')}</Button>
                <Button onClick={submitReplace}>{t('acctKey.issueReplacement')}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Show-once secret dialog */}
          <Dialog open={Boolean(shownOnce)} onOpenChange={(open) => { if (!open && ackSaved) dismissOnce() }}>
            <DialogContent className="sm:max-w-md" showCloseButton={ackSaved}>
              <DialogHeader>
                <DialogTitle>{t('acctKey.onceTitle')}</DialogTitle>
                <DialogDescription>{t('acctKey.onceWarn')}</DialogDescription>
              </DialogHeader>
              <div className="bos-keys-once">
                <code className="bos-acct-pill-mono">{shownOnce}</code>
                <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copied ? t('acctKey.copied') : t('acctKey.copy')}
                </Button>
              </div>
              <label className="bos-sec-ack">
                <input type="checkbox" checked={ackSaved} onChange={(e) => setAckSaved(e.target.checked)} />
                <span>{t('acctKey.copiedCheck')}</span>
              </label>
              <DialogFooter>
                <Button disabled={!ackSaved} onClick={dismissOnce}>{t('acctKey.close')}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </BosFrame>
  )
}
