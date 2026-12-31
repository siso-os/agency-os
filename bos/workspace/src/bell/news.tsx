// uihub: siso:bos-notifications
// No answer is ever given by a News shortcut. The list and its undo stay inside the bell's focus boundary.
import { AlarmClock, Check, CheckCheck, Mail } from 'lucide-react'
import { MoreRow, SwipeRow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useMe, usePeople } from '../base/box.ts'
import { Folds } from '../base/folds.tsx'
import { hrefOf, nameOf } from '../base/links.ts'
import { MarkOf } from '../base/marked.tsx'
import type { Notice } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { clock, daysTo, when } from '../base/words.ts'
import { Answer, moments, unsaid } from '../calendar/api.ts'
import { hrefOn } from '../modules.tsx'
import { namesOut } from '../talk/draft.ts'

import { useNewsList } from './use-news.ts'

const byId = (one: Notice) => one.id

export function NewsList({ notes, questions, now, complete }: { notes: Notice[]; questions: ReadonlyMap<string, unknown>; now: number; complete: boolean }) {
  const me = useMe(), people = usePeople()
  const { box, t, view, setView, choosing, setChoosing, status, host, unread, later, enabled, may, page, clear, change, toggle, mark, keys, open: visit, undo } = useNewsList({ notes, questions, now, complete })
  const render = (one: Notice) => {
    const by = people.get(one.by), href = hrefOf(box, one.on), fresh = unread(one)
    const day = one.on?.of === 'day' ? box.one('day', one.on.id.split('~')[0]!) : undefined
    const title = (one.by === me.id || !by?.name ? '' : by.name + ' ') + namesOut(one.words, nameOf(box)).words
    const writable = may(one), selected = page.picked.has(one.id), pending = later(one)
    const link = !!one.on && hrefOn(box, href, me)
    const open = () => visit(one, link)
    const label = fresh ? t.read : t.restore
    const body = <>
      {choosing && writable && fresh ? null : <Who person={by} size={32} />}
      <span><b>{one.alarm === 'now' ? <strong>{t.urgent} </strong> : fresh ? <i className="ws-bell-new">{t.unread}</i> : null}{title}</b>
        <small>{one.remindAt ? <span>{t.due} · {daysTo(one.remindAt) ? when(one.remindAt) + ' ' : ''}{clock(one.remindAt)}</span> : <>{one.on ? <MarkOf href={href} quiet={!fresh} /> : null}<time>{when(one.at)}</time></>}</small>
      </span>
    </>
    const content = <div className="ws-news-line">
      {choosing && writable && fresh ? <label><input type="checkbox" checked={selected} onChange={() => page.toggle(one.id)} aria-label={t.choose.replace('{what}', title)} /></label> : null}
      {link ? <a aria-keyshortcuts={writable ? "U H" : undefined} data-news-open={one.id} href={href} onClick={open}>{body}</a> : <button type="button" aria-keyshortcuts={writable ? "U H" : undefined} data-news-open={one.id} onClick={open} aria-disabled={!fresh || !enabled || undefined}>{body}</button>}
      {writable && !choosing ? pending ? <button type="button" data-remind="" title={t.stop} aria-label={t.stop + ' · ' + title} onClick={() => change(one, false, t.cancelled)}><AlarmClock aria-hidden="true" /></button>
        : <Pop label={t.remind} className="ws-news-times" align="end" trigger={<button type="button" data-remind="" aria-label={t.remind + ' · ' + title} title={t.remind} aria-keyshortcuts="H"><AlarmClock aria-hidden="true" /></button>}>
          {close => moments(now).map(([id, due]) => <button type="button" key={id} onClick={() => { close(); change(one, true, t.scheduled, due) }}><span>{t[id]}</span><small>{clock(due)}</small></button>)}
        </Pop> : null}
      {!writable && enabled && fresh && one.alarm ? <button type="button" title={t.seen} aria-label={t.seen + ' · ' + title} onClick={open}><Check aria-hidden="true" /></button> : null}
    </div>
    return <div className="ws-bell-note" data-news={one.id} data-read={!fresh || undefined} data-picked={selected || undefined}>
      {writable && !choosing && !pending ? <SwipeRow commitOnPull atHand label={title} action={label} icon={fresh ? <CheckCheck aria-hidden="true" /> : <Mail aria-hidden="true" />} onAction={() => toggle(one)}>{content}</SwipeRow> : content}
      {day && unsaid(day, me.id) && enabled ? <Answer day={day} onDone={open} /> : null}
    </div>
  }
  return <div ref={host} tabIndex={-1} className="ws-news-list" onKeyDown={keys}>
    <div className="ws-news-tools">
      {(['unread', 'all', 'later'] as const).map(key => <button type="button" key={key} aria-pressed={view === key} onClick={() => { clear(); setView(key) }}>{t[key]}</button>)}
      {choosing || page.choices.length ? <button type="button" onClick={() => choosing ? clear() : setChoosing(true)}>{choosing ? t.clear : t.select}</button> : null}
    </div>
    {page.selected.length ? <button type="button" className="ws-news-mark" onClick={mark}><CheckCheck aria-hidden="true" />{t.mark.replace('{n}', String(page.selected.length))}</button> : null}
    <Folds ones={page.shown} of={byId}>{render}</Folds>
    {page.hasMore ? <MoreRow shown={page.shown.length} total={page.total} step={page.step} onMore={page.showMore} /> : null}
    {!page.total && complete ? <p>{view === 'later' ? t.emptyLater : view === 'unread' && notes.length ? t.emptyUnread : t.empty}</p> : null}
    <div className="ws-news-status" role="status" aria-live="polite">{status?.text}
      {status?.undo && enabled ? <button type="button" onClick={undo}>{t.undo}</button> : null}
      {status?.retry && enabled ? <button type="button" onClick={status.retry}>{t.retry}</button> : null}
    </div>
  </div>
}
