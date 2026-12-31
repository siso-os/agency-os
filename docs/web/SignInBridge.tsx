// /b/docs/dang-nhap?req=..., the one step between AFFiNE's "Sign in" and AFFiNE's own session: AFFiNE sent the browser
// to the host's OIDC authorize endpoint, which parked the request and sent it here. Signed in to the host, the person
// approves without a click (first-party; they opened Docs themselves): POST /api/b/docs/oidc/approve, then the browser
// goes back to AFFiNE with a one-use code. Not signed in: the host's login first, then back here.
import { useEffect, useRef, useState } from 'react'
import type { DocsKit } from './DocsPage'
import { docsT as t } from './words'

export default function SignInBridge({ kit, req, onSignedOut, hostName = 'Agency OS' }: { kit: DocsKit; req: string | null; onSignedOut: () => void; hostName?: string }) {
  const [state, setState] = useState<{ kind: 'working' } | { kind: 'error'; message: string }>({ kind: 'working' })
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    if (!req) {
      setState({ kind: 'error', message: t('missingReq') })
      return
    }
    void kit.call<{ redirect: string }>('/api/b/docs/oidc/approve', { method: 'POST', body: JSON.stringify({ req }) }).then((r) => {
      if (r.kind === 'ok') window.location.replace(r.data.redirect)
      else if (r.kind === 'signedOut') onSignedOut()
      else setState({ kind: 'error', message: r.message })
    })
  }, [kit, req, onSignedOut])

  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-4 py-16 text-center">
      <h1 className="m-0 font-serif text-2xl font-medium">{t('docs')}</h1>
      {state.kind === 'working' ? (
        <p className="m-0 text-sm text-muted-foreground" aria-busy="true">{t('signingIn', { host: hostName })}</p>
      ) : (
        <>
          <p className="m-0 text-sm text-crit" role="alert">{state.message}</p>
          <a href="/b/docs" className="inline-flex min-h-11 items-center justify-center text-sm text-action-ink">{t('backToDocs')}</a>
        </>
      )}
    </div>
  )
}
