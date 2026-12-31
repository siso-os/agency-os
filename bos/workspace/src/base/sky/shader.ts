// origin: siso build. One painting of a place over another, and between the land and the sky what the code adds: sun, moon and stars.
// Then the colour of the house. It is drawn once and stands until the minute turns, so nothing here moves by itself. Places are those of
// the painting: 0 to 1, from the top left.
export const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'
/** So many pieces of words at most lie on the picture. */
export const WORDS = 7
/** How much of a house's colour the living picture wears, from 0 to 1, the same in every place. Every blue in it, the dark behind the words, the
 *  land in shadow, the water and the cool part of the sky, turns to the colour of the house, so a green house never opens on a blue picture.
 *  What the sun warms, the sun itself, the moon, the stars, the lamps and snow never take it, and a second colour of the house never comes in.
 *  `day`: how much of that is left in full daylight. */
export const HOUSE_IN_PICTURE = { veil: 1, land: .92, sky: .72, day: .85 } as const
/** The blue of a clear day behind white words: its lightness at the top of a painting, how much lighter it is at the foot, and its colour for each
 *  step of lightness. It is the same in every painting. White reads on it at more than 5 to 1. */
export const DAY_SKY = { top: .47, foot: .06, blue: [-.046, -.122] } as const
const f = (v: number) => v.toFixed(3)
export const FRAG = `precision highp float;
varying vec2 v;
uniform vec4 u_seen;uniform vec2 u_px;
uniform sampler2D u_near,u_far,u_land,u_lamps;uniform float u_share,u_lit;
uniform vec3 u_brand;
uniform vec2 u_sun,u_moon;uniform vec3 u_sunny;uniform float u_up,u_low,u_moonly,u_stars,u_dark,u_narrow,u_dew,u_shore,u_ridge,u_hard,u_shape,u_said,u_day;
uniform vec4 u_phase,u_words[${WORDS}];
const float A=2.5977;
const vec2 BLUE=vec2(${f(DAY_SKY.blue[0])},${f(DAY_SKY.blue[1])});
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 toLight(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toLab(vec3 c){vec3 m=vec3(dot(c,vec3(.4122215,.5363325,.051446)),dot(c,vec3(.2119035,.6806995,.107397)),dot(c,vec3(.0883025,.2817188,.6299787)));m=pow(max(m,0.),vec3(1./3.));return vec3(dot(m,vec3(.2104543,.7936178,-.004072)),dot(m,vec3(1.9779985,-2.4285922,.4505937)),dot(m,vec3(.025904,.7827718,-.8086758)));}
vec3 ofLab(vec3 o){vec3 m=vec3(o.x+.3963378*o.y+.2158038*o.z,o.x-.1055613*o.y-.0638542*o.z,o.x-.0894842*o.y-1.2914855*o.z);m=m*m*m;return clamp(vec3(dot(m,vec3(4.0767417,-3.3077116,.2309699)),dot(m,vec3(-1.268438,2.6097574,-.3413194)),dot(m,vec3(-.0041961,-.7034186,1.7076147))),0.,1.);}
vec3 toScreen(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
/* The colour of the house, never stronger than most. A house in black or white has none, and the painting stays as it is. */
vec2 worn(float most){float c=length(u_brand.yz);return u_brand.yz*min(1.,most/max(c,1e-3));}
float wears(){return smoothstep(.01,.05,length(u_brand.yz));}
/* A blue of the hour, as this house says it: as strong as the blue was, in the house's own colour. */
vec2 tone(vec2 blue){return mix(blue,worn(length(blue)*.84),wears());}
/* The land in shadow wears it, sky and water have a breath of it. What the sun or a lamp warms stays warm. */
vec3 house(vec3 o,float land,float b){return vec3(o.x,mix(o.yz,worn(length(o.yz)),wears()*mix(1.,${f(HOUSE_IN_PICTURE.day)},b)*smoothstep(.03,-.05,o.z)*mix(${f(HOUSE_IN_PICTURE.sky)},${f(HOUSE_IN_PICTURE.land)}*(1.-smoothstep(.34,.62,o.x)),land)));}
/* Light laid over light: it never clips to a flat white disc. */
vec3 lay(vec3 c,vec3 l){return 1.-(1.-c)*(1.-clamp(l,0.,1.));}
/* One star at most in each square, and in most of them none. Few are bright. */
float star(vec2 p,float many,float share){
  vec2 g=p*vec2(A,1.)*many,i=floor(g);if(hash(i+many)<1.-share)return 0.;
  float size=hash(i+7.);size*=size*size;vec2 q=fract(g)-.5-.7*(vec2(hash(i+3.),hash(i+5.))-.5);float rad=max(u_px.y*many*1.1,(.0014+.0020*size)*many);
  return smoothstep(rad,0.,length(q))*(.22+.78*size);
}
/* The shade of some words: full where they stand, and gone at reach, the same in every direction. */
float shade(vec4 at,float reach){vec2 d=max(max(at.xy-v,v-at.zw),0.)*vec2(u_shape,1.);return 1.-smoothstep(.02,reach,length(d));}
void main(){
  vec2 p=u_seen.xy+v*u_seen.zw;
  vec3 c=toLab(toLight(texture2D(u_near,p).rgb));if(u_share>0.)c=mix(c,toLab(toLight(texture2D(u_far,p).rgb)),u_share);
  /* Early light is warmer than noon, and most of it lies in the mist. */
  c.yz+=vec2(.008,.026)*u_dew*smoothstep(.5,.85,c.x);
  float open=1.-texture2D(u_land,p).r,sky=open*step(p.y,u_shore-.004),lake=open*step(u_shore+.002,p.y);
  /* Every painting grows dark at its left, for white words at night. Where that side is seen, a light day takes it back, so not on a phone, which shows the bright side: the sky there gets its own deep blue, and the land stands in the light with a little air before it. So the whole picture is one time of day. */
  float lift=u_day*(1.-u_dark)*mix(1.,1.-smoothstep(.28,.40,u_seen.x),u_narrow);
  if(lift>0.){
    float far=1.-smoothstep(.22,.74,p.x),land=c.x+.22*far,high=pow(pow(c.x,6.)+pow((${f(DAY_SKY.top)}+${f(DAY_SKY.foot)}*p.y)*(1.-smoothstep(.6,1.,p.x)),6.),1./6.);
    vec3 ground=vec3(land,mix(c.yz*mix(1.,land/max(c.x,.08),.7),tone(BLUE*(.35+land)),.45*far)),air=vec3(high,mix(c.yz,tone(BLUE*(.35+high)),1.-smoothstep(.3,.62,c.x)));
    c=mix(c,mix(ground,air,sky),lift);
  }
  /* Where the white words stand: the left of a wide screen, and round each piece of them, however long a name is. It fades over most of the width: an end that comes sooner is seen as an edge beside the sun. */
  /* b: how far it is broad day. Then the painting is shown as it is painted, bright, and in the dark setting a little deeper. */
  float b=u_day*mix(1.,.6,u_dark),by=0.,words=(1.-smoothstep(.20,.98,v.x))*(1.-u_narrow)*u_said,close=0.,snug=0.,shine=0.,day=u_up*(1.-u_low);
  for(int n=0;n<${WORDS};n++){words=1.-(1.-words)*(1.-shade(u_words[n],mix(1.2,mix(.46,.42,b),u_narrow)));by=1.-(1.-by)*(1.-shade(u_words[n],mix(.62,.95,lift))*mix(.20,1.,max(smoothstep(.44,.74,v.x),smoothstep(mix(.50,.34,lift),mix(.66,.52,lift),u_words[n].z)*smoothstep(.20,.42,v.x))));close=1.-(1.-close)*(1.-shade(u_words[n],mix(mix(.22,.60,lift),.30,u_narrow)));snug=max(snug,shade(u_words[n],.05));}
  /* words is wide and soft, and only the painting gets it. close lies round them, over everything: it keeps them readable, and goes so slowly that it has no edge. snug is closer still, for the sun and the moon alone, so they stay white beside a word. */
  /* By day a painting is dark enough at its left. Only words that run on into its bright side need more, and those along their whole length. */
  words=mix(words,1.-(1.-mix(.55,.70,lift)*u_said*(1.-smoothstep(.10,mix(.62,.85,lift),v.x)))*(1.-by),b*(1.-u_narrow));
  /* On a phone the words take up most of the sky, so all of it is a deeper one, lightest at the hills: the words then need little more, and their shade has no edge. */
  float dim=1.-(1.-words)*(1.-mix(mix(.66,.55,day),.5,b)*u_narrow*u_said*(1.-smoothstep(u_ridge-mix(.26,.40,b),u_ridge+mix(.06,-.06,b),p.y)));
  /* There the light goes down into the blue of the top of the sky, clear by day and deep when the sun is low, or behind the words of a wide screen into the dark of the house. Never into grey, and by where it is, not by how bright: snow gets no blue spot. */
  vec2 veil=mix(mix(vec2(-.012,-.082),BLUE,day),worn(.083)*min(1.,length(u_brand.yz)*5.),wears()*${f(HOUSE_IN_PICTURE.veil)});
  float less=mix(1.,pow(1.+pow(c.x/mix(mix(.47,.495,day),mix(.54,.525,u_narrow),b),4.),-.25),dim);c=vec3(c.x*less,mix(c.yz,veil*(.35+c.x*less),dim*dim*.9));
  c=house(c,1.-open,b);
  /* The light of the day comes from over the picture, where the sun is: it lifts the blue and never turns it grey. */
  vec2 up=(p-vec2(u_sun.x,u_seen.y-.05))*vec2(A,1.);c.x+=b*mix(.05,.03,u_narrow)*exp(-dot(up,up)*2.2)*open*(1.-words);
  c.x*=1.-.24*u_dark*smoothstep(.3,.7,c.x);
  vec3 l=ofLab(c);
  if(u_up>0.){
    vec2 d=(p-u_sun)*vec2(A,1.);float r=length(d);
    float glow=(mix(.42,.40,u_low)*exp(-r*r*mix(90.,34.,u_low))+mix(.26,.26,u_low)*exp(-r*mix(8.,5.,u_low)))*u_up*(1.-.8*words)*(1.-u_day*u_day);
    /* The far hills stand in the same air as the sun, so its light lies on them too, a little. */
    l=lay(l,u_sunny*glow*(sky+.3*(1.-sky)*smoothstep(u_ridge+.12,u_ridge,p.y)*(1.-smoothstep(u_hard,u_hard+.04,p.x)))*mix(1.,.72,u_dark));
    float R=mix(.0175,.0215,u_low),melt=min(1.,u_day*2.),disc=smoothstep(R+u_px.y*1.4,R-u_px.y*1.4,r)*u_up*sky*(1.-melt);shine=disc;
    l=mix(l,mix(vec3(1.,.985,.94),vec3(1.,.84,.50),u_low),disc);
    /* As the day comes the sun melts into its own light. It never becomes a pale ball. */
    l=lay(l,u_sunny*melt*(1.-u_day)*u_up*sky*(.75*exp(-r*r*700.)+.5*exp(-r*r*120.)));
    /* Its light on still water: broad and soft, and only while it stands low. */
    float deep=(p.y-u_shore)/(1.-u_shore),wide=.02+.05*max(deep,0.);
    l=lay(l,u_sunny*lake*u_up*u_low*(1.-u_day)*.34*exp(-d.x*d.x/(wide*wide*A))*(1.-.55*deep));
  }
  if(u_stars>0.&&sky>0.){
    float drift=smoothstep(.30,.72,noise(p*vec2(A,1.)*5.+3.)),far=1.-smoothstep(u_ridge-.35,u_ridge-.07,p.y);
    float many=star(p,15.,.10+.16*drift)+star(p,34.,.03+.17*drift)*.6;
    l=lay(l,vec3(.80,.87,1.)*clamp(many,0.,1.)*far*u_stars*sky*(1.-words)*.85);
  }
  if(u_moonly>0.){
    vec2 m=(p-u_moon)*vec2(A,1.);float R=.0290,r=length(m);
    l=lay(l,vec3(.62,.74,1.)*u_moonly*u_phase.z*(.10*exp(-r*r*120.)+.05*exp(-r*7.))*sky);
    if(r<R*1.15){
      vec2 n=mat2(u_phase.w,.42,-.42,u_phase.w)*(m/R);float z=sqrt(max(0.,1.-dot(n,n))),sun=n.x*u_phase.x+z*u_phase.y;
      float face=smoothstep(R+u_px.y*1.2,R-u_px.y*1.2,r),lit=smoothstep(-.10,.42,sun),sea=noise(n*2.1+4.)*.5+noise(n*4.7)*.25;
      vec3 stone=vec3(.90,.86,.74)*(.80-.22*sea);
      l=mix(l,l*1.15+vec3(.010,.014,.024),face*sky*u_moonly);
      l=mix(l,stone,face*lit*sky*u_moonly);shine=max(shine,face*sky*u_moonly);
    }
    float deep=(p.y-u_shore)/(1.-u_shore),wide=.012+.03*max(deep,0.);
    l=lay(l,vec3(.62,.72,.92)*lake*u_moonly*u_phase.z*.12*exp(-m.x*m.x/(wide*wide*A))*(1.-.6*deep));
  }
  /* The lamps keep their own colour in every house. */
  if(u_lit>0.){vec4 a=texture2D(u_lamps,p);if(a.a>.002)l=mix(l,toLight(a.rgb/a.a),a.a*u_lit);}
  /* White words read at 4.5 to 1 on anything darker than this, so nothing under them is lighter, whatever the hour or the house. On a phone the name is amber and needs a little more. */
  float lum=dot(l,vec3(.2126,.7152,.0722)),tight=mix(close,snug,shine),most=mix(.17,.115,u_narrow)/max(tight*tight,1e-3);
  float held=lum>1e-4?pow(1.+pow(lum/most,4.),-.25):1.;
  /* What is held back by day goes into the blue, or the house's own colour, never into grey. Where it stays bright it keeps its own colour: snow gets no blue spot. */
  vec3 kept=ofLab(vec3(.42,worn(.1)));kept=mix(vec3(.14,1.074,2.814),kept/max(dot(kept,vec3(.2126,.7152,.0722)),1e-3),wears());
  l=held*mix(l,lum*kept,lift*min(1.,(1.-held)*3.)*(1.-smoothstep(.08,.18,lum*held)));
  gl_FragColor=vec4(toScreen(l)+(hash(gl_FragCoord.xy+.5)-.5)/255.,1.);
}`
