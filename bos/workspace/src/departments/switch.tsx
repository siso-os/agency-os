// origin: siso build. The business name in the top bar / sidebar opens the department lens menu (Whole company, then each department with keys 1–9).
import { useRef, useState, type ReactNode } from 'react'
import { Building2, ChevronsUpDown, Layers } from 'lucide-react'
import { useListen } from '@siso-blocks/bos'
import { TONE } from '../base/glyph.tsx'
import { Marked } from '../base/marked.tsx'
import type { Department } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { HouseName } from './house-name.tsx'
import { useDeptT } from './words.ts'
import './departments.css'

export interface DeptSwitchProps {
  houseName: string
  houseMark?: ReactNode
  depts: Department[]
  activeId: string
  canSeeCompany: boolean
  /** True when a non-owner belongs to exactly one department: plain link, no switch. */
  locked?: boolean
  onPick: (deptId: string) => void
  onNavigate?: () => void
}

export default function DeptSwitch({ houseName, houseMark, depts, activeId, canSeeCompany, locked, onPick, onNavigate }: DeptSwitchProps) {
  const t = useDeptT()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const active = depts.find((one) => one.id === activeId)

  useListen('keydown', (event) => {
    if (!open) return
    if (event.key === 'Escape') {
      setOpen(false)
      triggerRef.current?.focus()
      return
    }
    const digit = Number(event.key)
    if (Number.isInteger(digit) && digit >= 1 && digit <= 9) {
      const target = depts[digit - 1]
      if (!target) return
      event.preventDefault()
      onPick(target.id)
      setOpen(false)
      onNavigate?.()
      go('dept', target.id)
    }
    if (event.key === '0' && canSeeCompany) {
      event.preventDefault()
      onPick('')
      setOpen(false)
      onNavigate?.()
      go('company')
    }
  }, open)

  const icon = active
    ? <Marked id={active.mark} icon={<Layers aria-hidden="true" />} size={18} />
    : houseMark ?? <Building2 aria-hidden="true" />
  const label = active ? active.name : houseName

  if (locked && active) {
    return (
      <a className="dp-switch-btn" href={to('dept', active.id)} aria-label={active.name} onClick={onNavigate}>
        <span className="dp-switch-icon" aria-hidden="true">{icon}</span>
        <span className="dp-switch-label">{label}</span>
      </a>
    )
  }

  return (
    <Pop
      open={open}
      onOpen={setOpen}
      label={t.switchDept}
      align="start"
      trigger={
        <button ref={triggerRef} type="button" className="dp-switch-btn" aria-label={`${t.switchDept}: ${label}`} aria-expanded={open}>
          {active ? <><span className="dp-switch-icon" aria-hidden="true">{icon}</span><span className="dp-switch-label">{label}</span></> : <HouseName mark={icon} name={label} />}
          <ChevronsUpDown className="dp-switch-chev" aria-hidden="true" />
        </button>
      }
    >
      {(close) => (
        <div className="dp-switch-menu" role="menu" aria-label={t.switchDept}>
          <button
            type="button"
            role="menuitem"
            className="dp-switch-item"
            aria-current={!activeId || undefined}
            onClick={() => {
              onPick('')
              close()
              onNavigate?.()
              go(canSeeCompany ? 'company' : 'home')
            }}
          >
            <span className="dp-switch-item-mark" style={TONE.neutral} aria-hidden="true">
              <Building2 size={16} />
            </span>
            <span className="dp-switch-item-name">{canSeeCompany ? t.wholeCompany : houseName}</span>
            {canSeeCompany ? <span className="dp-switch-key" aria-hidden="true">0</span> : null}
          </button>
          <div className="dp-switch-sep" role="separator" />
          {depts.map((dept, index) => (
            <button
              key={dept.id}
              type="button"
              role="menuitem"
              className="dp-switch-item"
              aria-current={activeId === dept.id || undefined}
              onClick={() => {
                onPick(dept.id)
                close()
                onNavigate?.()
                go('dept', dept.id)
              }}
            >
              <span className="dp-switch-item-mark" style={TONE[dept.tone]} aria-hidden="true">
                <Marked id={dept.mark} icon={<Layers size={16} />} size={16} />
              </span>
              <span className="dp-switch-item-name">{dept.name}</span>
              {index < 9 ? <span className="dp-switch-key" aria-hidden="true">{index + 1}</span> : null}
            </button>
          ))}
        </div>
      )}
    </Pop>
  )
}
