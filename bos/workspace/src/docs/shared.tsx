// origin: siso build. Who reads a page and who writes in it: three plain levels first (only me, chosen positions, everybody), with per-person rules tucked under Details.
import { useState } from 'react'
import { Copy, Eye, EyeOff, Globe, Lock, Pencil, Search, ShieldOff, UserCheck, Users } from 'lucide-react'
import { DateBox, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/api.ts'
import { useAll, useBox, useMe } from '../base/box.ts'
import type { Doc, Person } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { pennedBy, roleIn } from '../base/seen.ts'
import { fold, to, words } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { monthsOn } from './keeper.ts'
import { everyone, invited, levelFor, levelOf, privacyOf, setLevel, setPrivacy, ways, type Level, type Privacy } from './share.ts'

const useT = words(
  { share: 'Who can see this', onlyMe: 'Only me', chosenRoles: 'Chosen positions', all: 'Everybody', pickRoles: 'Pick positions that can see this', noRoles: 'No positions yet', details: 'Per-person settings', write: 'Writes', read: 'Reads', none: 'Does not see it', find: 'Search', from: 'Set on', web: 'Open to anybody with the link', until: 'Until', always: 'No end', copy: 'Copy the link', copied: 'Link copied', untitled: 'Untitled', you: 'you', role: 'Whoever has this role', privateNote: 'Private: hidden from search, counts, history, exports, and AI for everyone else.', noAi: 'Block AI access', noAiHint: 'Keep out of outside AI (cost, buying price, debt, customer data, supplier contact).' },
  { share: 'Ai được xem trang này', onlyMe: 'Chỉ mình tôi', chosenRoles: 'Vị trí đã chọn', all: 'Mọi người', pickRoles: 'Chọn vị trí được xem', noRoles: 'Chưa có vị trí nào', details: 'Tuỳ chọn từng người', write: 'Được viết', read: 'Chỉ đọc', none: 'Không thấy', find: 'Tìm', from: 'Đặt ở', web: 'Ai có liên kết đều xem được', until: 'Đến ngày', always: 'Không giới hạn', copy: 'Sao chép liên kết', copied: 'Đã sao chép', untitled: 'Chưa đặt tên', you: 'bạn', role: 'Ai có vai trò này', privateNote: 'Riêng tư: ẩn khỏi tìm kiếm, đếm số, lịch sử, xuất dữ liệu và AI của mọi người khác.', noAi: 'Không cho AI đọc', noAiHint: 'Ẩn khỏi mọi trợ lý AI (giá vốn, giá nhập, công nợ, dữ liệu khách, nhà cung cấp).' },
)
const LEVELS = [['write', Pencil], ['read', Eye], ['none', EyeOff]] as const, RANK: Level[] = ['none', 'read', 'write']
function Levels({ value, most, not, label, off, onPick }: { value: Level; most: Level; not?: Level; label: string; off?: boolean; onPick: (level: Level) => void }) {
  const t = useT()
  return <span className="ws-levels" role="radiogroup" aria-label={label}>{LEVELS.map(([level, Icon]) => <button key={level} type="button" role="radio" aria-checked={level === value} aria-label={t[level]} title={t[level]} disabled={off || level === not || RANK.indexOf(level) > RANK.indexOf(most)} onClick={() => onPick(level)}><Icon aria-hidden="true" /></button>)}</span>
}
/** 24 letters nobody can guess. */
const makeKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, '-').replace(/\//g, '_')

export function Shared({ doc }: { doc: Doc }) {
  const box = useBox(), t = useT(), { toast } = useToast(), me = useMe(), people = useAll('person'), [asked, setAsked] = useState(''), docs = useAll('doc'), roles = useAll('role')
  const may = pennedBy((of, id) => box.one(of, id), me, doc) && !me.agent && me.access !== 'guest' && !doc.bin, above = ways(box, doc)[0], up = docs.find((one) => one.id === doc.parent)
  const level = (one: Person) => levelOf(box, doc, one), roof = (one: Person): Level => (up ? levelOf(box, up, one) : one.access === 'guest' ? 'read' : 'write'), whole = everyone(doc), said = fold(asked.trim())
  const privacy = privacyOf(doc, me.id)
  const activeRoles = (doc.only ?? []).filter((entry) => entry.startsWith('@')).map((entry) => entry.slice(1))
  const pickPrivacy = (next: Privacy) => {
    if (!may) return
    if (next === 'roles') {
      const initial = activeRoles.length ? activeRoles : roles[0] ? [roles[0].id] : []
      setPrivacy(box, doc, 'roles', initial)
    } else setPrivacy(box, doc, next)
  }
  const toggleRole = (roleId: string) => {
    if (!may) return
    const next = activeRoles.includes(roleId) ? activeRoles.filter((id) => id !== roleId) : [...activeRoles, roleId]
    setPrivacy(box, doc, 'roles', next)
  }
  const here = people.filter((one) => !one.left && fold(`${one.name} ${one.role}`).includes(said)).sort((a, z) => Number(z.id === me.id) - Number(a.id === me.id) || RANK.indexOf(level(z)) - RANK.indexOf(level(a)) || a.name.localeCompare(z.name))
  const near = invited(box, doc), some = near.length < people.filter((one) => !one.left).length ? near.map(({ one }) => one.id) : doc.pen || above?.pen ? near.filter((one) => one.level === 'write').map(({ one }) => one.id) : []
  const web = doc.web, link = web ? `${location.origin}/p/${web.key}` : '', set = (part: Doc['web']) => box.patch('doc', doc.id, { web: part })
  const triggerIcon = privacy === 'me' ? <Lock aria-hidden="true" /> : privacy === 'roles' ? <UserCheck aria-hidden="true" /> : some.length ? <Faces ids={some} size={22} most={3} /> : <Users aria-hidden="true" />
  return (
    <Pop label={t.share} align="end" className="ws-share" trigger={<button type="button" aria-label={t.share} title={t.share}>{triggerIcon}{doc.noAi ? <ShieldOff aria-hidden="true" /> : null}{web ? <Globe aria-hidden="true" /> : null}</button>}>
      {above ? <a className="ws-share-from" href={to('docs', above.id)}>{t.from} <b>{above.title || t.untitled}</b></a> : null}
      <div className="ws-privacy-tiers" role="radiogroup" aria-label={t.share}>
        {([
          ['me', t.onlyMe, Lock],
          ['roles', t.chosenRoles, UserCheck],
          ['all', t.all, Users],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" role="radio" aria-checked={privacy === key} disabled={!may} onClick={() => pickPrivacy(key)}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      {privacy === 'me' ? <p className="ws-privacy-hint">{t.privateNote}</p> : null}
      {privacy === 'roles' ? (
        <div className="ws-privacy-roles">
          <small>{roles.length ? t.pickRoles : t.noRoles}</small>
          <ul>{roles.map((one) => {
            const on = activeRoles.includes(one.id)
            return <li key={one.id}>
              <label className="ws-privacy-role-row">
                <input type="checkbox" checked={on} disabled={!may} onChange={() => toggleRole(one.id)} />
                <span><b>{one.name}</b></span>
              </label>
            </li>
          })}</ul>
        </div>
      ) : null}
      <div className="ws-privacy-ai">
        <label className="ws-share-web"><i><ShieldOff aria-hidden="true" /></i><b>{t.noAi}</b><input type="checkbox" role="switch" checked={!!doc.noAi} disabled={!may} onChange={(event) => box.patch('doc', doc.id, { noAi: event.target.checked || undefined })} /></label>
        <p className="ws-privacy-hint">{t.noAiHint}</p>
      </div>
      <details className="ws-privacy-details">
        <summary>{t.details}</summary>
        <div className="ws-share-all"><i><Users aria-hidden="true" /></i><b>{t.all}</b><Levels label={t.all} value={whole} most="write" off={!may} onPick={(to) => setLevel(box, doc, 'all', to)} /></div>
        {whole === 'write' || !roles.length ? null : <ul>{roles.map((one) => <li key={one.id} data-none={levelFor(doc, one.id) === 'none' || undefined}><i><UserCheck aria-hidden="true" /></i><span><b>{one.name}</b><small>{t.role}</small></span><Levels label={one.name} value={levelFor(doc, one.id)} most="write" not={whole === 'read' ? 'none' : undefined} off={!may} onPick={(to) => setLevel(box, doc, roleIn(one.id), to)} /></li>)}</ul>}
        {people.length > 9 ? <label className="ws-pick-find"><Search aria-hidden="true" /><input value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} /></label> : null}
        <ul>{here.slice(0, 80).map((one) => <li key={one.id} data-none={level(one) === 'none' || undefined}><Who person={one} size={30} /><span><b>{one.name}</b><small>{one.id === me.id ? t.you : one.role}</small></span><Levels label={one.name} value={level(one)} most={roof(one)} not={one.access === 'owner' && !one.agent ? 'read' : undefined} off={!may || one.id === me.id} onPick={(to) => setLevel(box, doc, one.id, to)} /></li>)}</ul>
      </details>
      {box.source.door && privacy !== 'me' ? <footer>
        <label className="ws-share-web"><i><Globe aria-hidden="true" /></i><b>{t.web}</b><input type="checkbox" role="switch" checked={!!web} disabled={!may} onChange={() => set(web ? undefined : { key: makeKey(), until: monthsOn(Date.now(), 1), by: me.id, at: Date.now() })} /></label>
        {web ? <div><label>{t.until}<DateBox value={web.until ?? ''} min={dayKey(Date.now())} disabled={!may} onChange={(event) => set({ ...web, until: event.target.value || undefined })} /></label>{web.until ? null : <span>{t.always}</span>}<button type="button" className="ws-quiet" onClick={() => void navigator.clipboard?.writeText(link).then(() => toast({ type: 'success', title: t.copied }))}><Copy aria-hidden="true" />{t.copy}</button></div> : null}
      </footer> : null}
    </Pop>
  )
}
