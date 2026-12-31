// origin: siso build. Pick a role or one staff member to preview the workspace through their eyes (owner-only, read-only).
import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Eye, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { fold, words } from '../base/words.ts'
import { backToMe, seeAs, type As } from './as.ts'
import './roles.css'

const useT = words(
  {
    title: 'View as somebody else',
    line: 'See pages and records as a role or one person does. Read only — nothing is changed.',
    search: 'Find a role or person…',
    roles: 'By role',
    people: 'One person',
    multi: '{n} roles',
    none: 'No matching roles or people.',
    back: 'Back to my view',
    active: 'Viewing now',
  },
  {
    title: 'Xem như người khác',
    line: 'Xem các trang và dữ liệu đúng như một vai trò hoặc một người thấy. Chỉ xem — không sửa được.',
    search: 'Tìm vai trò hoặc nhân viên…',
    roles: 'Theo vai trò',
    people: 'Một người cụ thể',
    multi: '{n} vai trò',
    none: 'Không tìm thấy vai trò hay người phù hợp.',
    back: 'Trở về là tôi',
    active: 'Đang xem',
  },
)

/** Active non-agent staff the owner can preview as, sorted with multi-role staff first, then by name. */
export function lookableStaff(people: readonly Person[], selfId: string): Person[] {
  return people
    .filter((one) => !one.left && !one.agent && one.id !== selfId)
    .sort((a, z) => {
      const aMulti = (a.roles?.length ?? 0) > 1 ? 1 : 0, zMulti = (z.roles?.length ?? 0) > 1 ? 1 : 0
      if (zMulti !== aMulti) return zMulti - aMulti
      return (z.roles?.length ?? 0) - (a.roles?.length ?? 0) || a.name.localeCompare(z.name)
    })
}

export function ViewAsPicker({ open, onOpenChange, live, as }: { open: boolean; onOpenChange: (open: boolean) => void; live: Box; as?: As | null }) {
  const t = useT(), { toast } = useToast(), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  const roles = useMemo(() => [...live.all('role')].sort((a, z) => a.order - z.order || a.name.localeCompare(z.name)), [live])
  const staff = useMemo(() => lookableStaff(live.all('person'), live.me), [live])
  const roleName = useMemo(() => new Map(roles.map((r) => [r.id, r.name])), [roles])
  const term = fold(q.trim())
  const shownRoles = useMemo(() => (term ? roles.filter((r) => fold(r.name).includes(term)) : roles), [roles, term])
  const shownStaff = useMemo(() => (term ? staff.filter((p) => fold(`${p.name} ${p.role} ${(p.roles ?? []).map((id) => roleName.get(id) ?? '').join(' ')}`).includes(term)) : staff), [staff, term, roleName])

  const pick = async (whose: { role: string } | { person: string }) => {
    if (busy) return
    setBusy(true)
    try {
      await seeAs(live, whose)
      onOpenChange(false)
    } catch (error) {
      toast({ type: 'error', title: error instanceof Error ? error.message : String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="ws-as-pick">
        <DialogTitle><Eye aria-hidden="true" />{t.title}</DialogTitle>
        <p className="ws-as-pick-line">{t.line}</p>
        <label className="ws-as-pick-find">
          <Search aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} />
        </label>
        <div className="ws-as-pick-list">
          {shownRoles.length ? (
            <section>
              <h3>{t.roles}</h3>
              <ul>
                {shownRoles.map((one) => {
                  const active = !!as && as.role === one.id
                  return (
                    <li key={one.id}>
                      <button type="button" disabled={busy} data-active={active || undefined} onClick={() => void pick({ role: one.id })}>
                        <span className="ws-as-pick-ico"><Glyph icon={one.icon} size={18} /></span>
                        <span><b>{one.name}</b></span>
                        {active ? <em><Check aria-hidden="true" />{t.active}</em> : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          {shownStaff.length ? (
            <section>
              <h3>{t.people}</h3>
              <ul>
                {shownStaff.map((one) => {
                  const active = !!as && as.person === one.id
                  const names = (one.roles ?? []).map((id) => roleName.get(id)).filter(Boolean)
                  const sub = names.length > 1 ? `${t.multi.replace('{n}', String(names.length))} · ${names.join(', ')}` : names[0] ?? one.role
                  return (
                    <li key={one.id}>
                      <button type="button" disabled={busy} data-active={active || undefined} onClick={() => void pick({ person: one.id })}>
                        <Face name={one.name} src={one.photo} size={28} />
                        <span><b>{one.name}</b>{sub ? <small>{sub}</small> : null}</span>
                        {active ? <em><Check aria-hidden="true" />{t.active}</em> : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          {!shownRoles.length && !shownStaff.length ? <p className="ws-as-pick-none">{t.none}</p> : null}
        </div>
        {as ? (
          <footer className="ws-as-pick-foot">
            <button type="button" disabled={busy} onClick={() => { onOpenChange(false); void backToMe() }}>
              <ArrowLeft aria-hidden="true" />{t.back}
            </button>
          </footer>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
