// /b/sso/vao: the one step between a tool beside the host and its own session (the sso block).
//   ?req=<id>               an OIDC tool (listmonk, Postiz) parked a sign-in request: POST /api/b/sso/approve, back with a code
//   ?app=<id>&next=<path>   a gate tool (changedetection.io behind Caddy forward_auth): POST /api/b/sso/ve, back with a ticket
// Signed in to the host, it goes on without a click (first party: the person opened the tool themselves). Not signed
// in: the login first, then back here. A role the tool is not for: the server's 403 text, nothing else.
import { useEffect, useRef, useState } from 'react'

type Result<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'signedOut'; message: string }
  | { kind: 'offline'; message: string }
  | { kind: 'error'; status: number; message: string }

export type SsoKit = { call<T>(path: string, init?: RequestInit): Promise<Result<T>> }

export default function SsoBridge({ kit, req, app, next, onSignedOut, hostName = 'Agency OS' }: {
  kit: SsoKit
  hostName?: string
  req: string | null
  app: string | null
  next: string | null
  onSignedOut: () => void
}) {
  const [state, setState] = useState<{ kind: 'working' } | { kind: 'error'; message: string; noAccess: boolean }>({ kind: 'working' })
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    const ask = req
      ? kit.call<{ redirect: string }>('/api/b/sso/approve', { method: 'POST', body: JSON.stringify({ req }) })
      : app
        ? kit.call<{ redirect: string }>('/api/b/sso/ve', { method: 'POST', body: JSON.stringify({ app, next: next ?? '/' }) })
        : null
    if (!ask) {
      setState({ kind: 'error', message: 'Thiếu mã yêu cầu đăng nhập. Mở lại ứng dụng.', noAccess: false })
      return
    }
    void ask.then((r) => {
      if (r.kind === 'ok') window.location.replace(r.data.redirect)
      else if (r.kind === 'signedOut') onSignedOut()
      else setState({ kind: 'error', message: r.message, noAccess: r.kind === 'error' && r.status === 403 })
    })
  }, [kit, req, app, next, onSignedOut])

  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-4 py-16 text-center">
      {/* A role the tool is not for gets a plain "no access" page (the server names the tool and the roles it is for). */}
      <h1 className="m-0 font-serif text-2xl font-medium">{state.kind === 'error' && state.noAccess ? 'Không có quyền truy cập' : `Đăng nhập bằng ${hostName}`}</h1>
      {state.kind === 'working' ? (
        <p className="m-0 text-sm text-muted-foreground" aria-busy="true">Đang mở ứng dụng bằng tài khoản {hostName}…</p>
      ) : (
        <>
          <p className="m-0 text-sm text-crit" role="alert">{state.message}</p>
          {state.noAccess ? <p className="m-0 text-sm text-muted-foreground">Cần quyền này? Nhờ CEO cấp vai trò phù hợp trong {hostName}.</p> : null}
          <a href="/" className="text-sm text-action-ink">Về {hostName}</a>
        </>
      )}
    </div>
  )
}
