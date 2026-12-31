// origin: siso build. A whole business on the kit: the frame, the first page, the work three ways, money, numbers, team, wins, a helper,
// an inbox and settings. `business` says what it is; the pages never name a trade. Copy the folder with bin/new-os.mjs.
import { Suspense, lazy, startTransition, useMemo, useState, type FormEvent } from 'react'
import { BarChart3, Bot, Home, Inbox as InboxIcon, Settings as Cog, SlidersHorizontal, Trophy, UserRound, Users, Wallet } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle, Field, Input, MoneyInput, NotificationBell, ToastProvider } from '@siso-blocks/ui'
import { Inbox, OsFrame, SignIn, Backdrop, useAfter, useFramePrefs, useListen, type Availability, type OsPlaceGroup } from '@siso-blocks/bos'
import { hoursAgo, type Business } from './business.ts'
import { DeskProvider, picture, useDesk } from './desk.tsx'
import { Today } from './pages/today.tsx'
import './starter.css'

// The first page comes with the frame; each other page is fetched once the first one stands, or when it is asked for.
const PAGES = { helper: () => import('./pages/helper.tsx'), money: () => import('./pages/money.tsx'), numbers: () => import('./pages/numbers.tsx'), record: () => import('./pages/record.tsx'),
  settings: () => import('./pages/settings.tsx'), team: () => import('./pages/team.tsx'), wins: () => import('./pages/wins.tsx'), work: () => import('./pages/work.tsx') }
const HelperPage = lazy(async () => ({ default: (await PAGES.helper()).HelperPage })), Money = lazy(async () => ({ default: (await PAGES.money()).Money })), Numbers = lazy(async () => ({ default: (await PAGES.numbers()).Numbers }))
const Record = lazy(async () => ({ default: (await PAGES.record()).Record })), Settings = lazy(async () => ({ default: (await PAGES.settings()).Settings })), Team = lazy(async () => ({ default: (await PAGES.team()).Team }))
const Wins = lazy(async () => ({ default: (await PAGES.wins()).Wins })), Work = lazy(async () => ({ default: (await PAGES.work()).Work }))
const fetchRest = () => { for (const page of Object.values(PAGES)) void page() }

/** The path after `base` in the address: "#/work/R-1042" is ['work', 'R-1042']. */
function usePath(base: string): string[] {
  const read = () => (location.hash.startsWith(base) ? location.hash.slice(base.length) : '').split('?')[0]!.split('/').filter(Boolean).map(decodeURIComponent)
  const [path, setPath] = useState(read)
  useListen('hashchange', () => startTransition(() => setPath(read())))
  return path
}
export function StarterApp({ business, base = '#/' }: { business: Business; base?: string }) {
  return <ToastProvider><DeskProvider key={business.id} business={business} base={base}><Shell base={base} /></DeskProvider></ToastProvider>
}

function Shell({ base }: { base: string }) {
  const desk = useDesk(), { b, t, me, recs, asks } = desk, [page = 'today', id] = usePath(base), [free, setFree] = useState<Availability>('free')
  const [adding, setAdding] = useState<string | null>(null), [prefs] = useFramePrefs(b.id)
  useAfter(true, 1200, fetchRest)
  useAfter(`${page} ${id}`, 0, () => { document.querySelector('.osf-page')?.scrollTo?.(0, 0); window.scrollTo(0, 0) })
  const inbox = useMemo(() => b.inbox.map((one, i) => ({ ...one, at: hoursAgo(1 + i * 3) })), [b])
  const late = recs.filter((one) => one.day < 0 && b.stages.find((s) => s.id === one.stage)?.kind !== 'done').length
  const groups: OsPlaceGroup[] = [
    { id: 'day', places: [{ id: 'today', label: t.today, href: desk.href('today'), icon: <Home /> }, { id: 'inbox', label: t.inbox, href: desk.href('inbox'), icon: <InboxIcon />, count: inbox.filter((one) => one.unread).length, tone: 'due' }, { id: 'helper', label: t.helper, href: desk.href('helper'), icon: <Bot /> }] },
    { id: 'work', label: t.work, places: [{ id: 'work', label: b.thing.many, href: desk.href('work'), icon: b.thing.icon, count: late || recs.length, tone: late ? 'due' : 'quiet' }, { id: 'money', label: t.money, href: desk.href('money'), icon: <Wallet /> }, { id: 'numbers', label: t.numbers, href: desk.href('numbers'), icon: <BarChart3 /> }] },
    { id: 'us', label: t.team2, places: [{ id: 'team', label: t.team, href: desk.href('team'), icon: <Users />, count: b.people.length }, { id: 'wins', label: t.wins, href: desk.href('wins'), icon: <Trophy /> }, { id: 'settings', label: t.settings, href: desk.href('settings'), icon: <Cog /> }] },
  ]
  const places = groups.flatMap((one) => one.places), here = places.find((one) => one.id === page), rec = page === 'work' && id ? recs.find((one) => one.id === id) : undefined, who = page === 'team' && id ? b.people.find((one) => one.id === id) : undefined
  if (page === 'sign-in') return <SignIn brand={{ name: b.name, mark: b.mark }} layout="split" behind={<Backdrop value={desk.ground} preview />} defaultEmail={`${me.id}@${b.id}.example`} onPasskey={async () => desk.go('today')} onSendCode={async () => desk.go('today')} onPassword={async () => desk.go('today')} />
  return (
    <>
      <OsFrame store={b.id} side={prefs.side ?? 'deep'} brand={{ name: b.name, line: b.line, href: desk.href('today'), mark: b.mark }} groups={groups} current={here?.id ?? 'today'} tabs={['today', 'work', 'inbox', 'helper']}
        crumbs={[{ label: here?.label ?? t.today, href: here?.href }, ...(rec ? [{ label: rec.title }] : who ? [{ label: who.name }] : [])]} person={{ name: me.name, role: me.role, photo: picture(me.photo) }}
        account={{ availability: free, onAvailability: setFree, groups: [[{ id: 'me', label: t.you, icon: <UserRound />, onPick: () => desk.go(`team/${me.id}`) }, { id: 'look', label: t.look, icon: <SlidersHorizontal />, onPick: () => desk.go('settings') }]], onSignOut: () => desk.go('sign-in') }}
        tools={<NotificationBell label={t.waits} emptyText={t.clear} count={asks.length} items={asks.map((ask) => ({ id: ask.id, title: ask.title, detail: ask.reason, actor: desk.person(ask.by).name, tone: 'warn' as const }))} onOpen={() => desk.go('today')} />}
        search={async (words) => [...places.map((one) => ({ id: one.href, label: one.label, icon: one.icon, group: t.business })), ...recs.map((one) => ({ id: desk.href(`work/${one.id}`), label: `${one.title} · ${one.who}`, hint: one.id, group: b.thing.many })), ...b.people.map((one) => ({ id: desk.href(`team/${one.id}`), label: one.name, hint: one.role, group: t.team }))].filter((one) => one.label.toLowerCase().includes(words.trim().toLowerCase())).slice(0, 24) as never}
        onFound={(item) => { location.hash = item.id.replace(/^#/, '') }}>
        <div className="st-page" key={`${page} ${id ?? ''}`} data-page={page}>
          <Suspense fallback={<div className="st-wait" aria-busy="true" />}>
          {page === 'work' ? (id ? <Record id={id} /> : <Work onNew={(stage) => setAdding(stage ?? b.stages[0]!.id)} />)
            : page === 'inbox' ? <Inbox title={t.inbox} items={inbox} people={b.people.map((one) => ({ id: one.id, name: one.name, avatar: desk.photo(one.id) }))} />
            : page === 'helper' ? <HelperPage /> : page === 'money' ? <Money /> : page === 'numbers' ? <Numbers /> : page === 'team' ? <Team id={id} /> : page === 'wins' ? <Wins /> : page === 'settings' ? <Settings />
            : <Today onNew={() => setAdding(b.stages[0]!.id)} />}
          </Suspense>
        </div>
      </OsFrame>
      <NewOne stage={adding} onClose={() => setAdding(null)} />
    </>
  )
}
function NewOne({ stage, onClose }: { stage: string | null; onClose: () => void }) {
  const desk = useDesk(), { b, t } = desk, [title, setTitle] = useState(''), [who, setWho] = useState(''), [value, setValue] = useState<number | null>(null)
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !who.trim()) return
    desk.add({ title: title.trim(), who: who.trim(), value: value ?? 0, stage: stage!, by: desk.me.id, day: 1 }); desk.say(t.added, title); setTitle(''); setWho(''); setValue(null); onClose()
  }
  return (
    <Dialog open={stage !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <DialogTitle>{b.thing.add}</DialogTitle>
        <form className="st-form" onSubmit={save}>
          <Field label={t.what} required>{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
          <Field label={b.buyer.one} required>{(p) => <Input {...p} value={who} onChange={(e) => setWho(e.target.value)} />}</Field>
          <MoneyInput label={t.value} value={value} onValueChange={setValue} />
          <footer><Button type="button" variant="ghost" onClick={onClose}>{t.cancel}</Button><Button type="submit" disabled={!title.trim() || !who.trim()}>{t.save}</Button></footer>
        </form>
      </DialogContent>
    </Dialog>
  )
}
