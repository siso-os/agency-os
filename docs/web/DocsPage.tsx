// uihub: siso:status-badge
// /b/docs, the Docs block's launcher (replaces Notion). One page, three bands: the sidecar's state and "Open the editor"
// (AFFiNE, signed in with the host account in one click), the recent docs (AFFiNE's GraphQL through
// GET /api/b/docs/docs), and, for the CEO, read-only MCP tokens for agents. A quick "new page" form for staff.
// 0.2.0: the tenant's own SOP templates (DOCS_TEMPLATES_DIR) with a preview and "Make a doc from this template".
// 0.3.0: the list is the first view; a doc opens on the page with its text (GET /api/b/docs/docs/:id, ?doc=<id>), and
// "Edit in AFFiNE" opens the editor (?open=<path>). Words in the page's language (words.ts; Vietnamese by default).
// The host's kit and name come in through props (../../README.md: never by path), so the same page runs in any host.
import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useToolNavSlot } from '@siso-blocks/host/web'
import { safeWorkspacePath } from '../src/workspace-path'
import ToolFrame from './ToolFrame'
import { dateLocale, docsT as t } from './words'

export type Result<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'signedOut'; message: string }
  | { kind: 'offline'; message: string }
  | { kind: 'error'; status: number; message: string }

type Tone = 'ok' | 'live' | 'next' | 'warn' | 'info' | 'crit' | 'quiet'
type Any = ComponentType<any>

/** What the host lends the block: its kit and its fetch wrapper (four truthful states). */
export type DocsKit = {
  call<T>(path: string, init?: RequestInit): Promise<Result<T>>
  Button: Any
  Input: Any
  Skeleton: Any
  StatusBadge: ComponentType<{ tone: Tone; children: ReactNode; className?: string }>
  Empty: Any
  EmptyHeader: Any
  EmptyTitle: Any
  EmptyDescription: Any
}

type Status = {
  configured: boolean
  affine: boolean
  bridge: boolean
  version: string | null
  workspace: { id: string; name: string; url: string } | null
  openUrl?: string
  member: { state: string; last_sign_in_at: string | null } | null
  canManage: boolean
  canWrite?: boolean
  /** The sample pages may be made here (false on a server that holds real data; absent from an older status: manage). */
  canSeed?: boolean
}
type Doc = { id: string; title: string; updatedAt: string | null; url: string }
type DocText = { id: string; title: string; markdown: string; url: string }

/** A doc's AFFiNE link through AFFiNE's OIDC start (x49): a person signed in here lands on the doc, never its sign-in. */
export function viaSignIn(url: string): string {
  try {
    const u = new URL(url)
    return `${u.origin}/oidc/docs/start?path=${encodeURIComponent(u.pathname)}${dateLocale() === 'en-GB' ? '&lang=en' : ''}`
  } catch {
    return url
  }
}
type Template = { id: string; title: string; group: string; about: string; source: string; sections: string[] }
type TemplateFull = Template & { markdown: string }

/** Inline **bold** only. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return <>{parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i} className="font-semibold">{p.slice(2, -2)}</b> : p))}</>
}
/** A template's markdown as the page will read: headings, lists, checkboxes, quotes, paragraphs. */
function MdPreview({ markdown }: { markdown: string }) {
  const out: ReactNode[] = []
  let list: { ordered: boolean; items: ReactNode[] } | null = null
  const flush = () => {
    if (!list) return
    out.push(list.ordered
      ? <ol key={out.length} className="m-0 grid list-decimal gap-1 pl-5">{list.items}</ol>
      : <ul key={out.length} className="m-0 grid list-none gap-1 p-0">{list.items}</ul>)
    list = null
  }
  for (const raw of markdown.split('\n')) {
    const line = raw.trimEnd()
    const li = /^(\s*)(-|\d+\.)\s+(\[( |x)\]\s+)?(.*)$/.exec(line)
    if (li) {
      const ordered = li[2] !== '-'
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] } }
      const box = li[3] ? <input type="checkbox" disabled checked={li[4] === 'x'} className="mr-2 align-middle" aria-hidden="true" /> : null
      list.items.push(<li key={list.items.length} className={ordered ? '' : box ? '' : 'relative pl-4 before:absolute before:left-0 before:content-["•"]'}>{box}<Inline text={li[5]!} /></li>)
      continue
    }
    flush()
    if (!line.trim()) continue
    const h = /^(#{1,4})\s+(.*)$/.exec(line)
    if (h) out.push(<h3 key={out.length} className={`m-0 mt-3 font-sans font-semibold ${h[1]!.length === 1 ? 'text-lg' : h[1]!.length === 2 ? 'text-base' : 'text-sm'}`}><Inline text={h[2]!} /></h3>)
    else if (line.startsWith('> ')) out.push(<p key={out.length} className="m-0 border-l-2 border-border pl-3 text-xs text-muted-foreground"><Inline text={line.slice(2)} /></p>)
    else out.push(<p key={out.length} className="m-0"><Inline text={line} /></p>)
  }
  flush()
  return <div className="grid gap-1.5 text-sm leading-relaxed">{out}</div>
}
type Token = { id: string; name: string; created_by: string; created_at: string; expires_at: string | null; revoked_at: string | null }
type Load<T> = { kind: 'loading' } | Result<T>

const when = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(dateLocale(), { dateStyle: 'short', timeStyle: 'short' })
}

function Band({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section data-band="" className="grid gap-3 border-t border-border py-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-sans text-base font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Problem({ message, retry, kit }: { message: string; retry: () => void; kit: DocsKit }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <span className="text-crit">{message}</span>
      <kit.Button variant="outline" size="sm" onClick={retry}>{t('retry')}</kit.Button>
    </div>
  )
}

export default function DocsPage({ kit, open, onOpen, hostName = 'Agency OS' }: { kit: DocsKit; open?: string | null; onOpen?: (path: string | null) => void; hostName?: string }) {
  const { call, Button, Input, Skeleton, StatusBadge, Empty, EmptyHeader, EmptyTitle, EmptyDescription } = kit
  const [localOpen, setLocalOpen] = useState<string | null>(() => new URLSearchParams(window.location.search).get('open'))
  useEffect(() => {
    const read = () => setLocalOpen(new URLSearchParams(window.location.search).get('open'))
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])
  const requested = open === undefined ? localOpen : open
  // ?doc=<id>: one doc on the page, with its text (the reader); none: the list.
  const [docId, setDocId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('doc'))
  useEffect(() => {
    const read = () => setDocId(new URLSearchParams(window.location.search).get('doc'))
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])
  const read = (id: string | null) => {
    const url = new URL(window.location.href)
    url.searchParams.delete('open')
    if (id) url.searchParams.set('doc', id)
    else url.searchParams.delete('doc')
    window.history.pushState(window.history.state, '', url)
    setDocId(id)
    setListOpen(false)
    if (onOpen) onOpen(null)
    else setLocalOpen(null)
  }
  const [listOpen, setListOpen] = useState(false)
  useEffect(() => setListOpen(false), [requested])
  const show = (path: string | null) => {
    setListOpen(path === null)
    if (path !== null && docId) {
      const url = new URL(window.location.href)
      url.searchParams.delete('doc')
      window.history.replaceState(window.history.state, '', url)
      setDocId(null)
    }
    // The fallback list is an in-page view; opening it does not rewrite the document's address.
    if (path === null) return
    if (onOpen) { onOpen(path); return }
    const url = new URL(window.location.href)
    if (path) url.searchParams.set('open', path)
    else url.searchParams.delete('open')
    window.history.pushState(window.history.state, '', url)
    setLocalOpen(path)
  }
  const [status, setStatus] = useState<Load<Status>>({ kind: 'loading' })
  const toolNavSlot = useToolNavSlot(status.kind === 'loading' || status.kind === 'ok')
  const [docs, setDocs] = useState<Load<{ docs: Doc[] }>>({ kind: 'loading' })
  const [stale, setStale] = useState<Doc[] | null>(null)
  const [tokens, setTokens] = useState<Load<{ tokens: Token[] }>>({ kind: 'loading' })
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ tone: 'ok' | 'crit'; text: string } | null>(null)
  const [agentName, setAgentName] = useState('')
  const [minted, setMinted] = useState<{ name: string; token: string; mcpUrl: string } | null>(null)
  const [tpls, setTpls] = useState<Load<{ templates: Template[] }>>({ kind: 'loading' })
  const [pick, setPick] = useState<string | null>(() => new URLSearchParams(window.location.search).get('mau'))
  const [preview, setPreview] = useState<Load<TemplateFull> | null>(null)
  const [tplTitle, setTplTitle] = useState('')
  const [doc, setDoc] = useState<Load<DocText> | null>(null)

  const loadStatus = useCallback(async () => {
    setStatus({ kind: 'loading' })
    setStatus(await call<Status>('/api/b/docs/status'))
  }, [call])
  const loadDocs = useCallback(async () => {
    setDocs({ kind: 'loading' })
    const r = await call<{ docs: Doc[] }>('/api/b/docs/docs?limit=20')
    if (r.kind === 'ok') setStale(r.data.docs)
    setDocs(r)
  }, [call])
  const loadTokens = useCallback(async () => {
    setTokens({ kind: 'loading' })
    setTokens(await call<{ tokens: Token[] }>('/api/b/docs/agent-tokens'))
  }, [call])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])
  const loadTemplates = useCallback(async () => {
    setTpls({ kind: 'loading' })
    setTpls(await call<{ templates: Template[] }>('/api/b/docs/templates'))
  }, [call])
  useEffect(() => { void loadTemplates() }, [loadTemplates])
  // The picked template's preview (?mau=<id> keeps it in the link).
  useEffect(() => {
    const url = new URL(window.location.href)
    if (pick) url.searchParams.set('mau', pick)
    else url.searchParams.delete('mau')
    window.history.replaceState(window.history.state, '', url)
    if (!pick) { setPreview(null); return }
    let live = true
    setPreview({ kind: 'loading' })
    void call<TemplateFull>(`/api/b/docs/templates/${encodeURIComponent(pick)}`).then((r) => {
      if (!live) return
      setPreview(r)
      if (r.kind === 'ok') {
        setTplTitle(r.data.title)
        // The preview sits below every card: bring it into view (on a phone it is a screen or more down).
        requestAnimationFrame(() => document.querySelector('[data-template-preview]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
      }
    })
    return () => { live = false }
  }, [pick, call])
  // The reader: the doc's own text, read through the block (works wherever the host does, AFFiNE's origin or not).
  const loadDoc = useCallback(async (id: string) => {
    setDoc({ kind: 'loading' })
    setDoc(await call<DocText>(`/api/b/docs/docs/${encodeURIComponent(id)}`))
  }, [call])
  useEffect(() => {
    if (docId && /^[A-Za-z0-9_-]{1,64}$/.test(docId)) void loadDoc(docId)
    else setDoc(null)
  }, [docId, loadDoc])
  const st = status.kind === 'ok' ? status.data : null
  const ready = !!st && st.configured && st.affine && st.bridge && !!st.workspace
  useEffect(() => {
    if (ready) void loadDocs()
  }, [ready, loadDocs])
  // Unconfigured, the token routes do not exist (404): do not ask.
  useEffect(() => {
    if (st?.canManage && st.configured) void loadTokens()
  }, [st?.canManage, st?.configured, loadTokens])

  const create = async () => {
    setBusy('create')
    setNote(null)
    const r = await call<{ id: string; url: string }>('/api/b/docs/docs', { method: 'POST', body: JSON.stringify({ title: title.trim(), markdown: '' }) })
    setBusy(null)
    if (r.kind === 'ok') {
      setTitle('')
      setNote({ tone: 'ok', text: t('created') })
      void loadDocs()
    } else setNote({ tone: 'crit', text: r.message })
  }
  const createFromTemplate = async () => {
    if (!pick) return
    setBusy('template')
    setNote(null)
    const r = await call<{ id: string; url: string }>('/api/b/docs/docs', { method: 'POST', body: JSON.stringify({ template: pick, title: tplTitle.trim() }) })
    setBusy(null)
    if (r.kind === 'ok') {
      setNote({ tone: 'ok', text: t('createdFromTemplate', { title: tplTitle.trim() }) })
      setPick(null)
      void loadDocs()
    } else setNote({ tone: 'crit', text: r.message })
  }
  const seed = async () => {
    setBusy('seed')
    const r = await call<{ created: string[] }>('/api/b/docs/seed', { method: 'POST', body: '{}' })
    setBusy(null)
    if (r.kind === 'ok') void loadDocs()
    else setNote({ tone: 'crit', text: r.message })
  }
  const mint = async () => {
    setBusy('mint')
    setMinted(null)
    const r = await call<{ token: string; mcpUrl: string }>('/api/b/docs/agent-tokens', { method: 'POST', body: JSON.stringify({ name: agentName.trim(), days: 90 }) })
    setBusy(null)
    if (r.kind === 'ok') {
      setMinted({ name: agentName.trim(), token: r.data.token, mcpUrl: r.data.mcpUrl })
      setAgentName('')
      void loadTokens()
    } else setNote({ tone: 'crit', text: r.message })
  }
  const revoke = async (id: string) => {
    setBusy(`revoke:${id}`)
    const r = await call(`/api/b/docs/agent-tokens/${encodeURIComponent(id)}`, { method: 'DELETE' })
    setBusy(null)
    if (r.kind === 'ok') void loadTokens()
    else setNote({ tone: 'crit', text: r.message })
  }

  const badge = (): { tone: Tone; text: string } => {
    if (status.kind === 'loading') return { tone: 'quiet', text: t('checking') }
    if (status.kind !== 'ok') return { tone: 'crit', text: t('cannotConnect') }
    if (!st!.configured) return { tone: 'warn', text: t('notSetUp') }
    if (!st!.affine || !st!.bridge) return { tone: 'crit', text: t('affineDown') }
    if (!st!.workspace) return { tone: 'warn', text: t('starting') }
    return { tone: 'ok', text: st!.version ? t('runningVersion', { version: st!.version }) : t('running') }
  }
  const b = badge()
  const list = docs.kind === 'ok' ? docs.data.docs : stale
  // The editor only when asked for (?open=<path>, or the host's open); the first view is the list.
  const path = requested ? safeWorkspacePath(requested, st?.workspace?.id) : null
  const editorUrl = path && ready && st?.workspace ? viaSignIn(new URL(path, st.workspace.url).href) : null
  const docTitle = list?.find((d) => { try { return new URL(d.url).pathname === path } catch { return false } })?.title || t('docs')
  const navRow = 'flex min-h-11 w-full min-w-0 items-center rounded-md px-2 text-left text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium'
  const docPathOf = (url: string) => { try { return safeWorkspacePath(new URL(url).pathname, st?.workspace?.id) } catch { return null } }
  const docPath = (doc: Doc) => docPathOf(doc.url)

  return (
    <>
    {toolNavSlot && createPortal(<nav aria-label={t('docs')} data-docs-nav-list="" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-2 py-3">
      <button type="button" className={navRow} title={t('allDocs')} disabled={!ready} aria-current={path === `/workspace/${st?.workspace?.id}/all` ? 'page' : undefined} onClick={() => show(`/workspace/${st!.workspace!.id}/all`)}><span className="min-w-0 truncate">{t('allDocs')}</span></button>
      {!ready ? <p className="px-2 text-xs text-muted-foreground">{status.kind === 'loading' ? t('checking') : t('listWhenRunning')}</p>
        : docs.kind === 'loading' ? <p role="status" className="px-2 text-xs text-muted-foreground">{t('loadingDocs')}</p>
        : docs.kind !== 'ok' ? <p role="alert" className="px-2 text-xs text-crit">{t('docsFailed')}</p>
        : !docs.data.docs.length ? <p className="px-2 text-xs text-muted-foreground">{t('noPagesYet')}</p> : null}
      {list?.map((doc) => { const next = docPath(doc); return <button key={doc.id} type="button" className={navRow} title={doc.title || t('untitled')} disabled={!next} aria-current={next && path === next ? 'page' : undefined} onClick={() => { if (next) show(next) }}><span className="min-w-0 truncate">{doc.title || t('untitled')}</span></button> })}
    </nav>, toolNavSlot)}
    {path && !listOpen ? editorUrl ? <ToolFrame key={editorUrl} url={editorUrl} title={docTitle} Skeleton={Skeleton}
      before={<Button variant="ghost" size="sm" className="max-md:h-11" onClick={() => show(null)}>{t('list')}</Button>} /> : (
      <div className="grid gap-3 px-4 py-4">
        <Button variant="ghost" size="sm" className="max-md:h-11" onClick={() => show(null)}>{t('list')}</Button>
        {status.kind === 'loading' ? <Skeleton className="h-[calc(100dvh-10rem)] w-full" /> :
          status.kind !== 'ok' ? <Problem kit={kit} message={status.message} retry={() => void loadStatus()} /> :
          <Problem kit={kit} message={t('affineNoAnswer')} retry={() => void loadStatus()} />}
      </div>
    ) : docId && !listOpen ? (
      <div className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 md:px-8 md:py-8" data-docs-reader="">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" className="max-md:h-11" onClick={() => read(null)}>{t('list')}</Button>
          {doc?.kind === 'ok' && ready && docPathOf(doc.data.url) ? (
            <Button variant="outline" size="sm" className="max-md:h-11" onClick={() => show(docPathOf(doc.data.url))}>{t('editInAffine')}</Button>
          ) : null}
        </div>
        {!doc || doc.kind === 'loading' ? (
          <div className="grid gap-3" aria-busy="true"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /></div>
        ) : doc.kind !== 'ok' ? (
          <Problem kit={kit} message={`${t('docFailed')} ${doc.message}`} retry={() => void loadDoc(docId)} />
        ) : (
          <article className="grid gap-4" aria-label={doc.data.title || t('untitled')}>
            <h1 className="m-0 font-sans text-2xl font-semibold tracking-tight">{doc.data.title || t('untitled')}</h1>
            {doc.data.markdown.trim() ? <MdPreview markdown={doc.data.markdown} /> : <p className="m-0 text-sm text-muted-foreground">{t('emptyDoc')}</p>}
          </article>
        )}
      </div>
    ) : null}
    <div hidden={(!!path || !!docId) && !listOpen}>
    <div className="mx-auto grid w-full max-w-4xl gap-0 px-4 py-8 md:px-8" data-docs-list="">
      {requested !== null && !path ? <p role="alert" className="m-0 pb-4 text-sm text-crit">{t('badPath')}</p> : null}
      <header data-band="" className="grid gap-3 pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 font-serif text-3xl font-medium tracking-tight">{t('docs')}</h1>
          <StatusBadge tone={b.tone}>{b.text}</StatusBadge>
        </div>
        <p className="m-0 max-w-2xl text-sm text-muted-foreground">
          {t('about', { workspace: st?.workspace?.name ?? hostName, host: hostName })}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {ready && st?.openUrl ? (
            <Button size="lg" onClick={() => show(`/workspace/${st.workspace!.id}/all`)}>{t('openDocs')}</Button>
          ) : (
            <Button size="lg" disabled title={t('affineNotReady')}>{t('openDocs')}</Button>
          )}
          {st?.member?.last_sign_in_at ? <span className="text-xs text-muted-foreground">{t('lastIn', { when: when(st.member.last_sign_in_at) })}</span> : null}
        </div>
        {status.kind !== 'ok' && status.kind !== 'loading' ? <Problem kit={kit} message={status.message} retry={() => void loadStatus()} /> : null}
        {st && !st.configured ? (
          <p className="m-0 text-sm text-warn">{t('notConfigured')}</p>
        ) : null}
        {st && st.configured && (!st.affine || !st.bridge) ? (
          <Problem kit={kit} message={t('affineNoAnswer')} retry={() => void loadStatus()} />
        ) : null}
      </header>

      {note ? <p role="status" className={note.tone === 'ok' ? 'm-0 pb-4 text-sm text-ok' : 'm-0 pb-4 text-sm text-crit'}>{note.text}</p> : null}

      <Band title={t('recent')} aside={ready ? <Button variant="ghost" size="sm" className="max-md:h-11" onClick={() => void loadDocs()}>{t('refresh')}</Button> : null}>
        {!ready ? (
          <p className="m-0 text-sm text-muted-foreground">{t('listWhenRunning')}</p>
        ) : docs.kind === 'loading' && !stale ? (
          <div className="grid gap-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
        ) : list && list.length ? (
          <>
            {docs.kind !== 'ok' && docs.kind !== 'loading' ? (
              <Problem kit={kit} message={t('maybeStale', { message: docs.message })} retry={() => void loadDocs()} />
            ) : null}
            <ul className="m-0 grid list-none divide-y divide-border p-0">
              {list.map((d) => (
                <li key={d.id}>
                  <button type="button" title={t('readDoc', { title: d.title || t('untitled') })} onClick={() => read(d.id)} className="flex min-h-11 w-full items-center justify-between gap-4 py-2 text-left text-sm text-foreground hover:text-action-ink focus-visible:outline-2 focus-visible:outline-ring">
                    <span className="min-w-0 truncate font-medium">{d.title || t('untitled')}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{when(d.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : docs.kind === 'ok' ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t('noPagesTitle')}</EmptyTitle>
              <EmptyDescription>
                {(st?.canSeed ?? st?.canManage) ? t('seedAbout') : t('firstPageAbout')}
              </EmptyDescription>
            </EmptyHeader>
            {(st?.canSeed ?? st?.canManage) ? <Button variant="outline" disabled={busy === 'seed'} onClick={() => void seed()}>{busy === 'seed' ? t('creating') : t('seed')}</Button> : null}
          </Empty>
        ) : docs.kind !== 'loading' ? (
          <Problem kit={kit} message={docs.message} retry={() => void loadDocs()} />
        ) : null}
      </Band>

      <Band title={t('templates')}>
        {tpls.kind === 'loading' ? (
          <div className="grid gap-2 sm:grid-cols-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : tpls.kind !== 'ok' ? (
          <Problem kit={kit} message={tpls.message} retry={() => void loadTemplates()} />
        ) : !tpls.data.templates.length ? (
          <p className="m-0 text-sm text-muted-foreground">{t('noTemplates')}</p>
        ) : (
          <div className="grid gap-4">
            {[...new Set(tpls.data.templates.map((tp) => tp.group))].map((g) => (
              <div key={g} className="grid gap-2" role="group" aria-label={t('templateGroup', { group: g })}>
                <h3 className="m-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</h3>
                <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
                  {tpls.data.templates.filter((tp) => tp.group === g).map((tp) => (
                    <li key={tp.id}>
                      <button type="button" onClick={() => setPick(pick === tp.id ? null : tp.id)} aria-pressed={pick === tp.id} data-template={tp.id}
                        className="grid w-full gap-0.5 rounded-md border border-border p-3 text-left transition-colors hover:bg-muted aria-pressed:border-action-ink aria-pressed:bg-action-tint">
                        <span className="text-sm font-medium">{tp.title}</span>
                        <span className="text-xs text-muted-foreground">{tp.about}</span>
                        <span className="text-xs text-muted-foreground">{t('sections', { count: tp.sections.length, list: `${tp.sections.slice(0, 3).join(' · ')}${tp.sections.length > 3 ? ' …' : ''}` })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {preview ? (
              <div className="grid gap-3 rounded-md border border-border p-4" aria-label={t('preview')} data-template-preview="">
                {preview.kind === 'loading' ? <Skeleton className="h-40 w-full" /> : preview.kind !== 'ok' ? (
                  <Problem kit={kit} message={preview.message} retry={() => setPick(pick)} />
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="m-0 font-serif text-xl font-medium">{preview.data.title}</h3>
                      <span className="text-xs text-muted-foreground" title={preview.data.source}>{t('source', { source: preview.data.source.split(' (')[0]! })}</span>
                    </div>
                    <div className="max-h-96 overflow-y-auto pr-2"><MdPreview markdown={preview.data.markdown} /></div>
                    <form className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void createFromTemplate() }}>
                      <label className="sr-only" htmlFor="docs-tpl-title">{t('newPageTitle')}</label>
                      <Input id="docs-tpl-title" className="max-md:h-11" value={tplTitle} maxLength={300} onChange={(e: { target: { value: string } }) => setTplTitle(e.target.value)} />
                      <Button type="submit" disabled={!ready || st?.canWrite === false || !tplTitle.trim() || busy === 'template'}
                        title={!ready ? t('affineNotReady') : undefined}>{busy === 'template' ? t('creating') : t('fromTemplate')}</Button>
                    </form>
                    {!ready ? <p className="m-0 text-xs text-muted-foreground">{t('previewNow')}</p> : null}
                  </>
                )}
              </div>
            ) : null}
          </div>
        )}
      </Band>

      {ready && st?.canWrite !== false ? (
        <Band title={t('newPage')}>
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void create() }}>
            <label className="sr-only" htmlFor="docs-title">{t('pageTitle')}</label>
            <Input id="docs-title" className="max-md:h-11" value={title} maxLength={300} placeholder={t('pageTitleExample')} onChange={(e: { target: { value: string } }) => setTitle(e.target.value)} />
            <Button type="submit" variant="outline" disabled={!title.trim() || busy === 'create'}>{busy === 'create' ? t('creating') : t('newPage')}</Button>
          </form>
        </Band>
      ) : null}

      {st?.canManage ? (
        <Band title={t('agentTokens')}>
          <p className="m-0 text-sm text-muted-foreground">
            {t('agentAbout')}
          </p>
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void mint() }}>
            <label className="sr-only" htmlFor="docs-agent">{t('agentName')}</label>
            <Input id="docs-agent" className="max-md:h-11" value={agentName} maxLength={80} placeholder={t('agentNameExample')} onChange={(e: { target: { value: string } }) => setAgentName(e.target.value)} />
            <Button type="submit" variant="outline" disabled={!agentName.trim() || busy === 'mint' || !ready}>{busy === 'mint' ? t('creating') : t('mint')}</Button>
          </form>
          {minted ? (
            <div className="grid gap-1 border-l-2 border-action-ink pl-3 text-sm" role="status">
              <span>{t('tokenFor', { name: minted.name })}</span>
              <code className="break-all text-xs">{minted.token}</code>
              <span className="text-xs text-muted-foreground">MCP: {minted.mcpUrl}</span>
            </div>
          ) : null}
          {!st.configured ? (
            <p className="m-0 text-sm text-muted-foreground">{t('tokensWhenOn')}</p>
          ) : tokens.kind === 'loading' ? (
            <Skeleton className="h-9 w-full" />
          ) : tokens.kind === 'ok' ? (
            tokens.data.tokens.length ? (
              <ul className="m-0 grid list-none divide-y divide-border p-0">
                {tokens.data.tokens.map((tk) => (
                  <li key={tk.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-medium">{tk.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {tk.revoked_at ? t('revokedAt', { when: when(tk.revoked_at) }) : t('expires', { when: when(tk.expires_at), by: tk.created_by })}
                    </span>
                    {!tk.revoked_at ? (
                      <Button variant="ghost" size="sm" disabled={busy === `revoke:${tk.id}`} onClick={() => void revoke(tk.id)}>{t('revoke')}</Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-sm text-muted-foreground">{t('noTokens')}</p>
            )
          ) : (
            <Problem kit={kit} message={tokens.message} retry={() => void loadTokens()} />
          )}
        </Band>
      ) : null}
    </div>
    </div>
    </>
  )
}
