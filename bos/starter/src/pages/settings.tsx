// origin: siso build. This person's screen and the business's rules: the look, their own background, what they are told about, who may do what.
import { useState } from 'react'
import { Bell, Image, Palette, ShieldCheck } from 'lucide-react'
import { Appearance, BackdropPicker, RolesMatrix, SettingsPage, shrinkPicture, useFramePrefs, wearLook, wearMode, type RoleGrants } from '@siso-blocks/bos'
import { useDesk } from '../desk.tsx'
import { Panel } from './bits.tsx'

export function Settings() {
  const desk = useDesk(), { b, t, me } = desk, [prefs, change] = useFramePrefs(b.id), [told, setTold] = useState({ mail: true, sound: false })
  const roles = [...new Set(b.people.map((one) => one.role))].slice(0, 5), can = b.lang === 'vi' ? ['Xem', 'Thêm và sửa', 'Duyệt', 'Xem tiền', 'Mời người'] : ['See', 'Add and change', 'Say yes', 'See money', 'Invite people']
  const grants: RoleGrants = Object.fromEntries(roles.map((role, r) => [role, Object.fromEntries(can.map((_, i) => [`a${i}`, r === 0 || i < 4 - r]))]))
  return <Panel bare><SettingsPage title={t.settings} defaultActiveId="look" sections={[
    { id: 'look', group: t.you, title: t.look, note: t.lookNote, icon: <Palette />, keywords: ['dark', 'light', 'colour', 'tối', 'màu'], node: <Appearance mode={prefs.mode ?? 'system'} onMode={(mode) => { change({ mode }); wearMode(mode) }} side={prefs.side ?? 'deep'} onSide={(side) => change({ side })} shut={prefs.shut ?? 'icons'} onShut={(shut) => change({ shut })}
      look={prefs.look ?? b.look} onLook={(look) => { change({ look: look === b.look ? undefined : look }); wearLook(look) }} /> },
    { id: 'ground', group: t.you, title: t.ground, icon: <Image />, keywords: ['picture', 'photo', 'hình', 'ảnh'], node: <BackdropPicker value={desk.picked} onChange={desk.setGround} onAuto={() => desk.setGround(null)} onUpload={(file) => shrinkPicture(file)} auto={{ trade: b.trade, look: b.look, person: me.id }} previewTitle={me.name} previewNote={b.name} /> },
    { id: 'told', group: t.you, title: t.alerts, icon: <Bell />, items: [
      { id: 'mail', label: t.byEmail, control: { kind: 'toggle', value: told.mail, onChange: (mail) => setTold({ ...told, mail }) } },
      { id: 'sound', label: t.bySound, control: { kind: 'toggle', value: told.sound, onChange: (sound) => setTold({ ...told, sound }) } },
    ] },
    { id: 'roles', group: t.business, title: t.roles, icon: <ShieldCheck />, node: <RolesMatrix roles={roles.map((name, i) => ({ id: name, name, locked: i === 0 }))} abilities={can.map((label, i) => ({ id: `a${i}`, group: b.thing.many, label }))} grants={grants} onSave={() => desk.say(t.roles)} /> },
  ]} /></Panel>
}
