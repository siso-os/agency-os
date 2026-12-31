// uihub: siso:bos-timeline-feed
// origin: siso build. Project health is a dated staff judgement. Stages and pace remain independent.
import { useId, useMemo, useState, useSyncExternalStore } from 'react'
import { CircleCheck, History, CircleX, Plus, TriangleAlert, Undo2, X } from 'lucide-react'
import { Composer, TimelineFeed, useNow } from '@siso-blocks/bos'
import { Fold } from '@siso-blocks/bos/desk'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople, useSaving } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { useProjectPost, type Draft } from './use-project-update.ts'
import { PROJECT_HEALTH, type ProjectHealth, type Remark, type Row } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { usePhone } from '../base/turn.ts'
import { formatDate, words } from '../base/words.ts'
import { allows, limitsOf, stopped } from '../roles/api.ts'
import { reason, figures, updateAge, updatesByRow, type Update } from './project-index.ts'
import './project-update.css'

const useT = words(
  { latest: 'Latest update', now: 'Now', empty: 'No update yet', history: 'History', add: 'Add update', health: 'Project health', 'on-track': 'On track', 'at-risk': 'At risk', 'off-track': 'Off track', why: 'What changed?', post: 'Post', close: 'Close', sending: 'Sending', queued: 'Offline · queued', failed: 'Couldn’t post', retry: 'Retry', undo: 'Undo', team: 'Staff only' },
  { latest: 'Cập nhật mới nhất', now: 'Vừa xong', empty: 'Chưa có cập nhật', history: 'Lịch sử', add: 'Thêm cập nhật', health: 'Tình hình dự án', 'on-track': 'Đúng tiến độ', 'at-risk': 'Có nguy cơ trễ', 'off-track': 'Chậm tiến độ', why: 'Có gì thay đổi?', post: 'Đăng', close: 'Đóng', sending: 'Đang gửi', queued: 'Ngoại tuyến · chờ gửi', failed: 'Không đăng được', retry: 'Thử lại', undo: 'Hoàn tác', team: 'Chỉ nội bộ' },
)
const marks = { 'on-track': CircleCheck, 'at-risk': TriangleAlert, 'off-track': CircleX }
const tones = { 'on-track': TONE.ok, 'at-risk': TONE.warn, 'off-track': TONE.crit }
export function Health({ value, label }: { value: ProjectHealth; label: string }) {
  const Icon = marks[value]
  return <span className="pu-health" style={tones[value]}><Icon size={16} aria-hidden="true" />{label}</span>
}
function useAccess(enabled = true) {
  const box = useBox(), me = useMe()
  useSyncExternalStore(box.subscribe, () => enabled ? box.all('role') : null)
  const limits = enabled ? limitsOf(box, me) : []
  return (row: Row) => !!me && !me.talent && !me.left && me.access !== 'guest' && !row.erased && row.table === 'projects' && allows(box, limits, 'row', row, (of, item) => !!box.one(of, item.id))
}
const none: Remark[] = []
/** One subscription, clock and index for the board, including a dragged copy. */
export function useProjectLines(projects: boolean) {
  const box = useBox(), t = useT(), vi = useHouse().lang === 'vi', allowed = useAccess(projects)
  const saving = useSyncExternalStore(box.subscribe, () => projects ? box.saving : null)
  const remarks = useSyncExternalStore(box.subscribe, () => projects ? box.all('remark') : none)
  const rows = useMemo(() => updatesByRow(remarks), [remarks]), now = useNow(60_000, projects && rows.size > 0)
  return (row: Row) => {
    if (!projects || !allowed(row)) return null
    const last = rows.get(row.id)?.[0]
    if (!last) return null
    const age = box.waitsWith('remark', last.id) ? saving?.state === 'waiting' ? t.queued : t.sending : now - last.at < 60_000 ? t.now : updateAge(last.at, now, vi)
    return <span className="pu-line" title={reason(last)}>
      <Health value={last.health} label={t[last.health]} />
      <span dir="auto">{reason(last)}</span><time dateTime={new Date(last.at).toISOString()}>{age}</time>
    </span>
  }
}

export function ProjectUpdate({ row, draft }: { row: Row; draft?: Draft }) {
  const remarks = useAll('remark'), indexed = useMemo(() => updatesByRow(remarks), [remarks])
  const box = useBox(), me = useMe(), allowed = useAccess(), people = usePeople(), t = useT(), [history, show] = useState(false)
  const vi = useHouse().lang === 'vi', now = useNow(60_000), saving = useSaving()
  if (!allowed(row)) return null
  const entries = indexed.get(row.id) ?? [], latest = entries[0]
  const write = !row.bin && !box.still && !stopped(box, me, limitsOf(box, me), 'row', row, row, () => true)
  const sending = latest && box.waitsWith('remark', latest.id)
  const by = (entry: Update) => people.get(entry.by)?.name ?? entry.by
  return <section className="pu-update" aria-label={t.latest}>
    <div className="pu-head"><strong>{t.latest}</strong>
      {latest ? <button className="ws-quiet" type="button" aria-expanded={history} onClick={() => show(!history)}><History aria-hidden="true" size={16} />{t.history} ({entries.length})</button> : null}
    </div>
    {history && latest ? <TimelineFeed readOnly title={t.history} projectUpdate={entry => <Health value={entry.summary as ProjectHealth} label={t[entry.summary as ProjectHealth]} />}
      entries={entries.map(one => ({ id: one.id, kind: 'comment', actor: { id: one.by, name: by(one) }, at: new Date(one.at).toISOString(), summary: one.health, body: reason(one), projectFacts: one.projectFacts?.only ? undefined : figures(one) }))} /> : latest ? <>
      <div className="pu-meta"><Health value={latest.health} label={t[latest.health]} />
        <span>{by(latest)}</span>
        <time dateTime={new Date(latest.at).toISOString()} title={new Date(latest.at).toLocaleString(vi ? 'vi' : 'en')}>{updateAge(latest.at, now, vi)}</time>
      </div>
      <p dir="auto">{reason(latest)}{!latest.projectFacts?.only && figures(latest) ? <small>{figures(latest)}</small> : null}</p>
    </> : <span className="pu-none">{t.empty}</span>}
    <span role="status">{sending ? saving.state === 'waiting' ? t.queued : t.sending : ''}</span>
    {write ? <Post key={me.id} row={row} draft={draft} /> : null}
  </section>
}

function Post({ row, draft }: { row: Row; draft?: Draft }) {
  const t = useT(), phone = usePhone(), sheet = phone && !draft, name = useId(), vi = useHouse().lang === 'vi'
  const { facts, remove, trigger, open, setOpen, health, choose, text, type, pending, failed, close, post, takeBack } = useProjectPost(row, draft)
  const editor = <div className="pu-editor" onKeyDown={e => {
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); e.stopPropagation(); close() }
  }}>
    <div className="pu-head"><strong>{t.add}</strong><button className="ws-quiet" type="button" onClick={close} aria-label={t.close}><X size={18} aria-hidden="true" /></button></div>
    <fieldset><legend className="sr-only">{t.health}</legend>
      {PROJECT_HEALTH.map(value => <label key={value}>
        <input type="radio" name={name} checked={health === value} value={value} onChange={() => choose(value)} />
        <Health value={value} label={t[value]} />
      </label>)}
    </fieldset>
    {draft && facts.length ? <small className="pw-since">{vi ? 'Từ ' : 'Since '}{formatDate(draft.since, vi ? 'vi' : 'en', { day: 'numeric', month: 'short' })}</small> : null}
    {facts.map(fact => <div key={fact.key} className="pw-fact">
      <Fold title={fact.line}>
        {fact.sources.map(source => <a key={source.href + source.title} href={source.href} target="_blank" rel="noreferrer">{source.title}</a>)}
      </Fold>
      <button type="button" className="ws-quiet" onClick={() => remove(fact.key)} aria-label={(vi ? 'Bỏ ' : 'Remove ') + fact.line}><X aria-hidden="true" size={16} /></button>
    </div>)}
    {failed ? <span role="alert">{t.failed}</span> : null}
    <Composer value={text} onChange={type} onSubmit={post} placeholder={t.why}
      projectUpdate={{ ready: !!health, hasFacts: !!facts.length, post: failed ? t.retry : t.post, hint: phone ? t.team : t.team + ' · Ctrl/⌘ + Enter' }} />
  </div>
  const add = <button type="button" ref={trigger} className="ws-quiet pu-add" aria-expanded={open} onClick={sheet ? undefined : () => setOpen(true)}><Plus size={16} aria-hidden="true" />{failed ? t.retry : t.add}</button>
  return <div className="pu-actions">
    {pending ? null : sheet ? <Pop trigger={add} label={t.add} open={open} onOpen={setOpen}>{editor}</Pop> : open ? editor : add}
    {takeBack ? <Button size="sm" variant="outline" onClick={takeBack}><Undo2 aria-hidden="true" size={14} />{t.undo}</Button> : null}
  </div>
}
