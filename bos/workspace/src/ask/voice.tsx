// origin: siso build. Speaking, as a setting: an owner switches it off for the whole business in one place, and everybody's own switch stands under it and says so.
import { useEffect, useState } from 'react'
import { Switch } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { earsOf, type Why } from './hear.ts'
import { useAskWords } from './say.ts'
import { keepsHome, useHears } from './use-hearing.ts'

/** For the whole business; it stands among what only an owner may change. */
export function VoiceForAll() {
  const box = useBox(), t = useAskWords(), house = useHouse()
  return <div className="ws-setting ws-set-row"><span><span>{t.voice}<small>{t.voiceAll}</small></span></span><div>
    <Switch hideLabel label={t.voice} checked={house.hears !== false} onCheckedChange={(on) => box.patch('house', 'house', { hears: on ? undefined : false })} /></div></div>
}

/** For one person, on this device. Where something else decides, it says what, and cannot be moved. */
export function VoiceForMe() {
  const box = useBox(), t = useAskWords(), house = useHouse(), [mine, setMine] = useHears(), [home, setHome] = useState(false)
  useEffect(() => { let here = true; void keepsHome(box).then((yes) => { if (here) setHome(yes) }, () => undefined); return () => { here = false } }, [box])
  const why: Why | undefined = house.hears === false ? 'off' : earsOf() ? home ? 'home' : undefined : globalThis.isSecureContext === false ? 'open' : 'cannot'
  return <div className="ws-setting ws-set-row"><span><span>{t.voiceMine}<small>{why ? (why === 'off' ? t.voiceOff : t[`m_${why}`]).replace('{business}', house.name) : t.speakLine}</small></span></span><div>
    <Switch hideLabel label={t.voiceMine} disabled={!!why} checked={!why && mine === true} onCheckedChange={(on) => setMine(on ? true : undefined)} /></div></div>
}
