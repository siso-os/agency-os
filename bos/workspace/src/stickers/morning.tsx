// uihub: agency-chat-stickers
import { useEffect, useState } from 'react'
import { useHouse } from '../base/box.ts'
import { skyOf } from '../base/sky/hour.ts'
import { worldOf } from '../base/sky/worlds.ts'
import { mixOf } from '../base/sky/plates.ts'

const seen = new Set<string>()
export function Morning({id}:{id:string}) {
  const {zone,ground} = useHouse()
  const [sky] = useState(()=>{
    if (seen.has(id)) return
    const today = skyOf(Date.now(),zone)
    const dawn = today.rise ?? today.noon-6*3600000
    const first = skyOf(dawn,zone), world = worldOf(ground)
    const picture = world.links[mixOf(first,dawn).near]
    return { picture, land:world.links.land, ridge:world.ridge, bearing:first.sun.bearing }
  })
  useEffect(()=>{seen.add(id)},[id])
  if (!sky) return null
  return <span aria-hidden="true" className="st-morning" style={{backgroundImage:'url('+sky.picture+')'}}>
    <i style={{left:(30+sky.bearing*.17)+'%',top:sky.ridge*100+'%'}}/>
    <span style={{backgroundImage:'inherit',maskImage:'url('+sky.land+')'}}/>
  </span>
}
