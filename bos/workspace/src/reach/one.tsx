// origin: siso build. Full-page view of one Outreach lead: one-row dual clocks, Inbox conversation bubbles, Scout inside the text box, Send as primary button, Won quiet with moment.
import { useMemo, useState } from 'react'
import { AlertTriangle, Briefcase, Check, Moon, Phone, Trophy, UserPlus } from 'lucide-react'
import { Button, Input, SearchSelect, SegmentedControl, Switch, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Drawer } from '@siso-blocks/bos/desk'
import { Crew, Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { newId, type ReachChannel, type ReachPitch, type ReachWonAs, type Turn } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { stopped as heldBack } from '../care/last.ts'
import { to } from '../base/words.ts'
import { Bubble } from '../inbox/turns.tsx'
import '../inbox/inbox.css'
import { dayKey, dayWords } from '../fields/values.ts'
import { CallPicker } from './call.tsx'
import { lintMessage } from './check.ts'
import { cityName, countdownWords, formatClock, formatWhen, nextAwakeAt } from './clock.ts'
import { ChannelMenu, useChannelWord, useStand, Who, Word } from './parts.tsx'
import { convertWon, handOver, stopOutreach, togglePitch, type DeskItem } from './queue.ts'
import { dailySentCount, draftForLead, firstSentence } from './steps.ts'
import { useReachT } from './words.ts'

export function OneLead({
  item,
  onClose,
  initialAction,
  initialText,
}: {
  item: DeskItem
  onClose: () => void
  initialAction?: 'reply' | 'call' | 'handover'
  initialText?: string
}) {
  const box = useBox(), house = useHouse(), me = useMe(), people = usePeople(), t = useReachT(), { toast } = useToast(), now = useNow(60_000)
  const chases = useAll('chase').filter((c) => !c.off)
  const staff = useAll('person').filter((p) => !p.left && !p.agent)

  const [channel, setChannel] = useState<ReachChannel>(item.chase?.channel ?? item.lastChannel)
  const [text, setText] = useState(initialText ?? '')
  const [draftedBy, setDraftedBy] = useState<string>()
  const [mode, setMode] = useState<'send' | 'reply'>(initialAction === 'reply' ? 'reply' : 'send')
  const [sentPlay, setSentPlay] = useState(0)
  const [wonPlay, setWonPlay] = useState(0)
  const [callOpen, setCallOpen] = useState(initialAction === 'call')
  const [handOpen, setHandOpen] = useState(initialAction === 'handover')
  const [wonOpen, setWonOpen] = useState(false)
  const [stopOpen, setStopOpen] = useState(false)
  const [handTo, setHandTo] = useState(staff.find((p) => p.id !== (item.reach.whose ?? me.id))?.id ?? me.id)
  const [handNote, setHandNote] = useState('')
  const [stopWhy, setStopWhy] = useState('')
  const [outcomeNote, setOutcomeNote] = useState('')

  const chLabel = useChannelWord(), stand = useStand()
  const stopped = !!item.optout || item.reach.state === 'stopped'
  const dailyMax = item.chase?.dailyCap ?? 30
  const sentToday = dailySentCount(box, me.id, now)
  const capHit = sentToday >= dailyMax
  const issues = useMemo(() => (mode === 'send' ? lintMessage(text) : []), [text, mode])
  const blocked = stopped || capHit || !text.trim() || (mode === 'send' && issues.length > 0)

  const nextAwake = item.asleep && item.zone ? formatWhen(nextAwakeAt(now, item.zone, item.reach.quietFrom, item.reach.quietUntil), item.zone, house.lang) : ''
  const owner = item.reach.whose ? people.get(item.reach.whose) : undefined
  const finder = item.reach.finder ? people.get(item.reach.finder) : undefined

  const draftWithScout = () => {
    const body = draftForLead({ name: item.name, source: item.source, note: item.note, step: item.nextStep?.step, senderName: me.name }, house.lang)
    setMode('send')
    setText(body)
    setDraftedBy('scout')
    toast({ type: 'success', title: t.draftToast })
  }

  const submit = () => {
    if (stopped) return
    const clean = text.trim()
    if (!clean) return
    if (mode === 'send' && issues.length > 0) return
    const at = Date.now()
    const entry: ReachPitch = {
      id: newId(),
      at,
      by: mode === 'reply' ? '' : me.id,
      channel,
      ...(item.nextStep?.step.id && mode === 'send' ? { step: item.nextStep.step.id } : {}),
      opener: mode === 'send' ? firstSentence(clean) : '',
      words: clean,
      ...(draftedBy && mode === 'send' ? { draft: draftedBy } : {}),
      status: mode === 'reply' ? 'reply' : 'sent',
    }
    const nextStepIdx = mode === 'send' && item.chase ? Math.min((item.reach.stepAt ?? 0) + 1, item.chase.steps.length) : item.reach.stepAt
    const log = [...item.reach.log, entry], back = heldBack(box, [{ of: 'reach', was: item.reach, now: { ...item.reach, log } }])
    if (back) { toast({ type: 'error', title: back }); return }
    box.patch('reach', item.id, {
      log,
      ...(mode === 'reply' ? { paused: 'replied' as const, snooze: undefined } : { stepAt: nextStepIdx, snooze: undefined, paused: item.reach.paused === 'replied' ? undefined : item.reach.paused }),
      ver: (item.reach.ver ?? 0) + 1,
      at,
    })
    setText('')
    setDraftedBy(undefined)
    if (mode === 'send') setSentPlay((n) => n + 1)
    toast({ type: 'success', title: mode === 'reply' ? t.replyToast : t.sentToast.replace('{name}', item.name) })
  }

  const snooze = (days: number) => {
    const until = Date.now() + days * 86_400_000
    box.patch('reach', item.id, { snooze: until, ver: (item.reach.ver ?? 0) + 1, at: Date.now() })
    toast({ type: 'success', title: t.snoozeToast.replace('{d}', dayWords(dayKey(until))) })
  }

  const saveOutcome = (outcome: 'good' | 'think' | 'no' | 'missed') => {
    const at = Date.now()
    box.patch('reach', item.id, {
      callDone: { at, by: me.id, outcome, note: outcomeNote.trim() },
      ...(outcome === 'no' ? {} : { state: 'open' as const }),
      ver: (item.reach.ver ?? 0) + 1,
      at,
    })
    if (outcome === 'no') stopOutreach(box, item.id, outcomeNote.trim() || 'Said no on call')
    setOutcomeNote('')
    toast({ type: 'success', title: t.outcomeSave })
  }

  const doWon = (as: ReachWonAs) => {
    const res = convertWon(box, item.id, as)
    if (!res) return
    setWonOpen(false)
    setWonPlay((n) => n + 1)
    toast({ type: 'success', title: t.wonDone.replace('{as}', as === 'customer' ? t.wonCustomer : as === 'talent' ? t.wonTalent : t.wonColleague) })
  }

  // Chronological order so the conversation reads top-down into the compose box like Inbox.
  const history = [...item.reach.log].sort((a, z) => a.at - z.at)
  const pausedLabel = item.reach.paused === 'replied' ? t.stepsPausedReplied
    : item.reach.paused === 'stopped' ? t.stepsPausedStopped
    : item.reach.paused === 'booked' ? t.stepsPausedBooked
    : item.reach.paused === 'won' ? t.stepsPausedWon
    : item.reach.paused === 'manual' ? t.stepsPausedManual
    : ''

  const night = !stopped && item.asleep ? t.quietBanner.replace('{from}', item.reach.quietFrom ?? '21:00').replace('{until}', item.reach.quietUntil ?? '09:00').replace('{next}', nextAwake) : ''
  const wonAs = item.reach.won ? t.wonDone.replace('{as}', item.reach.won.as === 'customer' ? t.wonCustomer : item.reach.won.as === 'talent' ? t.wonTalent : t.wonColleague) : ''
  const at = stopped ? { says: t.turnStopped, line: `${t.stoppedBanner.replace('{d}', item.optout ? dayWords(dayKey(item.optout.at)) : '')}${item.optout?.reason ? ` ${item.optout.reason}` : ''}` }
    : item.reach.won ? { says: t.turnWon, line: wonAs }
    : item.callState === 'needs_outcome' ? { says: t.callEnded, line: '' }
    : item.callState === 'now' ? { says: t.callNow, line: night }
    : item.callState === 'ahead' && item.reach.callAt ? { says: t.callAhead.replace('{when}', countdownWords(item.reach.callAt, now, house.lang)), line: formatWhen(item.reach.callAt, item.zone ?? house.zone, house.lang) }
    : { says: stand(item.bucket).says, line: night || pausedLabel }

  return (
    <Opened
      open
      onClose={onClose}
      title={item.name}
      description={[item.source, item.email, item.phone].filter(Boolean).join(' · ')}
      wide
      aside={
        !stopped && item.reach.state !== 'won' ? (
          <div className="rc-compose-tools">
            <Button variant="outline" onClick={() => setCallOpen(true)}><Phone aria-hidden="true" />{t.call}</Button>
            <Button variant="outline" onClick={() => setHandOpen(true)}>{t.handOver}</Button>
            <Button variant="outline" onClick={() => setWonOpen(true)}><Trophy aria-hidden="true" />{t.won}</Button>
          </div>
        ) : null
      }
    >
      <div className="rc-detail">
        <div className="rc-main-col">
          {/* Where it stands, in one sentence, with their clock beside it */}
          <div className="rc-lead">
            <Who name={item.name} src={item.thread?.who.photo} size={64} />
            <div className="rc-lead-says">
              <strong>{at.says}</strong>
              {at.line ? <p>{at.line}</p> : null}
              {item.reach.won ? <p><a href={item.reach.won.as === 'customer' ? to('customers', item.reach.won.refId) : to('people', item.reach.won.refId, 'start')}>{item.reach.won.as === 'customer' ? t.openRecord : t.openStart}</a></p> : null}
            </div>
            {wonPlay > 0 ? <Moment name="new-customer" size={48} playKey={wonPlay} /> : null}
            <dl className="rc-clocks">
              <div><dt>{t.theirTime}{item.zone ? ` · ${cityName(item.zone)}` : ''}</dt><dd>{item.zone ? formatClock(now, item.zone, house.lang) : '—'}{item.asleep ? <Moon aria-label={t.asleep} /> : null}</dd></div>
              <div><dt>{t.ourTime}</dt><dd>{formatClock(now, house.zone, house.lang)}</dd></div>
            </dl>
          </div>

          {item.callState === 'needs_outcome' ? (
            <div className="rc-compose">
              <Textarea rows={2} value={outcomeNote} aria-label={t.outcomeNote} placeholder={t.outcomeNote} onChange={(e) => setOutcomeNote(e.target.value)} />
              <div className="rc-compose-tools">
                {([['good', t.outcomeGood], ['think', t.outcomeThink], ['missed', t.outcomeMissed], ['no', t.outcomeNo]] as const).map(([id, says]) => <Button key={id} variant="outline" onClick={() => saveOutcome(id)}>{says}</Button>)}
              </div>
            </div>
          ) : null}

          {/* Conversation bubbles (reusing Inbox Bubble) above compose box */}
          <section className="rc-thread">
            <h3>{t.history}</h3>
            {history.length ? (
              <ol className="rc-feed">
                {history.map((entry, idx) => {
                  const prev = history[idx - 1]
                  const next = history[idx + 1]
                  const side = entry.status === 'reply' ? 'theirs' : entry.status === 'note' ? 'note' : 'mine'
                  const prevSide = prev ? (prev.status === 'reply' ? 'theirs' : prev.status === 'note' ? 'note' : 'mine') : undefined
                  const nextSide = next ? (next.status === 'reply' ? 'theirs' : next.status === 'note' ? 'note' : 'mine') : undefined
                  const first = side !== prevSide
                  const last = side !== nextSide
                  const who = entry.status === 'reply' ? item.name : entry.by ? (people.get(entry.by)?.name ?? t.you) : t.you
                  const turn: Turn = {
                    id: entry.id,
                    thread: item.id,
                    way: entry.status === 'reply' ? 'in' : entry.status === 'note' ? 'note' : 'out',
                    by: entry.by,
                    at: entry.at,
                    words: entry.words,
                  }
                  return (
                    <li key={entry.id} data-side={side}>
                      {first ? (
                        <small className="rc-bubble-by">{who} · {chLabel(entry.channel)}{entry.draft ? ` · ${t.scoutDraft}` : ''}</small>
                      ) : null}
                      <div>
                        <Bubble turn={turn} side={side} first={first} last={last} />
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : <p className="rc-muted">{t.noHistory}</p>}
          </section>

          {/* Compose / Log reply with Scout inside box bottom right and Send as filled primary */}
          {!stopped ? (
            <div className="rc-compose">
              <div className="rc-compose-head">
                <SegmentedControl label={t.compose} value={mode} onValueChange={(next) => setMode(next as typeof mode)} options={[{ value: 'send', label: t.compose }, { value: 'reply', label: t.logReply }]} />
                <ChannelMenu label={t.stepsChannel} value={channel} onChange={setChannel} />
                {sentPlay > 0 ? <span className="rc-moment-inline"><Moment name="sent" size={28} playKey={sentPlay} />{t.send}</span> : null}
              </div>

              <div className="rc-box">
                <Textarea
                  className="rc-box-area"
                  rows={3}
                  value={text}
                  placeholder={mode === 'reply' ? t.replyHint : t.composeHint}
                  onChange={(e) => setText(e.target.value)}
                />
                {mode === 'send' ? (
                  <button type="button" className="rc-scout-in" onClick={draftWithScout}>
                    <Crew role="scout" bust size={24} />
                    <span>{t.draftScout}</span>
                  </button>
                ) : null}
              </div>

              {mode === 'send' && text.trim() && issues.length > 0 ? (
                <ul className="rc-lint-list" role="alert">
                  {issues.map((issue, idx) => (
                    <li key={`${issue.kind}-${idx}`}>
                      <AlertTriangle aria-hidden="true" />
                      {issue.kind === 'empty' ? t.lintEmpty : issue.kind === 'blank' ? t.lintBlanks.replace('{match}', issue.match) : t.lintPromise.replace('{word}', issue.match)}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="rc-compose-foot">
                <span className="rc-small-note">{capHit ? t.capReached.replace('{max}', String(dailyMax)) : t.dailyCap.replace('{n}', String(sentToday)).replace('{max}', String(dailyMax))}</span>
                <div className="rc-compose-tools">
                  <Button variant="ghost" onClick={() => snooze(3)}>{t.days3}</Button>
                  <Button variant="ghost" onClick={() => setStopOpen(true)}>{t.stop}</Button>
                  <Button onClick={submit} disabled={blocked}>{mode === 'reply' ? t.logReply : t.send}</Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right rail: handover, pitch, sequence */}
        <aside className="rc-side-col">
          <div className="rc-side-sec">
            <h3>{t.closer}</h3>
            {owner ? <p className="rc-owner"><Who name={owner.name} src={owner.photo} size={32} /><b>{owner.name}</b></p> : <p className="rc-muted">—</p>}
            {finder && finder.id !== owner?.id ? <p className="rc-small-note">{t.finder}: {finder.name}</p> : null}
            {item.reach.handed ? <p className="rc-small-note">{t.handedBy.replace('{from}', people.get(item.reach.handed.from)?.name ?? item.reach.handed.from).replace('{to}', people.get(item.reach.handed.to)?.name ?? item.reach.handed.to)}: {item.reach.handed.note}</p> : null}
            <p className="rc-small-note">{t.source}: {item.source}</p>
          </div>

          <div className="rc-side-sec">
            <h3>{t.theirTime}</h3>
            {item.zone ? (
              <div className="rc-zone"><Word tone={item.zoneConfirmed ? 'ok' : 'warn'}>{item.zoneConfirmed ? t.zoneConfirmed : cityName(item.zone)}</Word>
                <Button variant="outline" size="sm" onClick={() => box.patch('reach', item.id, { zoneConfirmed: !item.zoneConfirmed, ver: (item.reach.ver ?? 0) + 1, at: Date.now() })}>{item.zoneConfirmed ? t.zoneUndo : <><Check aria-hidden="true" />{t.confirmZone}</>}</Button></div>
            ) : <Word tone="warn">{t.unknownZone}</Word>}
          </div>

          <div className="rc-side-sec">
            <h3>{t.pitchHead}</h3>
            <div className="rc-pitch-row">
              <div className="rc-check">
                <span>{t.pitchSent}</span>
                <Switch hideLabel label={t.pitchSent} checked={!!item.reach.pitchSent} onCheckedChange={(on: boolean) => togglePitch(box, item.id, 'sent', on)} />
              </div>
              <div className="rc-check">
                <span>{t.pitchWatched}</span>
                <Switch hideLabel label={t.pitchWatched} disabled={!item.reach.pitchSent} checked={!!item.reach.pitchWatched} onCheckedChange={(on: boolean) => togglePitch(box, item.id, 'watched', on)} />
              </div>
            </div>
          </div>

          <div className="rc-side-sec">
            <h3>{t.tabSteps}</h3>
            <SearchSelect hideLabel label={t.stepsAssign} placeholder={t.stepsNone} disabled={stopped} options={chases.map((one) => ({ value: one.id, label: one.name }))} value={item.reach.chase ?? null}
              onValueChange={(next) => { if ((next ?? undefined) !== item.reach.chase) box.patch('reach', item.id, { chase: next ?? undefined, stepAt: 0, paused: undefined, ver: (item.reach.ver ?? 0) + 1, at: Date.now() }) }} />
            {item.nextStep ? <p className="rc-small-note">{item.nextStep.step.label} · {chLabel(item.nextStep.step.channel)}</p> : null}
          </div>
        </aside>
      </div>

      <Drawer open={callOpen} onClose={() => setCallOpen(false)} title={t.callPickerTitle} closeLabel={t.close}>
        {callOpen ? <CallPicker item={item} onClose={() => setCallOpen(false)} /> : null}
      </Drawer>

      <Drawer open={handOpen} onClose={() => setHandOpen(false)} title={t.handOverTitle} closeLabel={t.close}>
        <div className="rc-drawer-form">
          <SearchSelect label={t.closer} options={staff.map((one) => ({ value: one.id, label: one.name }))} value={handTo} onValueChange={(next) => { if (next) setHandTo(next) }} />
          <div className="rc-field">
            <label htmlFor="rc-hand-note">{t.handOverNote}</label>
            <Textarea id="rc-hand-note" rows={3} value={handNote} placeholder={t.handOverHint} onChange={(e) => setHandNote(e.target.value)} />
          </div>
          <div className="rc-compose-tools">
            <Button onClick={() => { handOver(box, item.id, handTo, handNote); setHandOpen(false); setHandNote('') }}>{t.handOver}</Button>
            <Button variant="ghost" onClick={() => setHandOpen(false)}>{t.cancel}</Button>
          </div>
        </div>
      </Drawer>

      <Drawer open={wonOpen} onClose={() => setWonOpen(false)} title={t.wonTitle} closeLabel={t.close}>
        <div className="rc-won-options">
          <button type="button" className="rc-won-opt" onClick={() => doWon('customer')}>
            <span><b>{t.wonCustomer}</b><small>{t.wonCustomerLine}</small></span>
            <Trophy size={18} aria-hidden="true" />
          </button>
          <button type="button" className="rc-won-opt" onClick={() => doWon('talent')}>
            <span><b>{t.wonTalent}</b><small>{t.wonTalentLine}</small></span>
            <Briefcase size={18} aria-hidden="true" />
          </button>
          <button type="button" className="rc-won-opt" onClick={() => doWon('colleague')}>
            <span><b>{t.wonColleague}</b><small>{t.wonColleagueLine}</small></span>
            <UserPlus size={18} aria-hidden="true" />
          </button>
        </div>
      </Drawer>

      <Drawer open={stopOpen} onClose={() => setStopOpen(false)} title={t.stopTitle} closeLabel={t.close}>
        <div className="rc-drawer-form">
          <p className="rc-muted">{t.stopLine}</p>
          <div className="rc-field">
            <label htmlFor="rc-stop-why">{t.stopReason}</label>
            <Input id="rc-stop-why" value={stopWhy} placeholder={t.stopReasonHint} onChange={(e) => setStopWhy(e.target.value)} />
          </div>
          <div className="rc-compose-tools">
            <Button variant="destructive" onClick={() => { stopOutreach(box, item.id, stopWhy); setStopOpen(false); toast({ type: 'success', title: t.stopToast.replace('{name}', item.name) }) }}>{t.confirm}</Button>
            <Button variant="ghost" onClick={() => setStopOpen(false)}>{t.cancel}</Button>
          </div>
        </div>
      </Drawer>
    </Opened>
  )
}
