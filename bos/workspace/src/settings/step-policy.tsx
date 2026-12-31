// origin: siso build. Owner policy for the second sign-in step: off, everybody, or chosen roles.
import { useAll, useBox, useHouse } from '../base/box.ts'
import { needsStep } from '../base/line.ts'
import type { House } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { useOwnWay } from './use-way.ts'
import './ways.css'

const useT = words(
  { title: 'Second step when signing in', line: 'Ask for a code from an authenticator app. Keys for agents and apps stay as they are.', off: 'Optional', all: 'Everybody', some: 'Some roles', owner: 'Owners', member: 'Members', guest: 'Guests', count: '{n} people asked to use it', pick: 'Pick at least one role.', mine: 'Turn on your own second step first.', go: 'Do it now' },
  { title: 'Bước hai khi đăng nhập', line: 'Yêu cầu mã từ ứng dụng xác thực. Khoá cho trợ lý và ứng dụng vẫn giữ nguyên.', off: 'Không bắt buộc', all: 'Mọi người', some: 'Một số vai trò', owner: 'Chủ', member: 'Thành viên', guest: 'Khách', count: '{n} người phải dùng bước hai', pick: 'Hãy chọn ít nhất một vai trò.', mine: 'Hãy bật bước hai của chính bạn trước.', go: 'Bật ngay' },
)
const ACCESS = ['owner', 'member', 'guest'] as const

export function StepPolicy() {
  const box = useBox(), house = useHouse(), roles = useAll('role'), people = useAll('person'), t = useT(), { way } = useOwnWay()
  // Whoever asks it of others has it already. A made-up business asks nobody.
  const may = !box.source.way || !!way?.step
  const rule = house.twoStep, mode = !rule ? 'off' : rule === 'all' ? 'all' : 'some', picked = rule && rule !== 'all' ? rule.roles : []
  const set = (twoStep: House['twoStep']) => box.patch('house', 'house', { twoStep })
  const toggle = (id: string) => set({ roles: picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id] })
  const asked = people.filter((one) => needsStep(house, one)).length
  const choices = [...ACCESS.map((id) => ({ id, name: t[id] })), ...roles.map((one) => ({ id: one.id, name: one.name }))]
  return (
    <div className="ws-step-policy">
      <div className="ws-setting ws-set-row">
        <span><span>{t.title}<small>{rule ? (asked ? t.count.replace('{n}', String(asked)) : t.pick) : may ? t.line : <>{t.mine} <a href={to('settings', 'here')}>{t.go}</a></>}</small></span></span>
        <div className="ws-two" role="group" aria-label={t.title}>
          <button type="button" disabled={!may && mode === 'off'} aria-pressed={mode === 'off'} onClick={() => set(undefined)}>{t.off}</button>
          <button type="button" disabled={!may} aria-pressed={mode === 'all'} onClick={() => set('all')}>{t.all}</button>
          <button type="button" disabled={!may} aria-pressed={mode === 'some'} onClick={() => set({ roles: picked.length ? picked : ['owner'] })}>{t.some}</button>
        </div>
      </div>
      {mode === 'some' ? (
        <div className="ws-step-roles" role="group" aria-label={t.some}>
          {choices.map((one) => <button key={one.id} type="button" aria-pressed={picked.includes(one.id)} onClick={() => toggle(one.id)}>{one.name}</button>)}
        </div>
      ) : null}
    </div>
  )
}
