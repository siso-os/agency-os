// origin: siso build
// Living twilight horizon & drifting water shimmer ground (dusk-tide). Colours strictly from the active scheme.
// Only imported lazily when Ground name="dusk-tide" is mounted.

export const DUSK_TIDE_FRAG = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform float u_quiet;
uniform float u_dark;
uniform vec3 u_surface;
uniform vec3 u_canvas;
uniform vec3 u_action;
uniform vec3 u_actionDeep;
uniform vec3 u_gold;

float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
}
float fbm(vec2 p){
  float v=0.,a=.5;
  for(int i=0;i<4;i++){v+=a*noise(p);p*=2.04;a*=.5;}
  return v;
}
void main(){
  vec2 uv=v_uv;
  float asp=max(.2,u_res.x/max(1.,u_res.y));
  float t=u_time*.08;
  float hor=.36;
  float s=mix(1.,.48,u_quiet);

  vec3 zenith=u_actionDeep*.68;
  vec3 midSky=mix(u_actionDeep,u_action,.42);
  vec3 glowLow=mix(midSky,u_gold,u_dark>.5?.34:.42);
  vec3 col=vec3(0);

  if(uv.y>=hor){
    float h=(uv.y-hor)/(1.-hor);
    col=mix(glowLow,midSky,smoothstep(0.,.45,h));
    col=mix(col,zenith,smoothstep(.35,1.,h));
    // Soft high drifting cloud wisps lit from below.
    vec2 cp=vec2((uv.x-.5)*asp*1.6+t*.35,h*2.8);
    float c1=smoothstep(.44,.76,fbm(cp+vec2(0.,t*.05)));
    vec3 cl=mix(midSky,u_gold,.26)*s;
    col=mix(col,cl,c1*.32*smoothstep(.04,.35,h)*(1.-smoothstep(.68,1.,h)));
    // Calm sun/moon disc resting near the right third.
    vec2 sd=vec2((uv.x-.72)*asp,uv.y-hor-.065);
    float disc=smoothstep(.056,.048,length(sd));
    float glow=exp(-length(sd)*5.2)*.36*s;
    col+=mix(u_gold,vec3(1.,.96,.88),.35)*(disc*.62+glow);
    // Gentle distant headland silhouette.
    float hill=hor+.022+.038*sin(uv.x*4.2+1.1)*smoothstep(0.,.6,abs(uv.x-.5))+.018*noise(vec2(uv.x*11.,2.));
    col=mix(col,zenith*.72,smoothstep(hill+.004,hill-.003,uv.y));
  } else {
    float depth=clamp((hor-uv.y)/hor,0.,1.);
    vec2 wp=vec2((uv.x-.5)*asp*(2.4+depth*3.),depth*18.+t*2.4);
    float rip=fbm(wp)-.5;
    float glintX=uv.x-.72+rip*(.09+depth*.16);
    float path=exp(-glintX*glintX*190./(1.+depth*5.));
    float shimmer=pow(max(0.,sin(depth*72.+rip*9.-t*5.2)),3.)*path;
    vec3 waterTop=mix(midSky,zenith,.38);
    vec3 waterDeep=zenith*.56;
    col=mix(waterTop,waterDeep,pow(depth,.72));
    col+=mix(u_gold,vec3(1.,.95,.84),.25)*(path*.24+shimmer*.52)*s;
    col+=u_action*.06*rip*s;
  }
  // Fine atmospheric horizon haze blending sky & water seamlessly.
  float haze=exp(-abs(uv.y-hor)*42.)*.18*s;
  col=mix(col,glowLow,haze);
  // Subtle luminance ceiling so white text always keeps strong contrast.
  float l=dot(pow(max(col,vec3(0)),vec3(2.2)),vec3(.2126,.7152,.0722));
  if(l>.17)col*=pow(.17/l,1./2.2);
  col+=(hash(gl_FragCoord.xy)-.5)*.012;
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}
`
