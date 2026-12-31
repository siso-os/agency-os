// origin: siso build. The people module: everyone as a portrait, and one person's page: what they look after, what they wrote.
import { Suspense, useState, type ReactNode } from 'react'
import { Face } from '@siso-blocks/bos'
import { AgentFace } from '../agents/face.tsx'
import { useAll, useBox, useMe, useOne } from '../base/box.ts'
import type { Department, Person } from '../base/model.ts'
import { Level } from '../base/art.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { useStrip } from '../base/use-strip.ts'
import { count, fold, to, words } from '../base/words.ts'
import { late } from '../base/late.ts'
import { dayWords, list } from '../fields/api.ts'
import { Chart } from './chart.tsx'
import { Leaving } from './leave.tsx'
import { invitesOf } from './asking.ts'
import { Gone, Invites } from './invites.tsx'
import { Bring } from './bring.tsx'
import { ComeAndGo } from './new.tsx'
import { AddTeam, Teams } from './teams-page.tsx'
import Start from './start.tsx'
import { awayNow, isOwner, may, under } from '../base/line.ts'
import { canVisit } from '../desk/layout.ts'
import { DeskPage } from '../desk/index.tsx'
import { PersonOf } from './page/page.tsx'
import { pictureAtSize } from '../sample/common/pictures.ts'

const Shared = late(() => import('../logins/at.tsx'))
const WinsOf = late(() => import('../wins/of.tsx'))
const Sales = late(() => import('../profit/sellers.tsx').then((all) => ({ default: all.Seller }))), SalesWay = late(() => import('../profit/sellers.tsx').then((all) => ({ default: all.SellerWay })))
const MayDo = late(() => import('../roles/may.tsx'))
const AtWork = late(() => import('../pay/of.tsx'))
const useT = words(
  { people: 'People', line: 'person|people', all: 'Everyone', name: 'Name', asThem: 'See it as', gone: 'Nobody by that address', back: 'Everyone', write: 'Write', here: 'here now', busy: 'busy', off: 'done for today', away: 'away', agent: 'agent', holds: 'Looks after', wrote: 'Wrote', role: 'What they do', about: 'A line about them', aboutMe: 'Write a line about yourself', photo: 'Change the photo', cover: 'Change the picture', none: 'Nothing with their name on it.', faces: 'Faces', chart: 'Chart', teams: 'Teams', logins: 'Logins', last2: 'Last day', off2: 'Stay after all', firsts: 'First days', mayDo: 'What they may do', mayMine: 'What you may do', left: 'Left', asked: 'Invited', until: 'Away until', to: 'Answers to', under: 'Their people', talk: 'Talk with', leaves: 'is leaving', nobody: 'Nobody', covers: 'covers', isAway: 'Away until', last: 'Last day away', save: 'Save', again2: 'They are back', level: 'Level {n}', medals: 'Recent medals', aloneTitle: 'Only you here so far', aloneLine: 'Invite the people you work with so every shift, task and chat has a face.' },
  { people: 'Mọi người', line: 'người', all: 'Tất cả', name: 'Tên', asThem: 'Xem như', gone: 'Không có ai ở địa chỉ này', back: 'Tất cả', write: 'Nhắn tin', here: 'đang ở đây', busy: 'đang bận', off: 'đã xong hôm nay', away: 'vắng mặt', agent: 'trợ lý', holds: 'Đang lo', wrote: 'Đã viết', role: 'Công việc', about: 'Giới thiệu', aboutMe: 'Viết một dòng về bạn', photo: 'Đổi ảnh', cover: 'Đổi ảnh bìa', none: 'Chưa có gì mang tên họ.', faces: 'Khuôn mặt', chart: 'Sơ đồ', teams: 'Nhóm', logins: 'Tài khoản', last2: 'Ngày làm cuối', off2: 'Ở lại', firsts: 'Những ngày đầu', mayDo: 'Được làm gì', mayMine: 'Bạn được làm gì', left: 'Đã nghỉ việc', asked: 'Đã mời', until: 'Vắng đến', to: 'Cấp trên', under: 'Người của họ', talk: 'Nói chuyện với', leaves: 'nghỉ việc', nobody: 'Không ai', covers: 'thay', isAway: 'Vắng đến', last: 'Ngày vắng cuối cùng', save: 'Lưu', again2: 'Đã trở lại', level: 'Cấp {n}', medals: 'Huy chương gần đây', aloneTitle: 'Hiện mới chỉ có bạn', aloneLine: 'Mời người cùng làm vào đây để mỗi ca trực, công việc và tin nhắn đều có người phụ trách.' },
)
export default function People({ path: [id, more] }: { path: string[] }) { return id === 'chart' ? <Whole at={more} /> : id === 'teams' ? <TeamsAt /> : id === 'logins' ? <LoginsAt at={more} /> : id ? <PersonPage key={`${id} ${more}`} id={id} at={more} /> : <Everyone /> }
type Tab = 'faces' | 'chart' | 'teams' | 'logins'
function Top({ at = 'faces', many, children }: { at?: Tab; many: number; children?: ReactNode }) {
  const t = useT()
  return <Head title={t.people} line={count(many, t.line)} act={at === 'teams' ? <AddTeam /> : at === 'logins' ? children : <Bring />}><nav className="ws-two" aria-label={t.people}>{(['faces', 'chart', 'teams', ...(useMe().access === 'guest' ? [] : ['logins' as const])] as const).map((one) => <a key={one} href={one === 'faces' ? to('people') : to('people', one)} aria-current={at === one ? 'page' : undefined}>{t[one]}</a>)}</nav></Head>
}
/** People before agents, the owner on top, whoever leads others next, then by name: a server hands them over in no order. */
const inOrder = (all: Person[]) => { const rank = { owner: 0, member: 1, guest: 2 }, leads = new Map<string, number>(); for (const one of all) if (one.boss && !one.agent) leads.set(one.boss, (leads.get(one.boss) ?? 0) + 1); return [...all].sort((a, z) => Number(!!a.agent) - Number(!!z.agent) || rank[a.access] - rank[z.access] || (leads.get(z.id) ?? 0) - (leads.get(a.id) ?? 0) || Number(!!z.photo) - Number(!!a.photo) || a.name.localeCompare(z.name)) }
function TeamsAt() { const people = useAll('person'); return <div className="ws-sheet jn-page"><Top at="teams" many={people.filter((one) => !one.left).length} /><Teams /></div> }
function LoginsAt({ at }: { at?: string }) { const people = useAll('person'); return <div className="ws-sheet">{at ? null : <Top at="logins" many={people.filter((one) => !one.left).length}><Suspense fallback={null}><Shared adds /></Suspense></Top>}<Suspense fallback={null}><Shared at={at} /></Suspense></div> }
function Whole({ at }: { at?: string }) { const people = useAll('person'); return <div className="ws-company-page"><Top at="chart" many={people.filter((one) => !one.left).length} /><Chart at={at} /></div> }
function AgentTile({ person }: { person: Person }) {
  if (person.photo) return <img src={pictureAtSize(person.photo, 320)} alt="" loading="lazy" decoding="async" />
  return <span className="ws-people-mark"><AgentFace person={person} size={96} full /></span>
}
/** Finds a person's (or agent's) department without pulling the departments bundle into People. */
function findDept(depts: readonly Department[], person: Person, all: readonly Person[]): Department | undefined {
  if (!depts.length || person.left) return undefined
  if (person.dept) { const hit = depts.find((d) => d.id === person.dept); if (hit) return hit }
  const byList = depts.find((d) => d.people.includes(person.id))
  if (byList) return byList
  if (person.team.trim()) { const byTeam = depts.find((d) => d.teams.some((t) => fold(t.trim()) === fold(person.team.trim()))); if (byTeam) return byTeam }
  if (person.agent && person.boss) { const boss = all.find((p) => p.id === person.boss && !p.agent); if (boss) return findDept(depts, boss, all) }
  return undefined
}
function Everyone() {
  const t = useT(), box = useBox(), all = useAll('person'), depts = [...useAll('department')].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), [team, setTeam] = useState(''), [dept, setDept] = useState(''), here = inOrder(all.filter((one) => !one.left)), gone = all.filter((one) => one.left), teams = [...new Set(here.map((one) => one.team).filter(Boolean))], asked = isOwner(useMe()) ? invitesOf(box) : [], shown = here.filter((one) => (!team || one.team === team) && (!dept || findDept(depts, one, all)?.id === dept)), strip = useStrip<HTMLDivElement>(dept || team || 'all'), hasFilters = depts.length > 0 || teams.length > 0 || gone.length > 0 || asked.length > 0, alone = here.length <= 1 && !hasFilters
  return (
    <div className="ws-sheet">
      <Top many={here.length} />
      <ComeAndGo />
      {!hasFilters ? null : depts.length ? <div ref={strip} className="ws-layers" role="group" aria-label={t.all}><button type="button" aria-pressed={!dept && !team.startsWith('*')} onClick={() => { setDept(''); if (team.startsWith('*')) setTeam('') }}>{t.all}</button>{depts.map((one) => <button key={one.id} type="button" aria-pressed={dept === one.id} onClick={() => { setDept(dept === one.id ? '' : one.id); setTeam('') }}>{one.name}</button>)}{gone.length ? <button type="button" aria-pressed={team === '*left'} onClick={() => { setTeam('*left'); setDept('') }}>{t.left}<small>{gone.length}</small></button> : null}{asked.length ? <button type="button" aria-pressed={team === '*asked'} onClick={() => { setTeam('*asked'); setDept('') }}>{t.asked}<small>{asked.length}</small></button> : null}</div>
        : <div ref={strip} className="ws-layers"><button type="button" aria-pressed={!team} onClick={() => setTeam('')}>{t.all}</button>{teams.map((one) => <button key={one} type="button" aria-pressed={team === one} onClick={() => setTeam(one)}>{one}</button>)}{gone.length ? <button type="button" aria-pressed={team === '*left'} onClick={() => setTeam('*left')}>{t.left}<small>{gone.length}</small></button> : null}{asked.length ? <button type="button" aria-pressed={team === '*asked'} onClick={() => setTeam('*asked')}>{t.asked}<small>{asked.length}</small></button> : null}</div>}
      {team === '*asked' ? <Invites /> : team === '*left' ? <Gone people={gone} /> : alone ? <div className="ws-people-first"><div className="ws-people">{shown.map((one) => { const away = awayNow(box, one); return <a key={one.id} href={to(one.agent ? 'agents' : 'people', one.id)}><span>{one.photo ? <img src={pictureAtSize(one.photo, 320)} alt="" loading="eager" decoding="async" /> : <Face name={one.name} size={140} />}</span><b><i className="ws-now" data-now={away ? 'away' : one.presence} />{one.name}</b><small>{one.role}</small></a> })}</div><Nothing card="birds-name-cards" under scene="team-table" title={t.aloneTitle} line={t.aloneLine}><Bring /></Nothing></div>
        : <div className="ws-people">{shown.map((one, n) => { const away = awayNow(box, one); return <a key={one.id} href={to(one.agent ? 'agents' : 'people', one.id)}><span data-agent={!!one.agent || undefined}>{one.agent ? <AgentTile person={one} /> : one.photo ? <img src={pictureAtSize(one.photo, 320)} alt="" loading={n < 12 ? 'eager' : 'lazy'} decoding="async" /> : <Face name={one.name} size={140} />}</span><b><i className="ws-now" data-now={away ? 'away' : one.presence} />{one.name}{one.agent ? <em>{t.agent}</em> : null}</b><small>{away ? `${t.until} ${dayWords(away.until)}` : one.role}</small></a> })}</div>}
    </div>
  )
}
function PersonPage({ id, at }: { id: string; at?: string }) { const person = useOne('person', id), t = useT(), viewer = useMe(); return person ? at === 'desk' && canVisit(viewer, person) ? <DeskPage person={person} /> : at === 'leaving' && !person.left ? <Leaving person={person} /> : at === 'start' ? <Start person={person} /> : at === 'sales' ? <Suspense fallback={null}><Sales person={person} /></Suspense> : at === 'may' ? <Suspense fallback={null}><MayDo person={person} /></Suspense> : <One person={person} /> : <NotHere title={t.gone} back={['people']} backLabel={t.back} /> }
/** Finds their department here, for the page is not to know the list of them. */
function One({ person }: { person: Person }) { const all = useAll('person'), depts = [...useAll('department')].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)); return <PersonOf person={person} dept={findDept(depts, person, all)} /> }
