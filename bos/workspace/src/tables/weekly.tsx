// origin: siso build. A single staff page, ordered by the judgement somebody actually posted.
import { ArrowLeft, CalendarCheck } from 'lucide-react'
import { Button, Select, Switch } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { figures, reason, updateAge } from './project-index.ts'
import { Faces } from '../base/parts.tsx'
import { Health, ProjectUpdate } from './project-update.tsx'
import { useDelivery, useDraft, useWeek } from './use-weekly.ts'
import { groups, labels, weeklyHref, type Project } from './weekly.ts'
import './weekly.css'

const useT = words(
  { day: 'Day', ask: 'Ask project leads weekly', schedule: 'Weekly reminder', empty: 'No active projects', send: 'Send to chat', choose: 'Choose a colleague', back: 'Tables', gone: 'This page is not available', staff: 'Staff only', eligible: 'Only colleagues who can read every figure and project are listed.', none: 'Nobody else can read every figure and project here.', failed: 'The list changed. Review before sending.' },
  { day: 'Ngày', ask: 'Hỏi người phụ trách mỗi tuần', schedule: 'Nhắc hằng tuần', empty: 'Không có dự án đang làm', send: 'Gửi vào trò chuyện', choose: 'Chọn đồng nghiệp', back: 'Bảng', gone: 'Không có trang này', staff: 'Chỉ nội bộ', eligible: 'Chỉ liệt kê đồng nghiệp có quyền xem mọi số liệu và dự án ở đây.', none: 'Không ai khác có quyền xem mọi số liệu và dự án ở đây.', failed: 'Danh sách đã thay đổi. Xem lại trước khi gửi.' },
)
function Schedule() {
  const box = useBox(), t = useT(), { projectAsk, lang } = useHouse(), day = projectAsk?.day ?? 5, off = !!projectAsk?.off
  return <Pop label={t.schedule} trigger={<button type="button" className="ws-quiet" aria-label={t.schedule}><CalendarCheck aria-hidden="true" />{t.schedule}</button>}>
    <div className="pw-settings">
      <Switch checked={!off} label={t.ask} onCheckedChange={(on: boolean) => box.patch('house', 'house', { projectAsk: { day, off: !on } })} />
      <label>{t.day}<Select className="ws-box" disabled={off} value={day} onChange={e => box.patch('house', 'house', { projectAsk: { day: Number(e.target.value), off } })}>
        {[1, 2, 3, 4, 5, 6, 0].map(n => <option key={n} value={n}>{new Date(2026, 0, 4 + n).toLocaleDateString(lang, { weekday: 'long' })}</option>)}
      </Select></label>
    </div>
  </Pop>
}
function Delivery({ all }: { all: Project[] }) {
  const t = useT(), { options, preview, id, pick, send, failed } = useDelivery(all)
  return <div className="pw-settings">
    {options.length ? <>
      <Select className="ws-box" aria-label={t.choose} value={id} onChange={e => pick(e.target.value)}><option value="">{t.choose}</option>{options.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      <small>{t.eligible}</small>
      <p dir="auto">{preview}</p>
      {failed ? <span role="alert">{t.failed}</span> : null}
      <Button disabled={!id} onClick={() => { const sent = send(); if (sent) go('talk', sent.room) }}>{t.send}</Button>
    </> : t.none}
  </div>
}
function Single({ project, state }: { project: Project; state?: string }) {
  const { lang } = useHouse(), draft = useDraft(project, state)
  return <><a className="ws-quiet" href={weeklyHref()}><ArrowLeft aria-hidden="true" />{labels[lang].title}</a>
    <h1>{project.name}</h1><ProjectUpdate row={project.row} draft={draft} /></>
}
function Overview({ week }: { week: ReturnType<typeof useWeek> }) {
  const { lang, t, now, all, owner, share } = week, ui = useT(), box = useBox()
  return <>
    <div className="pw-bar"><a className="ws-quiet" href={to('tables', 'projects')}><ArrowLeft aria-hidden="true" />{box.one('table', 'projects')?.name}</a>{owner ? <Schedule /> : null}</div>
    <div className="pw-bar"><h1>{t.title}</h1>{share ? <Pop label={ui.send} trigger={<Button size="sm" variant="outline">{ui.send}</Button>}><Delivery all={all} /></Pop> : null}</div>
    {!all.length ? <p>{ui.empty}</p> : null}
    {groups.map(group => {
      const rows = all.filter(p => p.group === group)
      return rows.length ? <section key={group}>
        <h2>{group === 'stale' || group === 'new' ? t[group] : <Health value={group} label={t[group]} />}<small>{rows.length}</small></h2>
        {rows.map(({ row, latest, name, who }) => <a className="pw-project" href={to('tables', 'projects', 'row', row.id)} key={row.id}>
          <b dir="auto">{name}</b>
          <span dir="auto">{latest ? reason(latest) : t.new}</span>
          <i><Faces ids={who} size={22} most={1} /></i><time>{updateAge(latest?.at ?? row.made, now, lang === 'vi')}</time>
          {latest && !latest.projectFacts?.only && figures(latest) ? <small>{figures(latest)}</small> : null}
        </a>)}
      </section> : null
    })}
    <small>{ui.staff}</small>
  </>
}
export default function Weekly({ id, state }: { id?: string; state?: string }) {
  const week = useWeek(id), t = useT()
  if (!week.allowed || (id && !week.project)) return <NotHere title={t.gone} back={['tables']} backLabel={t.back} />
  return <div className="ws-sheet"><div className="pw-page">{week.project ? <Single key={id + '/' + state} project={week.project} state={state} /> : <Overview week={week} />}</div></div>
}
