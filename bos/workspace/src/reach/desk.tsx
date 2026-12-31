// origin: siso build. Outreach desk: answers waiting (or all-done scene), one filled button, hairline rows with local clocks, ? shortcut popover.
import { ListEnd } from '../base/work-ends.tsx'
import { useMemo, useState } from 'react'
import { CircleHelp, Clock, CornerUpLeft, Moon, Phone, Plus } from 'lucide-react'
import { Input, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { PageTabs, Top, type Part } from '../base/list.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { fold, go, to } from '../base/words.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { formatClock, formatWhen } from './clock.ts'
import { ImportDrawer } from './import.tsx'
import { OneLead } from './one.tsx'
import { useStand, Who, Word } from './parts.tsx'
import { buildDesk, isClosedBucket, nextUpOf, type DeskItem } from './queue.ts'
import { StatsTab } from './stats.tsx'
import { StepsTab } from './steps.tsx'
import { useReachKeys } from './use-reach-keys.ts'
import { useReachT } from './words.ts'
import './reach.css'

type Filter = 'open' | 'replied' | 'due' | 'quiet' | 'booked' | 'closed'

export default function Reach({ path: [first, second] }: { path: string[] }) {
  const box = useBox(), house = useHouse(), t = useReachT(), { toast } = useToast(), now = useNow(60_000)
  useAll('row'); useAll('reach'); useAll('chase'); useAll('optout'); useAll('thread'); useAll('turn')

  const tab = first === 'steps' || first === 'stats' ? first : 'queue'
  const items = useMemo(() => buildDesk(box, now), [box, now])
  const selectedId = first && !['steps', 'stats', 'import'].includes(first) ? first : undefined
  const selected = selectedId ? items.find((i) => i.id === selectedId) : undefined
  const importOpen = first === 'import'

  const [filter, setFilter] = useState<Filter>('open')
  const [query, setQuery] = useState(''), stand = useStand()
  const [activeIdx, setActiveIdx] = useState(0)
  const [quickAction, setQuickAction] = useState<'reply' | 'call' | undefined>()
  const [prefillText, setPrefillText] = useState<string | undefined>()
  const [helpOpen, setHelpOpen] = useState(false)

  const counts = useMemo(() => ({
    replied: items.filter((i) => i.bucket === 'replied').length,
    due: items.filter((i) => i.bucket === 'due' || i.bucket === 'outcome').length,
    quiet3: items.filter((i) => i.bucket === 'quiet_3').length,
    quiet7: items.filter((i) => i.bucket === 'quiet_7').length,
    booked: items.filter((i) => i.bucket === 'booked' || i.bucket === 'outcome').length,
    won: items.filter((i) => i.bucket === 'won').length,
    closed: items.filter((i) => isClosedBucket(i.bucket)).length,
  }), [items])

  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    return items.filter((item) => {
      if (filter === 'open' && isClosedBucket(item.bucket)) return false
      if (filter === 'replied' && item.bucket !== 'replied') return false
      if (filter === 'due' && item.bucket !== 'due' && item.bucket !== 'outcome') return false
      if (filter === 'quiet' && item.bucket !== 'quiet_3' && item.bucket !== 'quiet_7') return false
      if (filter === 'booked' && item.bucket !== 'booked' && item.bucket !== 'outcome') return false
      if (filter === 'closed' && !isClosedBucket(item.bucket)) return false
      if (words.length) {
        const hay = fold(`${item.name} ${item.source} ${item.lastWords} ${item.email ?? ''}`)
        if (!words.every((w) => hay.includes(w))) return false
      }
      return true
    })
  }, [items, filter, query])

  const active = shown[Math.min(activeIdx, Math.max(0, shown.length - 1))]
  const nextUp = useMemo(() => nextUpOf(items), [items])

  const snoozeOne = (item: DeskItem) => {
    const until = Date.now() + 3 * 86_400_000
    box.patch('reach', item.id, { snooze: until, ver: (item.reach.ver ?? 0) + 1, at: Date.now() })
    toast({ type: 'success', title: `${item.name}: ${t.snoozeToast.replace('{d}', dayWords(dayKey(until)))}` })
  }

  const useOpener = (sentence: string) => {
    const target = items.find((i) => i.bucket === 'due') ?? items.find((i) => !isClosedBucket(i.bucket))
    if (target) {
      setPrefillText(sentence)
      setQuickAction(undefined)
      go('reach', target.id)
      toast({ type: 'success', title: t.statsUseToast })
    }
  }

  useReachKeys(tab === 'queue' && !selected && !importOpen && shown.length > 0, {
    onNext: () => setActiveIdx((i) => Math.min(shown.length - 1, i + 1)),
    onPrev: () => setActiveIdx((i) => Math.max(0, i - 1)),
    onReply: () => { if (active) { setQuickAction('reply'); go('reach', active.id) } },
    onSnooze: () => { if (active) snoozeOne(active) },
    onCall: () => { if (active) { setQuickAction('call'); go('reach', active.id) } },
    onOpen: () => { if (active) { setQuickAction(undefined); go('reach', active.id) } },
    onHelp: () => setHelpOpen((o) => !o),
  })

  const parts: Part[] = [
    { id: 'due', sum: counts.due, shown: String(counts.due), says: t.turnDue, tone: 'info', go: () => setFilter('due') },
    { id: 'quiet3', sum: counts.quiet3, shown: String(counts.quiet3), says: t.turnQuiet3, tone: 'neutral', go: () => setFilter('quiet') },
    { id: 'quiet7', sum: counts.quiet7, shown: String(counts.quiet7), says: t.turnQuiet7, tone: 'warn', go: () => setFilter('quiet') },
    { id: 'won', sum: counts.won, shown: String(counts.won), says: t.turnWon, tone: 'ok', go: () => setFilter('closed') },
  ]

  const answersLabel = counts.replied === 1 ? t.answersWaiting.split('|')[0]! : t.answersWaiting.split('|')[1]!
  if (selectedId && !selected) return <NotHere title={t.gone} back={['reach']} backLabel={t.back} />

  return (
    <div className="ws-sheet rc-page">
      <Head title={t.title}>
        {tab === 'queue' && items.length ? <Do icon={<Plus aria-hidden="true" />} label={t.addImport} onClick={() => go('reach', 'import')} /> : null}
      </Head>

      <PageTabs
        label={t.title}
        at={tab}
        all={[
          { id: 'queue', label: t.tabQueue, href: to('reach') },
          { id: 'steps', label: t.tabSteps, href: to('reach', 'steps') },
          { id: 'stats', label: t.tabStats, href: to('reach', 'stats') },
        ]}
      />

      {tab === 'steps' ? (
        <StepsTab items={items} />
      ) : tab === 'stats' ? (
        <StatsTab items={items} onUseOpener={useOpener} />
      ) : (
        <>
          {counts.replied === 0 && items.length > 0 ? (
            <ListEnd small place="replies" state={items.some(item => item.thread || item.chase || isClosedBucket(item.bucket)) ? 'done' : 'new'} line={t.allDoneTitle}
              action={nextUp ? <button type="button" onClick={() => go('reach', nextUp.item.id)}>{t.nextUp
                .replace('{name}', nextUp.item.name)
                .replace('{when}', nextUp.at ? formatWhen(nextUp.at, house.zone, house.lang) : stand(nextUp.item.bucket).says)}</button>
                : <button type="button" onClick={() => go('reach', 'import')}>{t.addImport}</button>} />
          ) : (
            <Top
              figure={String(counts.replied)}
              says={answersLabel}
              parts={parts}
              apart
            />
          )}

          <div className="rc-toolbar">
            <div className="rc-search">
              <Input
                value={query}
                placeholder={t.searchHint}
                aria-label={t.searchHint}
                onChange={(e) => { setQuery(e.target.value); setActiveIdx(0) }}
              />
            </div>
            <div className="rc-slide">
              <SegmentedControl label={t.tabQueue} value={filter} onValueChange={(next) => { setFilter(next as Filter); setActiveIdx(0) }} options={([
                ['open', t.filterAll, items.length - counts.closed],
                ['replied', t.filterReplied, counts.replied],
                ['due', t.filterDue, counts.due],
                ['quiet', t.filterQuiet, counts.quiet3 + counts.quiet7],
                ['booked', t.filterBooked, counts.booked],
                ['closed', t.filterClosed, counts.closed],
              ] as const).map(([value, label, n]) => ({ value, label: n ? `${label} ${n}` : label }))} />
            </div>
            <div className="rc-help-wrap">
              <button
                type="button"
                className="rc-icon-btn"
                aria-label={t.shortcuts}
                aria-expanded={helpOpen}
                title="?"
                onClick={() => setHelpOpen((o) => !o)}
              >
                <CircleHelp aria-hidden="true" />
              </button>
              {helpOpen ? (
                <div className="rc-help-pop" role="region" aria-label={t.shortcuts}>
                  <b>{t.shortcuts}</b>
                  <dl>
                    <div><dt><kbd>J</kbd> / <kbd>K</kbd></dt><dd>{t.keyMove}</dd></div>
                    <div><dt><kbd>R</kbd></dt><dd>{t.keyAnswer}</dd></div>
                    <div><dt><kbd>S</kbd></dt><dd>{t.keyLater}</dd></div>
                    <div><dt><kbd>C</kbd></dt><dd>{t.keyCall}</dd></div>
                    <div><dt><kbd>Enter</kbd></dt><dd>{t.keyOpen}</dd></div>
                    <div><dt><kbd>?</kbd></dt><dd>{t.keyHelp}</dd></div>
                  </dl>
                </div>
              ) : null}
            </div>
          </div>

          {!items.length ? (
            <Nothing under scene="sorting-letters" title={t.emptyQueue} line={t.emptyQueueLine}>
              <Do icon={<Plus aria-hidden="true" />} label={t.addImport} onClick={() => go('reach', 'import')} />
            </Nothing>
          ) : !shown.length ? (
            <Nothing under scene="sorting-letters" title={t.emptyFilter} />
          ) : (
            <ul className="rc-list">
              {shown.map((item, idx) => {
                const at = stand(item.bucket)
                const isActive = idx === activeIdx
                return (
                  <li key={item.id}>
                    <a
                      href={to('reach', item.id)}
                      className="rc-row"
                      data-active={isActive || undefined}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={(e) => { e.preventDefault(); setQuickAction(undefined); setPrefillText(undefined); go('reach', item.id) }}
                    >
                      <Who name={item.name} src={item.thread?.who.photo} size={40} />
                      <span className="rc-row-text"><b>{item.name}</b><small>{item.lastWords || item.nextStep?.step.label || item.email || item.phone || ''}</small></span>
                      <span className="rc-row-state"><Word tone={at.tone}>{at.says}</Word></span>
                      <span className="rc-row-src">{item.source}</span>
                      <span className="rc-row-clock">{item.asleep ? <Moon aria-label={t.asleep} /> : null}{item.zone ? formatClock(now, item.zone, house.lang) : '—'}</span>
                      <div className="rc-row-actions">
                        <button type="button" className="rc-icon-btn" aria-label={t.logReply} title="R" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setQuickAction('reply'); go('reach', item.id) }}>
                          <CornerUpLeft aria-hidden="true" />
                        </button>
                        <button type="button" className="rc-icon-btn" aria-label={t.snooze} title="S" onClick={(e) => { e.preventDefault(); e.stopPropagation(); snoozeOne(item) }}>
                          <Clock aria-hidden="true" />
                        </button>
                        <button type="button" className="rc-icon-btn" aria-label={t.call} title="C" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setQuickAction('call'); go('reach', item.id) }}>
                          <Phone aria-hidden="true" />
                        </button>
                      </div>
                    </a>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {selected ? (
        <OneLead
          key={`${selected.id}-${second ?? ''}-${quickAction ?? ''}-${prefillText ?? ''}`}
          item={selected}
          initialAction={quickAction}
          initialText={prefillText}
          onClose={() => { setQuickAction(undefined); setPrefillText(undefined); go('reach') }}
        />
      ) : null}

      <Drawer open={importOpen} onClose={() => go('reach')} title={t.importTitle} closeLabel={t.close}>
        {importOpen ? <ImportDrawer onDone={() => go('reach')} onClose={() => go('reach')} /> : null}
      </Drawer>
    </div>
  )
}
