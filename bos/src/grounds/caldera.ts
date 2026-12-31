// origin: siso build
// WebGL2 raymarched twisted glass sculpture (Caldera) with molten brand-token seams and multi-scale mipmap bloom.
// Only imported lazily when Ground name="caldera" is mounted. Zero dependencies.
import type { ShaderPalette } from './types.ts'

const VERT = `#version 300 es
void main(){gl_Position=vec4((gl_VertexID==1?3.:-1.),(gl_VertexID==2?3.:-1.),0,1);}`

const GLASS_FRAG = `#version 300 es
precision highp float;
uniform vec2 size,tilt;
uniform float phase,dark;
uniform vec3 accent,gold,deep,sheen;
out vec4 frag;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float gauss(float x){return exp(-x*x);}
mat3 basis;vec3 center;float s,c;
void setup(){
 s=sin(phase);c=cos(phase);
 vec3 x=vec3(1,0,0),y=vec3(0,1,0),z=vec3(0,0,1);
 mat2 a=rot(-1.3+.12*s+tilt.x*.17),b=rot(.66+.11*c+tilt.y*.19),d=rot(-.29+.13*sin(phase+.8));
 x.xy=a*x.xy;y.xy=a*y.xy;
 x.yz=b*x.yz;y.yz=b*y.yz;z.yz=b*z.yz;
 x.xz=d*x.xz;y.xz=d*y.xz;z.xz=d*z.xz;
 basis=mat3(x,y,z);center=vec3(.015*s,.018*c,0);
}
float shape(vec3 point,out vec3 coord){
 vec3 p=basis*(point-center);float t=atan(p.y,p.x),R=length(p.xy),k=2.*t+.32*s;
 vec2 w=vec2(R-(.64+.057*sin(3.*t+.45*c)+.036*cos(k+.4)),p.z-.28*sin(k+.6)-.072*cos(3.*t-.6*s));
 w=rot(2.5*t+.16+.43*sin(phase-.55)+.25*sin(2.*t+phase))*w;
 w*=vec2(.77,1.32);
 float a=atan(w.y,w.x),b=2.*a+.45*sin(3.*t+phase)+.33*sin(t-phase);
 float rad=.335+.056*cos(3.*t-.7+.4*s)+.042*sin(k-.6)+.025*sin(t-phase)+.043*cos(b+.6)+.016*sin(2.*b-.8)+.006*sin(3.*b+.1);
 rad-=.085*(1.-smoothstep(.13,.51,R));
 coord=vec3(t,b,length(w));return length(w)-rad;
}
float field(vec3 p){vec3 q;return shape(p,q);}
float flow(vec3 q){float t=q.x,b=q.y;return b+.15*sin(b+3.*t+.55*s)+.058*sin(3.*b-t+.7*c)+.073*sin(5.*t+2.*b+.6*c)+.12*sin(4.*t-phase);}
float fine(vec3 p){vec3 q;float d=shape(p,q),f=flow(q),curl=1.8*sin(3.*q.x+sin(f));return d+.00057*sin(6.*f+1.3*sin(q.x*4.))+.00021*cos(10.*f+q.x*6.)+.000031*sin(f*32.+2.*sin(5.*q.x))+.000008*sin(68.*f+curl);}
vec3 normal(vec3 p){vec2 e=vec2(.0011,0.);return normalize(vec3(fine(p+e.xyy)-fine(p-e.xyy),fine(p+e.yxy)-fine(p-e.yxy),fine(p+e.yyx)-fine(p-e.yyx)));}
vec3 env(vec3 r){
 vec3 v=r;v.xy=rot(.38)*v.xy;
 float sky=smoothstep(-.25,1.,v.y),sb=dot(r,normalize(vec3(-.18,.32,.92)));
 float glint=gauss((sb-.65)*58.)*smoothstep(.08,.53,r.x);
 float lip=gauss((v.y+.37)*34.)*smoothstep(.06,.53,-r.z);
 float h=dot(r,normalize(vec3(-.48,.82,-.3)));
 float soft=gauss((h-.76)*3.2)*smoothstep(-.4,.2,-r.x);
 float key=smoothstep(.76,.78,h)*(1.-smoothstep(.78,1.,h)),ribbon=gauss((h-.746)*56.);
 float right=smoothstep(.18,.73,r.x);
 float lb=right*gauss((v.z+.32)*5.3)*smoothstep(-.82,.32,r.y);
 float strip=right*gauss((v.z+.45)*75.)*smoothstep(-.82,.32,r.y);
 float rim=gauss((r.z+.88)*22.)*smoothstep(-.54,.4,r.y);
 float base=gauss((v.y+.67)*15.)*smoothstep(-.2,.84,-r.x);
 vec3 cool=mix(sheen,vec3(.69,.81,1.),.55),hi=mix(sheen,vec3(.82,.91,1.),.5);
 return cool*(.004+.04*sky+.26*soft+.47*lb+.27*base)+hi*(2.6*key+1.8*ribbon+1.4*strip+1.2*rim+.27*glint+.22*lip);
}
float band(float f,float w){return gauss(sin(.5*f)*2./w);}
vec3 molten(vec3 q,float fres){
 float t=q.x,f=flow(q),h=f+.45*sin(2.*t+.6*c)+.1*sin(5.*t+phase)-.5;
 float vein=band(h,.158)+.35*band(h-.25,.026)+.14*band(h+.38,.043),core=band(h,.047);
 float fire=band(h,.54)+.5*band(h+.65,.34),gate=.63+.37*sin(3.*t+.3+sin(f)+.68*c);
 float edge=pow(fres,3.4)*(.19+.81*sq(sin(2.*t+.33*s+.7)));
 float stria=19.*h+2.8*sin(2.*t)+1.7*sin(3.*f)+.6*sin(4.*t+phase);
 float threads=sin(stria)+.47*sin(stria*3.+3.*sin(3.*t))+.21*cos(6.*stria-t);
 float lace=band(h+.28+.09*sin(3.*t+c)+.05*cos(2.*f-t),.018)+.32*band(h-.41-.14*cos(2.*t+f+s),.026)+.13*band(h-.52,.012);
 float under=band(f-2.7+.39*cos(4.*t+phase)+.3*sin(t),.19)*sq(.5+.5*sin(3.*t-.3*c));
 vec3 seam=max(accent*1.15,vec3(.04)),hot=mix(accent,gold,.62)*2.6+vec3(.32,.26,.18),lcol=mix(accent,gold,.32)*.82;
 return seam*(fire*(.038+.014*threads)+vein*(.67+.085*threads)+lace*.37+under*.35)*(.16+gate)+hot*core*gate+lcol*lace*gate*gate+seam*edge*.92;
}
vec3 shade(vec3 p,vec3 rd){
 vec3 q;shape(p,q);vec3 n=normal(p);
 float facing=sat(dot(n,-rd)),f=1.-facing;vec3 r=reflect(rd,n);
 float ao=.48*sat(field(p+.13*n)/.13)+.52*sat(field(p+.32*n)/.32),travel=.014,vis=1.;
 vec3 refl=env(r),bounce=vec3(0);
 for(int i=0;i<40;i++){
  vec3 coord;float d=shape(p+n*.009+r*travel,coord);
  vis=min(vis,smoothstep(.0,.18,d/travel));
  if(d<.001){bounce=molten(coord,0.)*.24+deep*.16;vis=0.;break;}
  travel+=max(d*.34,.003);if(travel>1.7)break;
 }
 float spec=.084+.84*pow(f,4.);
 vec3 light=mix(bounce,refl,vis)*spec*(.52+.48*ao);
 vec3 body=deep*.09*(.3+ao)+accent*.018*ao*max(0.,dot(n,normalize(vec3(-1,2,1))));
 return body+light+molten(q,f)*(.55+.45*ao);
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;float aspect=size.x/size.y,fit=min(1.,aspect*9./16.);
 vec2 xy=(uv-vec2(.697,.468))*vec2(aspect*.95,1.)*2.78/fit;
 vec3 bg=deep*.06+mix(deep,accent,.18)*.045*exp(-dot(xy,xy)*1.27);
 if(length(xy)>1.38){frag=vec4(.5*sqrt(bg),1.);return;}
 setup();vec3 ro=vec3(0.,0.,4.6),rd=normalize(vec3(xy,-4.6)),col=bg;float t=3.12;
 for(int i=0;i<164;i++){vec3 p=ro+rd*t;float d=field(p);if(d<.0006){col=shade(p,rd);break;}t+=max(.00034,.285*d);if(t>6.)break;}
 frag=vec4(sqrt(min(col,vec3(4.)))*.5,1.);
}`

const FINISH_FRAG = `#version 300 es
precision highp float;
uniform sampler2D scene;
uniform vec2 size;
uniform vec3 accent,gold;
uniform float quiet;
out vec4 frag;
vec3 glowAt(vec2 uv,float level){
 vec2 r=vec2(exp2(level)*.65)/size;
 vec3 a=textureLod(scene,uv+r,level).rgb+textureLod(scene,uv-r,level).rgb;
 r.x=-r.x;a+=textureLod(scene,uv+r,level).rgb+textureLod(scene,uv-r,level).rgb;
 a*=.5;return max(a*a-vec3(.015),vec3(0));
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;vec3 col=textureLod(scene,uv,0.).rgb*2.;
 float lv=log2(max(1.,size.y)/720.);
 vec3 g=.10*glowAt(uv,2.+lv)+.12*glowAt(uv,3.4+lv)+.13*glowAt(uv,4.8+lv)+.11*glowAt(uv,5.7+lv);
 col=col*col+g*mix(vec3(.55,.58,.66),mix(accent,gold,.45),.62)*mix(1.,.48,quiet);
 col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
 col=pow(max(col,vec3(0)),vec3(.454545));
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 frag=vec4(clamp(col+(noise-.5)/255.,0.,1.),1.);
}`

export interface CalderaHandle {
  draw(timeSec: number, tx: number, ty: number, quiet: boolean, palette: ShaderPalette): void
  resize(w: number, h: number): void
  dispose(): void
}

function link(gl: WebGL2RenderingContext, fsSource: string): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER)
  const fs = gl.createShader(gl.FRAGMENT_SHADER)
  if (!vs || !fs) return null
  gl.shaderSource(vs, VERT)
  gl.compileShader(vs)
  gl.shaderSource(fs, fsSource)
  gl.compileShader(fs)
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  const p = gl.createProgram()
  if (!p) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(p, vs)
  gl.attachShader(p, fs)
  gl.linkProgram(p)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p)
    return null
  }
  return p
}

export function createCaldera(canvas: HTMLCanvasElement): CalderaHandle | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: true,
  })
  if (!gl) return null

  const main = link(gl, GLASS_FRAG)
  const finish = link(gl, FINISH_FRAG)
  if (!main || !finish) {
    if (main) gl.deleteProgram(main)
    if (finish) gl.deleteProgram(finish)
    return null
  }

  const tex = gl.createTexture()
  const fb = gl.createFramebuffer()
  if (!tex || !fb) {
    gl.deleteProgram(main)
    gl.deleteProgram(finish)
    return null
  }

  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  const u = {
    mSize: gl.getUniformLocation(main, 'size'),
    mPhase: gl.getUniformLocation(main, 'phase'),
    mTilt: gl.getUniformLocation(main, 'tilt'),
    mDark: gl.getUniformLocation(main, 'dark'),
    mAccent: gl.getUniformLocation(main, 'accent'),
    mGold: gl.getUniformLocation(main, 'gold'),
    mDeep: gl.getUniformLocation(main, 'deep'),
    mSheen: gl.getUniformLocation(main, 'sheen'),
    fSize: gl.getUniformLocation(finish, 'size'),
    fAccent: gl.getUniformLocation(finish, 'accent'),
    fGold: gl.getUniformLocation(finish, 'gold'),
    fQuiet: gl.getUniformLocation(finish, 'quiet'),
  }

  let fmt: number = gl.RGB10_A2
  let typ: number = gl.UNSIGNED_INT_2_10_10_10_REV

  const resize = (w: number, h: number) => {
    canvas.width = w
    canvas.height = h
    gl.viewport(0, 0, w, h)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, typ, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && fmt !== gl.RGBA8) {
      fmt = gl.RGBA8
      typ = gl.UNSIGNED_BYTE
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, typ, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    }
  }

  const draw = (timeSec: number, tx: number, ty: number, quiet: boolean, p: ShaderPalette) => {
    if (!canvas.width || !canvas.height) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.useProgram(main)
    gl.uniform2f(u.mSize, canvas.width, canvas.height)
    gl.uniform1f(u.mPhase, Math.PI * 2 * ((timeSec % 6) / 6))
    gl.uniform2f(u.mTilt, tx, ty)
    gl.uniform1f(u.mDark, p.isDark)
    gl.uniform3fv(u.mAccent, p.action)
    gl.uniform3fv(u.mGold, p.gold)
    gl.uniform3fv(u.mDeep, p.actionDeep)
    gl.uniform3f(u.mSheen, 0.88, 0.91, 0.96)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.useProgram(finish)
    gl.uniform2f(u.fSize, canvas.width, canvas.height)
    gl.uniform3fv(u.fAccent, p.action)
    gl.uniform3fv(u.fGold, p.gold)
    gl.uniform1f(u.fQuiet, quiet ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const dispose = () => {
    gl.deleteTexture(tex)
    gl.deleteFramebuffer(fb)
    gl.deleteProgram(main)
    gl.deleteProgram(finish)
  }

  return { draw, resize, dispose }
}
