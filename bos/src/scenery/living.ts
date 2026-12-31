// origin: own build. One flat picture and its depth, seen from where the pointer is: near paper moves, far paper stays, light falls on
// the edges and the lamp behind breathes. Fetched when somebody first looks at a card. Two canvases serve the whole page.
const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}'
const FRAG = `precision highp float;varying vec2 v;uniform sampler2D p,d;uniform vec2 e,px;uniform float t,on,w;
float D(vec2 q){return texture2D(d,q).r;}
void main(){
  vec2 u=(v-.5)*(1.-.04*on)+.5,q=u;float h=1.;
  for(int i=0;i<36;i++){h=1.-float(i)/35.;q=u-e*(h-.45)*.046;if(D(q)>=h)break;}
  for(int i=0;i<4;i++){float n=h+.0286*exp2(-float(i)-1.);vec2 w=u-e*(n-.45)*.046;if(D(w)>=n){h=n;q=w;}}
  q=clamp(q,.002,.998);vec3 c=texture2D(p,q).rgb;float z=D(q);
  vec2 g=vec2(D(q+vec2(px.x,0.))-D(q-vec2(px.x,0.)),D(q+vec2(0.,px.y))-D(q-vec2(0.,px.y)));
  vec2 l=normalize(vec2(e.x,e.y-.55));float s=0.;
  for(int i=1;i<6;i++){float k=float(i);s+=smoothstep(.05,.3,D(q+l*px*k*2.6*w)-z-k*.012);}
  float warm=smoothstep(.45,.85,dot(c,vec3(.3,.59,.11)))*smoothstep(.04,.2,c.r-c.b);
  c*=1.+on*w*(clamp(dot(g,-l),-.14,.2)*1.15-s*.055);
  c+=on*w*w*warm*vec3(.17,.105,.03)*(.5+.3*sin(t*1.7)+.2*sin(t*4.1+1.3));
  gl_FragColor=vec4(c,1.);}`

interface Easel { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; at: (name: string) => WebGLUniformLocation | null; stop?: () => void; since: number }
const easels: Easel[] = [], MOST = 2

/** A browser with no graphics card draws this on the processor: hot, and laid on the page with black gaps. There the picture stays still. */
export const handDrawn = (card: string) => /swiftshader|llvmpipe|softpipe|basic render|software/i.test(card)
function cardOf(gl: WebGLRenderingContext): string {
  const names = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}
let still = false

function easel(): Easel | undefined {
  if (still) return undefined
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { antialias: false, alpha: false }), made = gl?.createProgram()
  if (!gl || !made || (still = handDrawn(cardOf(gl)))) return undefined
  canvas.setAttribute('aria-hidden', 'true')
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const part = gl.createShader(type)
    if (!part) return undefined
    gl.shaderSource(part, source); gl.compileShader(part); gl.attachShader(made, part)
  }
  gl.linkProgram(made)
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return undefined
  gl.useProgram(made); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(made, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(made, name)
  for (const n of [0, 1]) {
    gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(at(n ? 'd' : 'p'), n)
    for (const [what, how] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, what, how)
  }
  return { canvas, gl, at, since: 0 }
}
/** A free one, a new one while there may be more, or the one that was taken longest ago. */
function take(): Easel | undefined {
  for (const [n, one] of easels.entries()) if (one.gl.isContextLost()) { one.stop?.(); easels.splice(n, 1) }
  const free = easels.find((one) => !one.stop)
  if (free) return free
  if (easels.length < MOST) { const made = easel(); if (made) easels.push(made); return made }
  const oldest = easels.reduce((one, next) => (next.since < one.since ? next : one)); oldest.stop?.()
  return oldest
}
const load = (src: string) => new Promise<HTMLImageElement>((yes, no) => { const one = new Image(); one.onload = () => yes(one); one.onerror = no; one.src = src })

/** Wakes one picture inside `host`. With `sway` it moves by itself until a pointer comes. `deep`: how far its layers part, 1 for a card in the hand, less for a scene as wide as the page. What it gives back lets it settle again. */
export function wake(host: HTMLElement, scene: string, depth: string, sway = false, deep = 1): () => void {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true) return () => {}
  let on = 0, x = 0, y = 0, toX = 0, toY = 0, start = 0, last = 0, frame = 0, own = sway, leaving = false, over = false, mine: Easel | undefined
  const move = (e: PointerEvent) => { const r = host.getBoundingClientRect(); toX = ((e.clientX - r.left) / r.width - .5) * 2; toY = ((e.clientY - r.top) / r.height - .5) * 2; own = false }
  const out = () => { own = sway }
  const end = () => { if (over) return; over = true; cancelAnimationFrame(frame); host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', out); if (mine) { mine.canvas.remove(); delete mine.stop } }
  host.addEventListener('pointermove', move); host.addEventListener('pointerleave', out)
  void Promise.all([load(scene), load(depth)]).then((pictures) => {
    if (over || leaving || !host.clientWidth) return end()
    const it = take()
    if (!it) return end()
    mine = it; it.stop = end; it.since = performance.now()
    const { gl, canvas, at } = it, much = Math.min(devicePixelRatio || 1, 2, Math.max(1, pictures[0].naturalWidth * 1.25 / host.clientWidth)) // Finer than the picture itself is only heat.
    canvas.width = Math.round(host.clientWidth * much); canvas.height = Math.round(host.clientHeight * much); gl.viewport(0, 0, canvas.width, canvas.height)
    for (const [n, one] of pictures.entries()) { gl.activeTexture(gl.TEXTURE0 + n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, one) }
    gl.uniform2f(at('px'), 1.6 / pictures[1].width, 1.6 / pictures[1].height)
    gl.uniform1f(at('w'), deep)
    const eye = at('e'), time = at('t'), much_ = at('on')
    const draw = (now: number) => {
      start ||= now
      const k = 1 - Math.exp(-Math.min(.05, (now - (last || now)) / 1000) * 9), sec = (now - start) / 1000
      last = now
      if (own) { toX = Math.sin(sec * .9) * .8; toY = Math.cos(sec * .7) * .5 }
      x += ((leaving ? 0 : toX) - x) * k; y += ((leaving ? 0 : toY) - y) * k; on += ((leaving ? 0 : 1) - on) * k
      gl.uniform2f(eye, x * deep, y * deep); gl.uniform1f(time, sec); gl.uniform1f(much_, on); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      if (!canvas.isConnected) host.append(canvas)
      if (leaving && on < .02) end(); else frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
  }, end)
  return () => { leaving = true; host.removeEventListener('pointermove', move); if (!mine) end() }
}
