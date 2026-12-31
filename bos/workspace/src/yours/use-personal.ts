// origin: workspace. The same resolution before first paint and after a live change, including a sign-in on another device.
import { useAll, useBox, useHouse, useMe, type Box } from '../base/box.ts'
import { usePhone } from '../base/turn.ts'
import { pinKey, resolve, type Choices, type Screen, type Slot } from './choices.ts'

const safeView = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('safe') === '1'
export function appearance(box: Box) {
  const house = box.one('house', 'house')!, me = box.one('person', house.me)
  const { mode, spacing } = resolve(house, me, box.all('role'), safeView())
  return { mode, spacing }
}
export function usePersonal() {
  const box = useBox(), me = useMe(), house = useHouse(), roles = useAll('role'), safe = safeView()
  const screen: Screen = usePhone() ? 'phone' : 'desk'
  const resolved = resolve(house, me, roles, safe)
  function save(personal?: Choices) {
    if (!safe) box.patch('person', me.id, { personal: personal && Object.keys(personal).length ? personal : undefined })
  }
  function change<K extends Slot>(key: K, value: NonNullable<Choices[K]>['value']) {
    if (house.keeps && key.startsWith('app.')) return
    save({ ...box.one('person', me.id)?.personal, [key]: { v: 1, value } })
  }
  function reset(...keys: string[]) {
    const next = { ...box.one('person', me.id)?.personal }
    for (const key of keys) delete next[key as Slot]
    save(keys.length ? next : undefined)
  }
  function unpin(id: string) {
    const key = pinKey(id), next = { ...box.one('person', me.id)?.personal }
    delete next[`home.view.${id}.phone`]
    delete next[`home.view.${id}.desk`]
    if (resolved.defaults[key]?.value) next[key] = { v: 1, value: false }
    else delete next[key]
    save(next)
  }
  function publish(role: string) {
    if (me.access !== 'owner' || safe) return
    // The menu of a job is set in Roles (`Role.daily`): what an owner did to their own is not handed on with the rest.
    const { 'menu.phone': _phone, 'menu.desk': _desk, ...personal } = resolved.active
    if (role) box.patch('role', role, { personal })
    else box.patch('house', 'house', { personal })
  }
  /** One of mine for everybody who has not chosen their own. Only an owner can. */
  function share<K extends Slot>(key: K) {
    const mine = resolved.active[key]
    if (me.access === 'owner' && !safe && mine) box.patch('house', 'house', { personal: { ...house.personal, [key]: mine } })
  }
  return { ...resolved, me, roles, screen, safe, locked: !!house.keeps, change, reset, unpin, publish, share }
}
