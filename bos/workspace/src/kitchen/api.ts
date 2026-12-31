// origin: siso build. Position is in thousandths of the usable cork, independent of screen size.
export type Point = { x:number; y:number }
export type Pin = Point & { id:string; by:string; at:number; pushed:number; kind:'note'|'photo'|'sticker'; body:string }
export const life = 14*86400000
export const age = (pin:Pin, now:number) => pin.kind==='note' ? Math.max(0,(now-pin.pushed)/life) : 0
export const canRemove = (pin:Pin, id:string, owner:boolean) => pin.by===id || owner
export const bound = (n:number) => Math.min(1000,Math.max(0,Math.round(n)))
export function position(x:number,y:number):Point { return {x:bound(x),y:bound(y)} }
export function freePlace(items:Pin[]) {
  const choices = [ [280,330],[740,580],[690,110],[100,860],[460,910],[950,950],[20,60],[970,280],[460,40] ]
  const points = choices.map(([x,y])=>position(x!,y!))
  const space = (p:Point)=>items.reduce((d,item)=>Math.min(d,Math.hypot(item.x-p.x,(item.y-p.y)*.64)),Infinity)
  return points.sort((a,b)=>space(b)-space(a))[0]!
}
export function valid(pin:Pin, now:number) {
  return Number.isSafeInteger(pin.at) && Number.isSafeInteger(pin.pushed) && pin.at>0 && pin.pushed>=pin.at && pin.pushed<=now+300000
    && pin.x===bound(pin.x) && pin.y===bound(pin.y) && typeof pin.body==='string'
    && (pin.kind==='note' ? !!pin.body.trim() && pin.body.length<=96 :
        pin.kind==='photo' ? /^kept:[a-z0-9]{12}$/.test(pin.body) :
        pin.kind==='sticker' && /^(squirrel|otter|fox|badger|mouse|hedgehog)$/.test(pin.body))
}
export function allowed(was:Pin|null, now:Pin|null, me:string, owner:boolean, time:number) {
  if (!now) return !!was && canRemove(was,me,owner)
  if (!valid(now,time)) return false
  if (!was) return me===now.by && now.pushed===now.at
  return was.by===now.by && was.id===now.id && was.at===now.at && was.kind===now.kind && was.body===now.body &&
    (now.pushed===was.pushed || (was.kind==='note' && now.pushed>was.pushed && age(was,time)<1))
}
