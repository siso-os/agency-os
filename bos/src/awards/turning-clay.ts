// origin: siso build. The clay things of a cabinet as formulas a graphics card draws, so one can be picked up and turned all the way round.
// They are the models of the studio that made the still pictures (bin/sculpt/clay.cpp), in the same light and the same clay, standing on
// a block with something cut into its front and its back. Only the one that is out is ever built.
import { BLOCK, STANDS, TOP, type TurningName } from './stands.ts'

/** The models. `put(distance, paint)`: how far the clay is from `p`, and how much of the colour lies on it. */
const MODELS: Record<TurningName, string> = {
  parcel: `p=rx(ry(p,-.18),0.); put(box(p,vec3(.62,.54,.52),.1),0.); put(box(p-vec3(0,.345,0),vec3(.65,.2,.55),.085),0.); put(box(p-vec3(0,.34,0),vec3(.138,.225,.568),.052),1.); put(box(p-vec3(0,-.16,0),vec3(.131,.38,.537),.054),.95); put(box(p-vec3(-.35,-.27,.525),vec3(.147,.088,.018),.018),.35);`,
  'star-medal': `p=rx(ry(p,.08),.1); vec3 q=p-vec3(0,-.204,.11); for(int i=0;i<2;i++){float s=i==0?-1.:1.; put(box(rz(p-vec3(.286*s,.41,-.03),-s*.469),vec3(.208,.45,.079),.073),i==1?.65:1.);} put(cyl(q,.61,.143,.079),0.); put(cyl(q-vec3(0,0,.142),.49,.045,.04),.27); put(star(q-vec3(0,0,.206)),1.);`,
  gift: `put(box(p-vec3(0,-.16,0),vec3(.69,.49,.51),.11),0.); put(box(p-vec3(0,.208,0),vec3(.728,.14,.544),.07),0.); put(box(p-vec3(0,-.14,0),vec3(.108,.519,.557),.05),1.); put(box(p-vec3(0,.305,0),vec3(.729,.062,.106),.049),.9); vec3 r=p-vec3(0,.526,0); r.x=abs(r.x); vec3 t=rz(r-vec3(.235,.052,0),-.44); t.x*=.71; put(max(cyl(t,.208,.105,.04),-cyl(t,.094,.24,.04)),1.); put(length(r-vec3(0,-.05,.02))-.154,.74);`,
  'trophy-cup': `p=ry(p,.095); vec3 h=p; h.x=abs(h.x); vec3 u=h-vec3(.49,.325,0); u.y*=.88; put(length(vec2(length(u.xy)-.291,u.z))-.071,.55); vec3 q=rx(p-vec3(0,.344,0),HALF); put(max(cyl(q,.506,.426,.315),-cyl(q-vec3(0,0,.225),.383,.405,.198)),1.); put(length(vec2(length(p.xz)-.46,p.y-.613))-.064,.91); put(cyl(rx(p-vec3(0,-.307,0),HALF),.132,.273,.052),.62); put(cyl(rx(p-vec3(0,-.51,0),HALF),.282,.1,.075),.97); put(box(p-vec3(0,-.69,0),vec3(.431,.107,.319),.06),.28); put(star((p-vec3(0,.339,.492))*1.65)/1.65,0.);`,
  flame: `p=ry(p,.135); float a=tongue(p,.172), b=tongue(rz(p-vec3(-.352,-.131,.01),-.15)*1.75,.15)/1.75; put(smin(a,b,.075),.86); put(tongue(rz(p-vec3(.01,-.365,.346),.08)*2.08,.225)/2.08,0.);`,
  'five-stars': `p=ry(p,.16); put(box(p,vec3(.914,.358,.125),.119),.16); for(int j=-2;j<=2;j++) put(star((p-vec3(.346*float(j),0,.165))*2.25)/2.25,1.); put(box(p-vec3(0,-.42,0),vec3(.5,.1,.19),.05),.96);`,
  target: `p=rx(ry(p,.105),.132); vec3 q=p-vec3(-.078,-.061,0); for(int i=0;i<4;i++){float f=float(i); put(cyl(q-vec3(0,0,.034*f),.73-.182*f,.115,.042),mod(f,2.)>.5?.95:0.);} vec3 dart=rz(q-vec3(0,0,.243),-.745); put(line(dart,vec3(0),vec3(0,1.094,.41),.046),.47); dart.x=abs(dart.x); put(box(rz(dart-vec3(.076,.911,.336),.52),vec3(.077,.173,.043),.04),1.);`,
  headset: `p=ry(p,.097); vec3 q=p-vec3(0,.082,0); q.x=abs(q.x); put(max(length(vec2(length(q.xy)-.689,q.z))-.085,-q.y-.281),.9); vec3 ear=ry(rz(q-vec3(.625,-.311,0),.1),HALF); put(cyl(ear,.308,.133,.092),.22); put(cyl(ear-vec3(0,0,-.128),.278,.093,.076),.89); put(line(p,vec3(.724,-.347,.105),vec3(.581,-.66,.306),.043),.72); put(line(p,vec3(.581,-.66,.306),vec3(.127,-.668,.356),.044),.72); put(box(p-vec3(.093,-.67,.365),vec3(.164,.082,.081),.078),1.);`,
  'stacked-books': `for(int j=-1;j<=1;j++){float f=float(j); vec3 q=ry(p-vec3(.043*f,f*.376,0),j==0?.36:-.1); put(box(q-vec3(.042,0,-.011),vec3(.62,.128,.411),.041),0.); float c=j==0?.42:.96; put(box(q-vec3(-.607,0,0),vec3(.102,.184,.466),.091),c); q.y=abs(q.y); put(box(q-vec3(0,.151,0),vec3(.702,.036,.466),.035),c);}`,
  'rest-moon': `p=rz(ry(p,.09),.25); vec3 m=p-vec3(-.02,.045,0); put(-smin(-cyl(m,.715,.163,.127),cyl(m-vec3(.278,.335,0),.61,.5,.03),.125),.34); put(star((p-vec3(.393,.357,.035))*1.36)/1.36,1.); put(star((p-vec3(.104,.017,.141))*3.3)/3.3,.95);`,
  rocket: `p=ry(rz(p,.63),.09); vec3 h=p; h.x=abs(h.x); put(box(rz(h-vec3(.349,-.327,0),.38),vec3(.154,.292,.103),.098),.98); vec3 q=p-vec3(0,.133,0); q.y*=.49; put(max(length(q)-.356,-p.y-.38),p.y>.548?.9:.035); put(cyl(p-vec3(0,.155,.317),.193,.076,.046),.58); put(cyl(p-vec3(0,.155,.385),.126,.051,.043),1.); put(cyl(rx(p-vec3(0,-.416,0),HALF),.235,.077,.054),.69); vec3 jet=p-vec3(0,-.669,0); jet.y*=.632; put(length(jet)-.132,.9);`,
  laurel: `p=ry(p,.144); p.x=abs(p.x); put(max(length(vec2(length(p.xy)-.676,p.z))-.036,p.y-.58),.71); for(int j=0;j<6;j++){vec3 b=rz(p,-(.259+float(j)*.421))-vec3(0,-.679,0); for(int i=0;i<2;i++){float s=i==0?-1.:1.; vec3 f=rz(b-vec3(.053,.103*s,.013),-s*.794); f.x*=.471; f.z*=1.2; put(length(f)-.087,i==1?.49:.96);}} put(star(p*1.14)/1.14,0.);`,
}
/** A number as the shader reads it. In brackets below nought: `q.y--1.19` is no subtraction there. */
const n = (one: number) => (one < 0 ? `(${one.toFixed(4)})` : one.toFixed(4))
/** The block: half its width, height and depth, and where its top is. */
const shader = (name: TurningName) => {
  const [low, pin, size] = STANDS[name], up = TOP - low * size
  return `precision highp float; uniform float yaw, pitch, px, deep; uniform vec3 tint; uniform sampler2D cut; varying vec2 at; const float HALF=1.5707963; float D, C;
vec3 rz(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c-p.y*s,p.y*c+p.x*s,p.z);} vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);} vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c-p.z*s,p.y,p.z*c+p.x*s);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(0.,max(q.x,max(q.y,q.z)))-r;}
float cyl(vec3 p,float r,float h,float b){float d=length(p.xy)-r+b,z=abs(p.z)-h+b;return length(max(vec2(d,z),0.))+min(0.,max(d,z))-b;}
float line(vec3 p,vec3 a,vec3 b,float r){vec3 u=p-a,v=b-a;return length(u-v*clamp(dot(u,v)/dot(v,v),0.,1.))-r;}
float smin(float a,float b,float k){float t=clamp(.5+.5*(b-a)/k,0.,1.);return b+(a-b)*t-k*t*(1.-t);}
float star(vec3 f){float s=HALF*.8,a=atan(f.x,f.y);a=a-s*floor(a/s+.5);float r=length(f.xy);vec3 q=vec3(abs(sin(a))*r,cos(a)*r,0.);vec3 v=vec3(.108,.15,0),u=vec3(0,.322,0);float l=line(q,u,v,0.);if(q.x*(u.y-v.y)+q.y*v.x<u.y*v.x)l=-l;float z=abs(f.z)-.019;return length(max(vec2(l,z),0.))+min(0.,max(l,z))-.053;}
float tongue(vec3 p,float b){float t=clamp((p.y+.24)/1.1,0.,1.);t=t*t*(2.-t);float c=-b*t*t+.28*sin(t*3.14159265),r=.575*pow(max(0.,1.-t),.66);return (length(vec3(p.x-c,p.y+.24-1.1*t,p.z*1.28))-r)*.46;}
void put(float d,float c){if(d<D){D=d;C=c;}}
void model(vec3 p){${MODELS[name]}}
vec3 turned(vec3 p){return ry(rx(p,pitch),yaw);}
float map(vec3 p){p=turned(p);D=10.;C=0.;model((p-vec3(0,${n(up)},0))/${n(size)});D*=${n(size)};${pin ? `put(line(p,vec3(0,${n(TOP)},0),vec3(0,${n(up + pin * size)},0),.032),.5);` : ''}
 put(smin(box(p-vec3(0,${n(TOP - BLOCK[1])},0),vec3(${BLOCK.map(n).join(',')}),.035),box(p-vec3(0,${n(TOP - BLOCK[1] * 2 + .03)},0),vec3(${n(BLOCK[0] + .06)},.05,${n(BLOCK[2] + .06)}),.03),.05),1.);return D;}
float ink(vec2 u,float back){if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return 0.;return deep*texture2D(cut,vec2(u.x,u.y*.5+(back>.5?0.:.5))).a;}
vec3 ramp(float v){vec3 a=vec3(40,22,26);a=mix(a,vec3(108,68,53),clamp(v/72.,0.,1.));a=mix(a,vec3(188,130,99),clamp((v-72.)/63.,0.,1.));a=mix(a,vec3(227,181,146),clamp((v-135.)/45.,0.,1.));a=mix(a,vec3(247,220,192),clamp((v-180.)/42.,0.,1.));a=mix(a,vec3(255,248,230),clamp((v-222.)/25.,0.,1.));return mix(a,vec3(255,254,249),clamp((v-247.)/8.,0.,1.))/255.;}
void main(){vec3 p=vec3(at.x*1.16,at.y*1.16-.27,1.7),best=p;float near=1.,d=1.;for(int i=0;i<90;i++){d=map(p);if(d<near){near=d;best=p;}if(d<.0009||p.z<-1.6)break;p.z-=d*.94;}
 float cover=d<.0009?1.:clamp(1.-near/px,0.,1.);if(cover<=0.){gl_FragColor=vec4(0);return;}p=best;map(p);float paint=C;vec2 e=vec2(.0022,0);vec3 nn=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx))),light=normalize(vec3(-.63,.93,.75));
 float ao=0.,sh=1.;for(int i=0;i<5;i++){float t=i==0?.02:i==1?.052:i==2?.12:i==3?.26:.46;ao+=clamp(1.-map(p+nn*t)/t,0.,1.);sh=min(sh,clamp(map(p+nn*.008+light*t)*2.2/t,0.,1.));}
 float l=166.+59.*dot(nn,light)+10.*nn.y+18.*nn.z,v=clamp((l-14.*(1.-sh)-5.*paint)*(1.-.115*ao),40.,252.);
 vec3 q=turned(p),m=turned(nn);float on=0.,hi=0.;if(q.y<${n(TOP)}&&abs(m.z)>.9){float back=step(m.z,0.);vec2 u=vec2((back>.5?-q.x:q.x)/${n(BLOCK[0] * 2 - .1)}+.5,(q.y-${n(TOP - BLOCK[1] * 2 + .09)})/${n(BLOCK[1] * 2 - .13)});on=ink(u,back);hi=clamp(ink(u+vec2(-.002,.012),back)-on,0.,1.);}
 vec3 base=ramp(v);float a=paint*(.96-.21*clamp((v-206.)/45.,0.,1.));vec3 c=mix(base,base*tint,a*.92);float shine=pow(max(dot(reflect(vec3(0,0,-1),nn),light),0.),26.)*paint*.16*sh;c+=shine;c=mix(c,c*.28,on);c+=hi*.24;gl_FragColor=vec4(clamp(c,0.,1.)*cover,cover);}`
}
export interface Turning {
  /** Whether the card has it made. Asked again with each picture, so that the page never stands still for it. Null: it cannot. */ ready(): boolean | null
  /** One picture, seen from here, once it is ready. How deep the words are cut: 0 is not yet, as on the shelf. */ draw(yaw: number, pitch: number, tint: readonly [number, number, number], deep?: number): void
  close(): void
}
/** What is cut into the block: a line on the front, some lines on the back, the first the largest. */
export interface Cut { front: string; back: readonly string[]; font: string }
function cutting({ front, back, font }: Cut): HTMLCanvasElement {
  const page = document.createElement('canvas'); page.width = 1024; page.height = 648; const on = page.getContext('2d')!; on.textAlign = 'center'; on.textBaseline = 'middle'; on.fillStyle = '#000'
  const say = (text: string, y: number, size: number, weight: number) => { on.font = `${weight} ${size}px ${font}`; const wide = on.measureText(text).width; if (wide > 980) on.font = `${weight} ${Math.floor((size * 980) / wide)}px ${font}`; on.fillText(text, 512, y) }
  say(front, 162, 124, 600)
  const some = back.slice(0, 3), sizes = [96, 76, 76], step = 324 / (some.length + .2); some.forEach((text, k) => say(text, 324 + step * (k + .6), sizes[k]!, 600))
  return page
}
/** Null where there is no card to draw it, or only the processor playing one, which would take the whole page with it: the still picture stays then. */
export function openTurning(canvas: HTMLCanvasElement, name: TurningName, cut: Cut): Turning | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }); if (!gl) return null
  const made = (type: number, text: string) => { const one = gl.createShader(type)!; gl.shaderSource(one, text); gl.compileShader(one); return one }
  const program = gl.createProgram()!; gl.attachShader(program, made(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 at;void main(){at=p;gl_Position=vec4(p,0,1);}')); gl.attachShader(program, made(gl.FRAGMENT_SHADER, shader(name))); gl.linkProgram(program)
  // Any other question to the program waits until it is made, and the page with it.
  const beside = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null
  const place = () => {
    gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const p = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cutting(cut)); for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value)
    const to = (key: string) => gl.getUniformLocation(program, key); return { yaw: to('yaw'), pitch: to('pitch'), px: to('px'), tint: to('tint'), deep: to('deep') }
  }
  let to: ReturnType<typeof place> | null = null
  return {
    ready() {
      if (to) return true; if (gl.isContextLost()) return null; if (beside && !gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR)) return false
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('A trophy could not be drawn to turn', gl.getAttachedShaders(program)?.map((one) => gl.getShaderInfoLog(one)).join(' ')); return null }
      to = place(); return true
    },
    draw(y, x, color, deep = 1) { if (!to) return; gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform1f(to.yaw, y); gl.uniform1f(to.pitch, x); gl.uniform1f(to.px, (1.16 * 2.4) / canvas.width); gl.uniform3f(to.tint, ...color); gl.uniform1f(to.deep, deep); gl.drawArrays(gl.TRIANGLES, 0, 3) },
    close() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
