// origin: siso build. Settings page for arranging departments: ready lists, desktop drag-and-drop, phone up/down buttons, and a drawer editor.
import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { DeptRoom } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { TONE, TONES } from '../base/glyph.tsx'
import { Marked } from '../base/marked.tsx'
import { newId, type Department, type DeptCard, type Tone } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import type { Module } from '../modules.tsx'
import { teamsOf } from '../base/teams.ts'
import {
  DEPT_CARDS,
  DEPT_MARKS,
  DEPT_ROOM_IDS,
  moveItem,
  presetDrafts,
  sortedDepts,
  type PresetId,
} from './engine.ts'
import { asRoomId } from './stats.ts'
import { useDeptT } from './words.ts'
import './departments.css'

export default function DepartmentsSettings({ modules }: { modules: Module[] }) {
  const box = useBox()
  const house = useHouse()
  const t = useDeptT()
  const { toast } = useToast()
  const all = sortedDepts(useAll('department'))
  const [editing, setEditing] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)

  const commitOrder = (next: Department[]) => {
    box.together(() => {
      next.forEach((dept, index) => {
        if (dept.order !== index + 1) box.patch('department', dept.id, { order: index + 1, at: Date.now() })
      })
    })
  }

  const moveBy = (from: number, to: number) => commitOrder(moveItem(all, from, to))

  const applyPreset = (preset: PresetId) => {
    const drafts = presetDrafts(preset, house.lang)
    const existing = new Set(all.map((d) => d.name.trim().toLowerCase()))
    const added = drafts.filter((d) => !existing.has(d.name.trim().toLowerCase()))
    if (!added.length) {
      toast({ type: 'info', title: t.presetAlready })
      return
    }
    box.together(() => {
      added.forEach((draft, i) => {
        const id = all.some((d) => d.id === draft.id) ? newId() : draft.id
        box.put('department', {
          id,
          name: draft.name,
          line: draft.line,
          mark: draft.mark,
          tone: draft.tone,
          teams: draft.teams,
          people: [],
          menu: draft.menu,
          home: draft.home,
          room: draft.room,
          order: all.length + i + 1,
          by: box.me,
          at: Date.now(),
        })
      })
    })
    toast({ type: 'success', title: t.addedPreset.replace('{n}', String(added.length)) })
  }

  const addCustom = () => {
    const created = box.put('department', {
      id: newId(),
      name: t.addOwn,
      line: '',
      mark: 'home',
      tone: 'action',
      teams: [],
      people: [],
      menu: [{ id: 'talk' }, { id: 'docs' }],
      home: [...DEPT_CARDS],
      room: 'sales',
      order: all.length + 1,
      by: box.me,
      at: Date.now(),
    })
    setEditing(created.id)
  }

  const active = all.find((one) => one.id === editing)

  return (
    <div className="dp-set">
      <p className="dp-set-note">{t.wallNote}</p>

      <section className="dp-presets">
        <h3>{t.presets}</h3>
        <div className="dp-preset-row">
          <button type="button" className="dp-preset-btn" onClick={() => applyPreset('agency')}>
            <b>{t.presetAgency}</b>
            <small>{t.presetAgencyLine}</small>
          </button>
          <button type="button" className="dp-preset-btn" onClick={() => applyPreset('shop')}>
            <b>{t.presetShop}</b>
            <small>{t.presetShopLine}</small>
          </button>
          <button type="button" className="dp-preset-btn" onClick={() => applyPreset('workshop')}>
            <b>{t.presetWorkshop}</b>
            <small>{t.presetWorkshopLine}</small>
          </button>
        </div>
      </section>

      <section>
        <div className="dp-section-head">
          <h3 className="dp-set-subhead">{t.departments}</h3>
          <Button size="sm" onClick={addCustom}><Plus size={16} aria-hidden="true" />{t.addOwn}</Button>
        </div>
        {all.length ? (
          <ul className="dp-set-list">
            {all.map((dept, index) => (
              <li
                key={dept.id}
                className="dp-set-row"
                draggable
                data-dragging={dragId === dept.id || undefined}
                onDragStart={(event) => { event.dataTransfer.setData('text/plain', dept.id); event.dataTransfer.effectAllowed = 'move'; setDragId(dept.id) }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  const from = all.findIndex((one) => one.id === dragId)
                  if (from >= 0 && from !== index) moveBy(from, index)
                  setDragId(null)
                }}
              >
                <span className="dp-drag-grip" aria-hidden="true"><GripVertical size={18} /></span>
                <span className="dp-row-mark" style={TONE[dept.tone]} aria-hidden="true">
                  <Marked id={dept.mark} icon={<Layers size={20} />} size={20} />
                </span>
                <div className="dp-row-text">
                  <b>{dept.name}</b>
                  <small>{dept.line || dept.teams.join(', ') || t.noItems}</small>
                </div>
                <div className="dp-set-actions">
                  <button
                    type="button"
                    className="dp-move-btn"
                    aria-label={`${t.up}: ${dept.name}`}
                    disabled={index === 0}
                    onClick={() => moveBy(index, index - 1)}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="dp-move-btn"
                    aria-label={`${t.down}: ${dept.name}`}
                    disabled={index === all.length - 1}
                    onClick={() => moveBy(index, index + 1)}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(dept.id)}>
                    <Pencil size={14} aria-hidden="true" />{t.edit}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="dp-empty-line">{t.emptyLine}</p>}
      </section>

      <Opened open={!!active} onClose={() => setEditing(null)} title={active?.name ?? t.department}>
        {active ? <DeptEditor dept={active} modules={modules} onClose={() => setEditing(null)} /> : null}
      </Opened>
    </div>
  )
}

function DeptEditor({ dept, modules, onClose }: { dept: Department; modules: Module[]; onClose: () => void }) {
  const box = useBox()
  const t = useDeptT()
  const people = useAll('person').filter((one) => !one.left)
  const teams = teamsOf({ all: box.all.bind(box), one: box.one.bind(box) })
  const goals = useAll('goal')
  const cards = useAll('card')
  const set = (part: Partial<Department>) => box.patch('department', dept.id, { ...part, at: Date.now() })
  const selectableMods = modules.filter((one) => !one.aside && one.id !== 'company' && one.id !== 'home')

  const toneNames: Record<Tone, string> = {
    neutral: t.toneNeutral,
    action: t.toneAction,
    info: t.toneInfo,
    ok: t.toneOk,
    warn: t.toneWarn,
    crit: t.toneCrit,
  }
  const cardNames: Record<DeptCard, string> = {
    figure: t.cardFigure,
    on: t.cardOn,
    asks: t.cardAsks,
    late: t.cardLate,
    goals: t.cardGoals,
    wins: t.cardWins,
  }

  const toggleIn = (list: string[], id: string) =>
    list.includes(id) ? list.filter((one) => one !== id) : [...list, id]

  return (
    <div className="dp-edit">
      <div className="dp-field">
        <label htmlFor="dp-name">{t.name}</label>
        <input id="dp-name" className="ws-box" value={dept.name} placeholder={t.deptNamePlaceholder} onChange={(e) => set({ name: e.target.value })} />
      </div>

      <div className="dp-field">
        <label htmlFor="dp-line">{t.line}</label>
        <input id="dp-line" className="ws-box" value={dept.line ?? ''} placeholder={t.deptLinePlaceholder} onChange={(e) => set({ line: e.target.value })} />
      </div>

      <div className="dp-field">
        <span>{t.tone}</span>
        <div className="dp-tone-row" role="group" aria-label={t.tone}>
          {TONES.map((tone) => (
            <button
              key={tone}
              type="button"
              className="dp-tone-dot"
              style={TONE[tone]}
              aria-pressed={dept.tone === tone}
              onClick={() => set({ tone })}
            >
              <i aria-hidden="true" />
              {toneNames[tone]}
            </button>
          ))}
        </div>
      </div>

      <div className="dp-field">
        <span>{t.mark}</span>
        <div className="dp-pick-grid" role="group" aria-label={t.mark}>
          {DEPT_MARKS.map((mark) => (
            <button
              key={mark}
              type="button"
              className="dp-chip"
              aria-pressed={dept.mark === mark}
              aria-label={mark}
              onClick={() => set({ mark })}
            >
              <Marked id={mark} icon={<Layers size={16} />} size={18} />
            </button>
          ))}
        </div>
      </div>

      <div className="dp-field">
        <label htmlFor="dp-room">{t.room}</label>
        <Select id="dp-room" className="ws-box" value={dept.room} onChange={(e) => set({ room: e.target.value })}>
          {DEPT_ROOM_IDS.map((roomId) => <option key={roomId} value={roomId}>{roomId}</option>)}
        </Select>
        <div className="dp-room-preview" aria-hidden="true">
          <DeptRoom room={asRoomId(dept.room)} people={2} state="busy" />
        </div>
      </div>

      <div className="dp-field">
        <label htmlFor="dp-head">{t.head}</label>
        <Select id="dp-head" className="ws-box" value={dept.head ?? ''} onChange={(e) => set({ head: e.target.value || undefined })}>
          <option value="">{t.noHead}</option>
          {people.filter((p) => !p.agent).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </div>

      <div className="dp-field">
        <label htmlFor="dp-figure">{t.leadFigure}</label>
        <Select id="dp-figure" className="ws-box" value={dept.figure ?? ''} onChange={(e) => set({ figure: e.target.value || undefined })}>
          <option value="">{t.autoFigure}</option>
          {goals.map((g) => <option key={`goal:${g.id}`} value={`goal:${g.id}`}>{g.name}</option>)}
          {cards.filter((c) => !c.goal && c.name).map((c) => <option key={`card:${c.id}`} value={`card:${c.id}`}>{c.name}</option>)}
        </Select>
      </div>

      {teams.length ? (
        <div className="dp-field">
          <span>{t.teams}</span>
          <div className="dp-pick-grid">
            {teams.map((team) => (
              <button
                key={team.id}
                type="button"
                className="dp-chip"
                aria-pressed={dept.teams.includes(team.name)}
                onClick={() => set({ teams: toggleIn(dept.teams, team.name) })}
              >
                {team.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="dp-field">
        <span>{t.people}</span>
        <div className="dp-pick-grid">
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              className="dp-chip"
              aria-pressed={dept.people.includes(person.id)}
              onClick={() => set({ people: toggleIn(dept.people, person.id) })}
            >
              {person.name}{person.agent ? ` (${t.agent})` : ''}
            </button>
          ))}
        </div>
      </div>

      <div className="dp-field">
        <span>{t.menu}</span>
        <small>{t.menuLine}</small>
        <ul className="dp-menu-list">
          {dept.menu.map((entry, idx) => {
            const mod = modules.find((one) => one.id === entry.id)
            return (
              <li key={entry.id} className="dp-menu-item">
                <b>{mod?.label ?? entry.id}</b>
                <input
                  className="ws-box"
                  placeholder={t.menuLabel}
                  aria-label={`${mod?.label ?? entry.id} ${t.menuLabel}`}
                  value={entry.label ?? ''}
                  onChange={(e) => set({
                    menu: dept.menu.map((one, n) => (n === idx ? { ...one, label: e.target.value || undefined } : one)),
                  })}
                />
                <button type="button" className="dp-move-btn" disabled={idx === 0} aria-label={t.up} onClick={() => set({ menu: moveItem(dept.menu, idx, idx - 1) })}>
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
                <button type="button" className="dp-move-btn" disabled={idx === dept.menu.length - 1} aria-label={t.down} onClick={() => set({ menu: moveItem(dept.menu, idx, idx + 1) })}>
                  <ArrowDown size={16} aria-hidden="true" />
                </button>
                <button type="button" className="dp-move-btn" aria-label={t.drop} onClick={() => set({ menu: dept.menu.filter((_, n) => n !== idx) })}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
        <div className="dp-pick-grid">
          {selectableMods.filter((m) => !dept.menu.some((e) => e.id === m.id)).map((mod) => (
            <button
              key={mod.id}
              type="button"
              className="dp-chip"
              aria-pressed={false}
              onClick={() => set({ menu: [...dept.menu, { id: mod.id }] })}
            >
              <Plus size={14} aria-hidden="true" />{mod.label}
            </button>
          ))}
        </div>
      </div>

      <div className="dp-field">
        <span>{t.homeCards}</span>
        {DEPT_CARDS.map((card) => (
          <Switch
            key={card}
            checked={dept.home.includes(card)}
            label={cardNames[card]}
            onCheckedChange={(on: boolean) => set({
              home: on ? [...new Set([...dept.home, card])] : dept.home.filter((c) => c !== card),
            })}
          />
        ))}
      </div>

      <footer className="dp-edit-foot">
        <button
          type="button"
          className="ws-quiet"
          onClick={() => {
            box.drop('department', dept.id)
            onClose()
          }}
        >
          <Trash2 size={16} aria-hidden="true" />{t.drop}
        </button>
        <Button onClick={onClose}>{t.done}</Button>
      </footer>
    </div>
  )
}
