// origin: siso build. Positions travel as fractions of a message, independent of the sender's screen.
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
export function tilt(x: number, y: number) {
  const lean = Math.round(17 * x / Math.max(1, Math.hypot(x, y)))
  return lean < 0 ? Math.min(-5, lean) : Math.max(5, lean)
}
export function placement(id: string, x: number, y: number, angle: number) {
  return ['paper', encodeURIComponent(id), Math.round(clamp(x,0,1)*100), Math.round(clamp(y,0,1)*100), angle].join('/')
}
export function readPlacement(key: string) {
  const match = /^paper\/([^/]{1,350})\/(\d{1,3})\/(\d{1,3})\/(-?\d{1,2})$/.exec(key)
  if (!match || +match[2]! > 100 || +match[3]! > 100 || Math.abs(+match[4]!) > 17) return
  try { return { id: decodeURIComponent(match[1]!), x: Number(match[2]), y: Number(match[3]), angle: Number(match[4]) } } catch { return }
}

/** Nearest centre that clears the actual lines of type on this reader's screen. */
export function clearOfWords(x:number,y:number,width:number,height:number,lines:{left:number,right:number,top:number,bottom:number}[]) {
  const across = (v:number)=>clamp(v,42,width-42)
  const down = (v:number)=>clamp(v,Math.min(30,height/2),Math.max(height-30,height/2))
  const near = (a:number,b:number)=>Math.hypot(a-x,b-y)
  const fits = (a:number,b:number)=>!lines.some(l=>a>l.left-39 && a<l.right+39 && b>l.top-39 && b<l.bottom+39)
  const a = across(x), b = down(y)
  if (fits(a,b)) return {x:a,y:b}
  let best: {x:number,y:number}|undefined, distance = Infinity
  const check = (u:number,v:number)=>{
    const next = near(u,v)
    if (next<distance && fits(u,v)) { best={x:u,y:v}; distance=next }
  }
  for (const line of lines) {
    for (const u of [across(line.left-39),across(line.right+39),a]) {
      check(u,b)
      check(u,down(line.top-39))
      check(u,down(line.bottom+39))
    }
  }
  return best
}

/** Re-read the current list before removal or undo. Other people's matching stickers stay. */
export function ownPlacement(current:Record<string,string[]>,me:string,remove?:string,add?:string) {
  const marks = {...current}
  if (remove) {
    const remaining = (marks[remove]??[]).filter(id=>id!==me)
    if (remaining.length) marks[remove] = remaining
    else delete marks[remove]
  }
  if (add) marks[add] = [...new Set([...(marks[add]??[]),me])]
  return marks
}
