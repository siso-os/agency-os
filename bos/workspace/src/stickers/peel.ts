// origin: siso build. Work in fold coordinates. Positive x points along the pull.
// Reflect the lifted part across x = crease and light the paper along that normal.
import { clamp, tilt } from './rules.ts'

export function lift(button: HTMLButtonElement, start: PointerEvent, drop: (message: HTMLElement, x:number, y:number, angle:number) => void, outside?: () => void) {
  const img = button.querySelector('img')!, rect = img.getBoundingClientRect()
  if (!img.complete || !img.naturalWidth) return () => true
  const room = button.closest('.ws-room')!
  const size = button.offsetWidth
  const canvas = document.createElement('canvas'), back = document.createElement('canvas')
  canvas.width = canvas.height = back.width = back.height = 480
  const face = canvas.getContext('2d')!, paper = back.getContext('2d')!
  canvas.style.cssText = 'position:fixed;z-index:9999;width:240px;height:240px;pointer-events:none;left:0;top:0;filter:drop-shadow(0 6px 4px #281a1738)'
  canvas.ariaHidden = 'true'
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches
  let carried = false, moved = false, frame = 0, target: HTMLElement | null = null, free = false
  const draw = (event:PointerEvent) => {
    if (!button.isConnected) return clear()
    const x = event.clientX, y = event.clientY, dx = x-start.clientX, dy = y-start.clientY
    const length = Math.hypot(dx,dy), direction = Math.atan2(dy,dx)
    if (reduce || length>=size*1.25) free=true
    const progress = free ? 1 : clamp(length/(size*1.25),0,1)
    const release = clamp((progress-.61)/.39,0,1)
    const lift = release*release*(3-2*release)
    const scale = (size+(84-size)*lift) / Math.max(img.naturalWidth,img.naturalHeight)
    const w = img.naturalWidth*scale, h = img.naturalHeight*scale
    const cx = rect.left+rect.width/2, cy = rect.top+rect.height/2
    canvas.style.transform = `translate3d(${cx+(x-cx)*lift-120}px,${cy+(y-cy)*lift-120}px,0)`
    const angle = tilt(dx,dy)*Math.PI/180
    const next = document.elementFromPoint(x,y)?.closest<HTMLElement>('.ws-msg') ?? null
    target = next && room.contains(next) ? next : null
    // The whole sheet is off now. Only the compositor moves the paper from here.
    if (free) {
      canvas.style.transform += ' rotate('+angle+'rad)'
      if (carried) return
      carried = true
      face.resetTransform()
      face.clearRect(0,0,480,480)
      face.setTransform(2,0,0,2,240,240)
      face.drawImage(img,-w/2,-h/2,w,h)
      return
    }
    const crease = size*(Math.min(progress,.61)*.91-.44)
    const turn = Math.cos(lift*Math.PI)
    const spin = parseFloat(button.style.rotate)*Math.PI/180
    for (const c of [face,paper]) {
      c.resetTransform()
      c.clearRect(0,0,480,480)
      c.setTransform(2,0,0,2,240,240)
      c.rotate(direction)
    }
    face.save()
    if (turn > 0) {
      face.beginPath()
      face.rect(crease+lift*size,-120,140,240)
      face.clip()
    }
    if (turn <= 0) {
      face.translate(crease*(1-lift),0)
      face.scale(Math.max(0,-turn),1)
    }
    face.rotate(-direction+spin*(1-lift)+angle*lift)
    face.drawImage(img,-w/2,-h/2,w,h)
    face.restore()
    if (turn > 0) {
      paper.save()
      paper.beginPath()
      paper.rect(crease*(1-lift),-120,140,240)
      paper.clip()
      paper.translate(crease*(1-lift),0)
      paper.scale(-turn,1)
      paper.translate(-crease,0)
      paper.rotate(-direction+spin)
      paper.drawImage(img,-w/2,-h/2,w,h)
      paper.restore()
      paper.globalCompositeOperation = 'source-in'
      const light = paper.createLinearGradient(crease,0,crease+size*.6,0)
      light.addColorStop(0,'#aa9c8d')
      light.addColorStop(.1,'#eee8df')
      light.addColorStop(.26,'#fffefa')
      light.addColorStop(1,'#dad2c6')
      paper.fillStyle = light
      paper.fillRect(-120,-120,240,240)
      paper.globalCompositeOperation = 'source-over'
      face.resetTransform()
      face.shadowColor = '#29180cb0'
      face.shadowBlur = 11
      face.shadowOffsetY = 7
      face.drawImage(back,0,0)
      face.shadowColor = 'transparent'
    }
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return
    if (!moved) {
      if (Math.hypot(event.clientX-start.clientX,event.clientY-start.clientY)<5) return
      moved = true
      button.dataset.lift = ''
      room.setAttribute('data-peeling','')
      document.body.append(canvas)
    }
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => draw(event))
  }
  function lost(event:PointerEvent) {
    if (event.pointerId===start.pointerId) clear()
  }
  function clear() {
    cancelAnimationFrame(frame)
    canvas.remove()
    delete button.dataset.lift
    room.removeAttribute('data-peeling')
    window.removeEventListener('blur',clear)
    button.removeEventListener('pointermove',move)
    button.removeEventListener('pointerup',end)
    document.removeEventListener('lostpointercapture',lost,true)
  }
  function end(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return
    if (moved) {
      draw(event)
      if (target) drop(target,event.clientX,event.clientY,tilt(event.clientX-start.clientX,event.clientY-start.clientY))
      else outside?.()
    }
    clear()
  }
  window.addEventListener('blur',clear)
  button.setPointerCapture(start.pointerId)
  button.addEventListener('pointermove',move)
  button.addEventListener('pointerup',end)
  document.addEventListener('lostpointercapture',lost,true)
  return () => moved
}
