// uihub: arc:skeleton (host-lent skeleton, one slim toolbar and the editor at the remaining viewport size)
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { docsT as t } from './words'

/** Shared by the Docs launcher and host tool pages; no host imports, cookies or tokens cross this boundary. */
export default function ToolFrame({ url, title, before, Skeleton }: {
  url: string
  title: string
  before?: ReactNode
  Skeleton: ComponentType<any>
}) {
  const area = useRef<HTMLElement>(null)
  const [height, setHeight] = useState('calc(100dvh - 6rem)')
  const [state, setState] = useState<'loading' | 'ready' | 'timeout'>('loading')

  useLayoutEffect(() => {
    const element = area.current
    if (!element) return
    // Hosts own their header and scroll container. Measure the available area rather than assuming header pixels.
    let parent = element.parentElement
    while (parent && !/auto|scroll/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement
    if (parent) parent.scrollTop = 0
    const measure = () => {
      const top = element.getBoundingClientRect().top
      const bottom = Math.min(window.innerHeight, parent?.getBoundingClientRect().bottom || window.innerHeight)
      setHeight(`${Math.max(0, bottom - top)}px`)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (element.parentElement) observer?.observe(element.parentElement)
    if (parent) observer?.observe(parent)
    window.addEventListener('resize', measure)
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure) }
  }, [])

  useEffect(() => {
    if (state !== 'loading') return
    const timer = window.setTimeout(() => setState('timeout'), 15_000)
    return () => window.clearTimeout(timer)
  }, [state])

  const tab = <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 shrink-0 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground max-md:min-h-11">{t('newTab')}</a>
  return (
    <section ref={area} style={{ height }} className="flex w-full min-w-0 flex-col" aria-label={title}>
      <div className="flex min-h-11 shrink-0 items-center gap-3 border-b border-border px-4 py-1">
        {before}
        <h1 className="m-0 min-w-0 flex-1 truncate font-sans text-sm font-medium" title={title}>{title}</h1>
        {tab}
      </div>
      {state === 'timeout' ? <p role="alert" className="m-0 shrink-0 px-4 py-3 text-sm text-muted-foreground">{t('notLoaded')} {tab}</p> : null}
      <div className="relative min-h-0 flex-1" aria-busy={state === 'loading'}>
        {state === 'loading' ? <div role="status" aria-label={t('loading')} className="absolute inset-0"><Skeleton className="h-full w-full rounded-none" /></div> : null}
        <iframe src={url} title={title} allow="clipboard-read; clipboard-write; fullscreen"
          className={`h-full w-full border-0 ${state === 'loading' ? 'opacity-0' : ''}`} onLoad={() => setState('ready')} />
      </div>
    </section>
  )
}
