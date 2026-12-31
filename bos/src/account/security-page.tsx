// uihub: siso:bos-security-page
// Passkeys and two-step verification, places you are signed in (drawn device, location, last used, sign out one or all others),
// recent sign-ins with odd ones marked, and one-time recovery codes that require confirming you saved them.
import { useState } from 'react'
import { useBrief } from '../hooks/time.ts'
import { Check, Copy, Download, KeyRound, Laptop, LogOut, Monitor, Plus, RefreshCw, ShieldAlert, ShieldCheck, Smartphone, Trash2 } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, StatusBadge } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Switch } from '../parts/switch.tsx'
import { copyToClipboard, formatAcctDate } from './shared.tsx'
import './account.css'

export interface PasskeyItem {
  id: string
  name: string
  addedOn: string
  lastUsedOn?: string | null
}

export type DeviceKind = 'laptop' | 'phone' | 'desktop'

export interface ActiveSession {
  id: string
  deviceName: string
  kind: DeviceKind
  location: string
  ipMasked: string
  lastUsed: string
  current?: boolean
}

export interface SignInEvent {
  id: string
  when: string
  location: string
  device: string
  ipMasked: string
  kind: 'ok' | 'unusual' | 'failed'
  flagged?: boolean
}

export interface SecurityPageProps extends BosCommon {
  passkeys: readonly PasskeyItem[]
  twoStepEnabled: boolean
  sessions: readonly ActiveSession[]
  signIns: readonly SignInEvent[]
  /** Count of unused recovery codes remaining. */
  recoveryCodesLeft: number
  recoveryCodesTotal: number
  /** Newly issued codes to show ONCE (plainly made-up/masked in demos). */
  oneTimeCodes?: readonly string[] | null
  onToggleTwoStep?: (next: boolean) => void
  onAddPasskey?: () => void
  onRemovePasskey?: (id: string) => void
  onSignOutSession?: (id: string) => void
  onSignOutAllOthers?: () => void
  onFlagSignIn?: (id: string) => void
  onGenerateRecoveryCodes?: () => readonly string[] | void
  onDismissOneTimeCodes?: () => void
}

function DeviceArt({ kind }: { kind: DeviceKind }) {
  const Icon = kind === 'phone' ? Smartphone : kind === 'desktop' ? Monitor : Laptop
  return (
    <span className="bos-sec-device-art" aria-hidden="true">
      <Icon size={20} />
    </span>
  )
}

export function SecurityPage({
  passkeys,
  twoStepEnabled,
  sessions,
  signIns,
  recoveryCodesLeft,
  recoveryCodesTotal,
  oneTimeCodes: propCodes,
  onToggleTwoStep,
  onAddPasskey,
  onRemovePasskey,
  onSignOutSession,
  onSignOutAllOthers,
  onFlagSignIn,
  onGenerateRecoveryCodes,
  onDismissOneTimeCodes,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: SecurityPageProps) {
  const t = useBosT()
  const [innerCodes, setInnerCodes] = useState<readonly string[] | null>(null)
  const [savedAck, setSavedAck] = useState(false)
  const [copied, setCopied] = useBrief<boolean>(false, 1800)
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({})
  const sessWin = useWindow(sessions, 12)
  const evtWin = useWindow(signIns, 12)

  const shownCodes = propCodes !== undefined ? propCodes : innerCodes
  const hasOtherSessions = sessions.some((s) => !s.current)

  const handleGenerate = () => {
    setSavedAck(false)
    setCopied(false)
    const issued = onGenerateRecoveryCodes?.()
    if (issued && issued.length) setInnerCodes(issued)
  }

  const handleCloseCodes = () => {
    if (!savedAck) return
    setInnerCodes(null)
    onDismissOneTimeCodes?.()
  }

  const handleCopyCodes = async () => {
    if (!shownCodes?.length) return
    const ok = await copyToClipboard(shownCodes.join('\n'))
    if (ok) {
      setCopied(true)
    }
  }

  const handleDownloadCodes = () => {
    if (!shownCodes?.length || typeof document === 'undefined') return
    const blob = new Blob([shownCodes.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'recovery-codes.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('acctSec.label')} height={520}>
      {() => (
        <div className={['bos bos-acct-page bos-sec', className].filter(Boolean).join(' ')}>
          <header className="bos-acct-page-head">
            <h1 className="bos-acct-h1">{t('acctSec.title')}</h1>
          </header>

          <section className="bos-acct-section" aria-labelledby="bos-sec-methods-h">
            <h2 id="bos-sec-methods-h" className="bos-acct-h2">{t('acctSec.methods')}</h2>
            <div className="bos-sec-cards">
              <div className="bos-sec-block">
                <div className="bos-sec-block-head">
                  <div className="bos-sec-block-title">
                    <ShieldCheck size={18} aria-hidden="true" />
                    <h3 className="bos-acct-h3">{t('acctSec.twoStep')}</h3>
                  </div>
                  <StatusBadge tone={twoStepEnabled ? 'ok' : 'warn'}>
                    {twoStepEnabled ? t('acctSec.twoStepOn') : t('acctSec.twoStepOff')}
                  </StatusBadge>
                </div>
                <div className="bos-sec-block-row">
                  <span className="bos-muted">{twoStepEnabled ? t('acctSec.twoStepOn') : t('acctSec.twoStepOff')}</span>
                  <Switch
                    checked={twoStepEnabled}
                    onCheckedChange={(next) => onToggleTwoStep?.(next)}
                    label={t('acctSec.toggleTwoStep')}
                    disabled={readOnly}
                  />
                </div>
              </div>

              <div className="bos-sec-block">
                <div className="bos-sec-block-head">
                  <div className="bos-sec-block-title">
                    <KeyRound size={18} aria-hidden="true" />
                    <h3 className="bos-acct-h3">{t('acctSec.passkeys')}</h3>
                  </div>
                  <span className="bos-muted">{t('acctSec.passkeyCount', { count: passkeys.length })}</span>
                </div>
                {passkeys.length ? (
                  <ul className="bos-sec-keylist">
                    {passkeys.map((pk) => (
                      <li key={pk.id}>
                        <div className="bos-sec-key-info">
                          <b><Trunc>{pk.name}</Trunc></b>
                          <small>
                            {t('acctSec.added', { date: formatAcctDate(pk.addedOn) })}
                            {' · '}
                            {pk.lastUsedOn ? t('acctSec.lastUsed', { date: formatAcctDate(pk.lastUsedOn) }) : t('acctSec.neverUsed')}
                          </small>
                        </div>
                        {!readOnly && onRemovePasskey ? (
                          <button type="button" className="bos-sec-icon-btn" onClick={() => onRemovePasskey(pk.id)} aria-label={t('acctSec.removeKey', { name: pk.name })}>
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {!readOnly && onAddPasskey ? (
                  <Button variant="outline" size="sm" onClick={onAddPasskey}>
                    <Plus size={14} aria-hidden="true" />
                    {t('acctSec.addPasskey')}
                  </Button>
                ) : null}
              </div>
            </div>
          </section>

          <section className="bos-acct-section" aria-labelledby="bos-sec-rec-h">
            <div className="bos-sec-recovery">
              <div className="bos-sec-recovery-info">
                <h2 id="bos-sec-rec-h" className="bos-acct-h3">{t('acctSec.recovery')}</h2>
                <span className="bos-muted">
                  {recoveryCodesTotal > 0 ? t('acctSec.recoveryLeft', { left: recoveryCodesLeft, total: recoveryCodesTotal }) : t('acctSec.recoveryNone')}
                </span>
              </div>
              {!readOnly && onGenerateRecoveryCodes ? (
                <Button variant="outline" size="sm" onClick={handleGenerate}>
                  <RefreshCw size={14} aria-hidden="true" />
                  {t('acctSec.generateCodes')}
                </Button>
              ) : null}
            </div>
          </section>

          <section className="bos-acct-section" aria-labelledby="bos-sec-dev-h">
            <div className="bos-acct-section-head">
              <h2 id="bos-sec-dev-h" className="bos-acct-h2">{t('acctSec.devices')}</h2>
              {!readOnly && hasOtherSessions && onSignOutAllOthers ? (
                <Button variant="outline" size="sm" onClick={onSignOutAllOthers}>
                  <LogOut size={14} aria-hidden="true" />
                  {t('acctSec.signOutOthers')}
                </Button>
              ) : null}
            </div>
            {sessions.length ? (
              <>
                <ul className="bos-sec-list">
                  {sessWin.shown.map((sess) => (
                    <li key={sess.id} data-current={sess.current || undefined}>
                      <DeviceArt kind={sess.kind} />
                      <div className="bos-sec-row-main">
                        <div className="bos-sec-row-title">
                          <b><Trunc>{sess.deviceName}</Trunc></b>
                          {sess.current ? <span className="bos-chip" data-tone="ok">{t('acctSec.thisDevice')}</span> : null}
                        </div>
                        <small>{sess.location} · <span className="bos-acct-pill-mono">{sess.ipMasked}</span> · {sess.lastUsed}</small>
                      </div>
                      {!sess.current && !readOnly && onSignOutSession ? (
                        <Button variant="ghost" size="sm" onClick={() => onSignOutSession(sess.id)}>
                          {t('acctSec.signOutOne')}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {sessWin.hasMore ? <MoreRow shown={sessWin.shown.length} total={sessWin.total} step={sessWin.step} onMore={sessWin.showMore} /> : null}
              </>
            ) : (
              <p className="bos-acct-empty">{t('acctSec.noDevices')}</p>
            )}
          </section>

          <section className="bos-acct-section" aria-labelledby="bos-sec-evt-h">
            <h2 id="bos-sec-evt-h" className="bos-acct-h2">{t('acctSec.signIns')}</h2>
            {signIns.length ? (
              <>
                <ul className="bos-sec-list bos-sec-events">
                  {evtWin.shown.map((evt) => {
                    const odd = evt.kind !== 'ok'
                    const reported = Boolean(evt.flagged || flaggedIds[evt.id])
                    return (
                      <li key={evt.id} data-odd={odd || undefined}>
                        <span className="bos-sec-evt-icon" data-kind={evt.kind} aria-hidden="true">
                          {odd ? <ShieldAlert size={16} /> : <Check size={16} />}
                        </span>
                        <div className="bos-sec-row-main">
                          <div className="bos-sec-row-title">
                            <b><Trunc>{evt.device}</Trunc></b>
                            <StatusBadge tone={evt.kind === 'failed' ? 'crit' : evt.kind === 'unusual' ? 'warn' : 'ok'}>
                              {evt.kind === 'failed' ? t('acctSec.failed') : evt.kind === 'unusual' ? t('acctSec.unusual') : t('acctSec.ok')}
                            </StatusBadge>
                          </div>
                          <small>{evt.location} · <span className="bos-acct-pill-mono">{evt.ipMasked}</span> · {evt.when}</small>
                        </div>
                        {odd && !readOnly ? (
                          reported ? (
                            <span className="bos-chip" data-tone="warn">{t('acctSec.reported')}</span>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setFlaggedIds((prev) => ({ ...prev, [evt.id]: true }))
                                onFlagSignIn?.(evt.id)
                              }}
                            >
                              {t('acctSec.notMe')}
                            </Button>
                          )
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
                {evtWin.hasMore ? <MoreRow shown={evtWin.shown.length} total={evtWin.total} step={evtWin.step} onMore={evtWin.showMore} /> : null}
              </>
            ) : (
              <p className="bos-acct-empty">{t('acctSec.noEvents')}</p>
            )}
          </section>

          <Dialog open={Boolean(shownCodes?.length)} onOpenChange={(open) => { if (!open && savedAck) handleCloseCodes() }}>
            <DialogContent className="sm:max-w-md" showCloseButton={savedAck}>
              <DialogHeader>
                <DialogTitle>{t('acctSec.recovery')}</DialogTitle>
                <DialogDescription>{t('acctSec.codesWarning')}</DialogDescription>
              </DialogHeader>
              <div className="bos-sec-codes">
                {(shownCodes ?? []).map((code) => (
                  <code key={code} className="bos-acct-pill-mono">{code}</code>
                ))}
              </div>
              <div className="bos-sec-codes-tools">
                <Button variant="outline" size="sm" onClick={() => void handleCopyCodes()}>
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copied ? t('acctSec.copied') : t('acctSec.copyAll')}
                </Button>
                <Button variant="outline" size="sm" onClick={handleDownloadCodes}>
                  <Download size={14} aria-hidden="true" />
                  {t('acctSec.downloadTxt')}
                </Button>
              </div>
              <label className="bos-sec-ack">
                <input type="checkbox" checked={savedAck} onChange={(e) => setSavedAck(e.target.checked)} />
                <span>{t('acctSec.savedCheck')}</span>
              </label>
              <DialogFooter>
                <Button disabled={!savedAck} onClick={handleCloseCodes}>{t('acctSec.done')}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </BosFrame>
  )
}
