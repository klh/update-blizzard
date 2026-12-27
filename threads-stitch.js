// <threads-stitch> — the Dynamic Identity stitch as lit, twisted thread on paper.
// Same generator and seeds as <dynamic-mark>. No dependencies. One WebGL context is shared by every mark on the page.
//   size         edge in px (default 220). At 32 px and below, and without WebGL, it draws the flat mark.
//   fit          fills the width of its container, in place of size
//   seed         one fixed generation
//   delay        ms before the first stitch
//   stitches     3 to 14, spacing (width of one stitch) and height (peak to peak) in % of the card. Left out, the seed decides.
//   thread       a CSS colour, in place of --rust
//   transparent  thread and shadow only, without the card
//   across       always a horizontal seam at mid height, with a short loose end: for use in a line of text
//   weight       thread thickness, 1 by default
// CSS: --rust is the thread, --card is the card (white). The card lies a little above the page, and the loose end hangs over its edge.
{
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t
const smooth = t => (t = clamp(t), t * t * (3 - 2 * t))
const THIN = .58, PAD = .26, SEGS = 29, HOLES = 15, ROPE = 14, DEEP = 3.4

/* ---------- the generator, as in src/lib/mark.ts ---------- */
function rand(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
function generate(seed, set = {}) {
  const rng = rand(seed), horizontal = rng() < .5, c0 = 6 + Math.floor(rng() * 5), count = set.stitches ? clamp(Math.round(set.stitches), 3, 14) : c0
  const step = set.spacing ? Math.min(set.spacing, 84 / count) : 60 / count, a0 = 7 + rng() * 5, amp = set.height ? clamp(set.height / 2, 1.5, 38) : a0, m0 = 38 + rng() * 24, mid = clamp(m0, amp + 8, 92 - amp), from = 50 - step * count / 2, points = []
  for (let i = 0; i <= count; i++) {
    const along = from + step * i + (rng() - .5) * step * .15, side = i % 2 ? 1 : -1, off = side * (amp + (rng() - .5) * 2)
    points.push(horizontal ? { x: along, y: mid + off } : { x: mid + off, y: along })
  }
  const l = points.at(-1), p = points.at(-2), n = Math.hypot(l.x - p.x, l.y - p.y) || 1, dx = (l.x - p.x) / n, dy = (l.y - p.y) / n
  const tail = [{ x: l.x + dx * 10 + (rng() - .5) * 4, y: l.y + dy * 10 + 4 + (rng() - .5) * 3 }, { x: l.x + dx * 16 + (rng() - .5) * 10, y: l.y + dy * 16 + 12 + rng() * 6 }]
  return { seed, points, tail, horizontal }
}

/* ---------- the shader: thread, paper, holes, shadow ---------- */
const FRAG = `precision highp float;
uniform vec2 res;uniform float unit,pad,seed,bare,R;uniform vec4 B;uniform vec4 S[${SEGS}],Q[${SEGS}];uniform vec3 H[${HOLES}];uniform vec3 thread,paper;
const vec3 L=vec3(-.52,-.56,.645);
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
// Centre height of a segment at c of length l. Stitches sink into the paper at both ends; the loose end lies on top.
float lie(vec4 q,float c,float l){
  float k=c/l;if(q.w>5.)return mix(q.y,q.z,k);
  float d=smoothstep(R*2.1,-R*.5,c)+(q.w<.5?smoothstep(R*2.1,-R*.5,l-c):0.);return R*.86+q.y*4.*k*(1.-k)-d*R*2.5;}
float girth(float u){u/=R;return 1.+.16*(noise(vec2(u*.17,seed))-.5)+.12*(noise(vec2(u*.6,seed+3.))-.5);}
float wander(float u){u/=R;return R*(.6*(noise(vec2(u*.075,seed+5.))-.5)+.36*(noise(vec2(u*.24,seed+6.))-.5)+.08*(noise(vec2(u*.9,seed+7.))-.5));}
float nap(float u,float side){u/=R;return R*(.2*(noise(vec2(u*1.5,seed+side*5.))-.5)+.1*(noise(vec2(u*3.,seed+side*9.))-.5));}
float bend(vec4 q){return q.w>15.?q.w-20.:q.w>5.?q.w-10.:q.z;}
float lateral(vec4 q,float k){return bend(q)*4.*k*(1.-k);}
// Where a segment's shadow falls on a surface at height oz. The segment is slid along the light, so its shadow is a
// bent line of its own: sharp where the thread touches, wider and paler where it lifts.
const vec2 KEY=vec2(-.62,-.72),FILL=vec2(.95,-.4);
float blot(vec2 p,float oz,vec2 k,float soft){float dark=0.;
  for(int i=0;i<${SEGS};i++){vec4 s=S[i],q=Q[i];if(q.w<-.5)break;bool loose=q.w>5.;float za=loose?q.y:R*.8,zb=loose?q.z:R*.8;
    vec2 a=s.xy-k*(za-oz),b=s.zw-k*(zb-oz),d=b-a;float l=max(length(d),.01);d/=l;vec2 e=vec2(-d.y,d.x),w=p-a;float t=dot(w,d),c=clamp(t,0.,l),j=c/l,arc=4.*j*(1.-j),v=dot(w,e)-(bend(q)-(loose?0.:q.y*dot(k,e)))*arc;
    float len=length(s.zw-s.xy),su=q.x+j*len;v-=wander(su);float up=lie(q,j*len,len)-oz,w2=R*.16+soft*max(up,0.);
    dark=max(dark,(1.-smoothstep(-w2,w2,length(vec2(v,t-c))-R*.93*girth(su)-nap(su,sign(v))))*smoothstep(-R*.45,R*.35,up)*(R*1.5/(R*1.5+w2*.55)));}
  return dark;}
float box(vec2 p){vec2 q=abs(p-50.)-50.;return length(max(q,0.))+min(max(q.x,q.y),0.);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)*unit-pad;
  float edge=bare>.5?-9.:box(p),card=bare>.5?1.:clamp(.5-edge/unit,0.,1.),ground=card>.5?0.:-${DEEP.toFixed(1)};
  float top=-9.,near=99.,cover=0.;vec3 N=vec3(0,0,1),T=vec3(1,0,0);float ply=1.,fib=.5,tone=1.,fu=0.,fv=0.,z=0.;
  bool by=p.x>B.x&&p.y>B.y&&p.x<B.z&&p.y<B.w;                                           // empty paper skips the thread
  if(by)for(int i=0;i<${SEGS};i++){vec4 s=S[i],q=Q[i];if(q.w<-.5)break;vec2 d=s.zw-s.xy;float l=max(length(d),.01);d/=l;vec2 a=p-s.xy;
    float t=dot(a,d),c=clamp(t,0.,l),v=a.y*d.x-a.x*d.y-lateral(q,c/l),r=length(vec2(v,t-c)),zc=lie(q,c,l);
    if(r-R<near&&zc>ground){near=r-R;fu=q.x+t;fv=v;}
    if(r<R+unit){float y=clamp(v/R,-1.,1.),th=asin(y),u=q.x+c+R*2.2*(noise(vec2((q.x+c)*.16/R,seed+2.))-.5),h=zc+sqrt(max(R*R-r*r,0.));
      float sl=bend(q)*4.*(1.-2.*c/l)/l,cs=inversesqrt(1.+sl*sl);v=v*cs-wander(q.x+c);float su=q.x+c,un=su/(R*2.75)+(v>0.?.75:-.75),xe=fract(un)*2.-1.;v/=girth(su)*(1.+.36*(sqrt(max(1.-xe*xe*.92,0.))-.7))+.45*nap(su,sign(v))/R;r=length(vec2(v,t-c));vec2 dd=normalize(d+vec2(-d.y,d.x)*sl);float past=max(-t,t-l);if(past>0.)h-=min(past*1.2,.5);if(h>top&&h>ground-R*.1){top=h;z=zc;cover=clamp((R-r)/unit+.5,0.,1.)*smoothstep(-R*.1,R*.35,h-ground);if(q.w>15.)cover*=smoothstep(l+unit*.6,l-unit*.6,t+R*.5*noise(vec2(v*6./R+9.,1.))-R*.25);
        float ph=th/6.2832*3.+u/(R*2.75),x=fract(ph);vec2 e=vec2(-dd.y,dd.x);
        ply=sqrt(max(1.-(2.*x-1.)*(2.*x-1.),0.));
        tone=.9+.2*noise(vec2(u*.3/R,floor(ph)+seed+4.));fib=noise(vec2(y*7.+x*3.+floor(ph)*5.,u*.32/R))*.5+noise(vec2(y*17.+x*5.+floor(ph)*3.,u*.5/R))*.5;
        vec3 g=normalize(vec3(e*.86+dd*.5,0.));T=normalize(vec3(dd-e*.12,(2.*x-1.)*-.25));
        float dz=q.w>5.?(q.z-q.y)/l:q.y*4.*(1.-2.*c/l)/l;
        N=normalize(vec3(e*y*.72,sqrt(1.-y*y*.52))+g*(2.*x-1.)*.88-vec3(d*dz,0.)+vec3(e,0.)*(fib-.5)*.4);}}}
  // Paper: a fine tooth, and a dent where the thread pulls through.
  float g0=noise(p*2.1+seed)+.5*noise(p*5.3),gx=noise(p*2.1+seed+vec2(.35,0))+.5*noise(p*5.3+vec2(.5,0)),gy=noise(p*2.1+seed+vec2(0,.35))+.5*noise(p*5.3+vec2(0,.5));
  vec3 pn=vec3((g0-gx)*.085,(g0-gy)*.085,1.);float hole=0.;
  for(int i=0;i<${HOLES};i++){vec3 h=H[i];if(h.z<=0.)continue;vec2 a=p-h.xy;float r=length(a)*(1.+.22*(noise(a*1.2/R+h.xy)-.5));
    pn.xy+=a/max(r,.2)*h.z*(.07*smoothstep(R*3.2,R*1.7,r)*smoothstep(R*.9,R*1.7,r)-.2*smoothstep(R*1.5,R*.9,r));hole=max(hole,h.z*smoothstep(R*1.06,R*1.06-max(unit*1.3,R*.35),r));}
  pn=normalize(pn);
  float grit=hash(floor(p/unit)+seed)-.5,far=ground<0.?1.:0.;
  float k1=0.,k2=0.;if(by){k1=blot(p,ground,KEY,.26);k2=blot(p,ground,FILL,.75);}
  if(far>.5){float up=${DEEP.toFixed(1)};k1=max(k1*.92,.74*(1.-smoothstep(-2.4,2.6,box(p+KEY*up*1.15))));k2=max(k2,.9*(1.-smoothstep(-4.6,4.8,box(p+FILL*up))));}
  float lit=clamp(1.-(.6*k1+.17*k2)*(1.+grit*.08),0.,1.),occ=far>.5?1.-.3*exp(-max(edge,0.)/1.1):1.-.4*exp(-max(near,0.)/(R*.5));
  float lum=(.54+.68*max(dot(pn,L),0.))*lit*occ*(1.-.06*dot(p-vec2(10.),vec2(.0055,.0075)));
  vec3 base=paper*lum*(1.+(noise(p*vec2(.9,7.)+3.)-.5)*.02+grit*.012);
  if(bare<.5)base*=mix(1.,mix(1.05,.86,smoothstep(-.6,.6,dot(normalize(p-50.),vec2(.7)))),smoothstep(-.42,-.05,edge));   // cut edge
  float halo=exp(-max(near,0.)/(R*.32))*(.35+.65*noise(p*vec2(5.,5.)+seed))*.2;if(near<R*2.)base=mix(base,thread*1.15,halo*lit);
  base=mix(base,paper*vec3(.012,.008,.007),hole*.97);
  base*=mix(vec3(1),thread*1.3+.62,.12*exp(-max(near,0.)/(R*1.2)));                    // colour bounced from the thread
  // Thread: wrapped diffuse, dark valleys between plies, soft sheen along the fibres.
  float ts=cover>0.?1.-blot(p,top,KEY,.3)*.9:1.,df=dot(N,L),wrap=clamp((df+.5)/1.5,0.,1.);
  vec3 V=normalize(L+vec3(0,0,1));float sh=dot(T,V),sp=pow(max(1.-sh*sh,0.),3.)*pow(max(dot(N,V),0.),9.)*max(df,0.);
  float deep=ground<0.||card<.99?1.:smoothstep(-R*1.1,R*.7,z);
  float gap=smoothstep(0.,.78,ply);
  vec3 c=thread*tone*(.3+1.22*wrap*mix(.5,1.,ts))*mix(.46,1.04,gap)*(.66+.68*fib)*mix(.16,1.,deep);
  c+=(thread*.9+vec3(.16))*sp*.95*mix(.25,1.,ts)*gap*(.25+1.5*fib*fib)*mix(.3,1.,deep);
  c+=thread*thread*.22*(1.-abs(N.z));                                                  // light through the fibres at the edge
  // Loose fibres that stand off the thread.
  float d=max(near,0.),f=0.;
  for(int j=0;j<2;j++){float o=float(j)*7.3+sign(fv)*3.1,cell=floor(fu*.62+o),w=hash(vec2(cell,o)),bend=(w-.5)*2.6,x=(fu*.62+o-cell-.5)/.62-d*bend-d*d*(hash(vec2(o,cell))-.5)*.9;
    f=max(f,smoothstep(max(unit*.8,.05),unit*.15,abs(x-(w-.5)*.8))*smoothstep(R*(.8+3.4*w*w),0.,d)*step(.82,hash(vec2(cell+.5,o))));}
  f*=.5*step(near,90.);
  float veil=clamp((1.-lit*occ)*1.02,0.,.8),solid=bare>.5?0.:card,a=max(max(cover,f),max(solid,max(veil,hole*.95*(1.-far))));
  vec3 under=mix(vec3(.035,.028,.024),base,solid);under=mix(under,thread*.95,f*(1.-cover));
  gl_FragColor=vec4(pow(max(mix(under,c,cover),0.),vec3(.4545))*a,a);
}`

let gl, U, sheet
function boot() {
  if (sheet !== undefined) return !!gl
  sheet = document.createElement('canvas'); gl = sheet.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return false
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s }
  try {
    const p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0)
    U = Object.fromEntries(['res', 'unit', 'pad', 'seed', 'bare', 'R', 'B', 'S', 'Q', 'H', 'thread', 'paper'].map(n => [n, gl.getUniformLocation(p, n)]))
    sheet.addEventListener('webglcontextlost', () => { gl = null })
  } catch (e) { console.warn('threads-stitch: flat mark in use.', e.message); gl = null }
  return !!gl
}
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
function linear(css) { probe.fillStyle = '#000'; probe.fillStyle = css; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v / 255) ** 2.2) }

/* ---------- the element ---------- */
const PER = 210, HOLD = 4200, UNPICK = 70
class ThreadsStitch extends HTMLElement {
  static observedAttributes = ['size', 'seed', 'transparent', 'weight', 'stitches', 'spacing', 'height', 'thread']
  constructor() {
    super(); const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<style>:host{display:inline-block;line-height:0}:host([fit]){display:block;aspect-ratio:1}:host{position:relative}canvas{position:absolute;pointer-events:none}</style><canvas></canvas>'
    this.c = r.lastChild; this.g = this.c.getContext('2d'); this.S = new Float32Array(SEGS * 4); this.Q = new Float32Array(SEGS * 4); this.H = new Float32Array(HOLES * 3); this.raf = 0; this.seen = false
    this.onclick = () => this.again(); this.onpointermove = e => this.brush(e)
  }
  connectedCallback() {
    this.style.cursor = 'pointer'; this.setAttribute('role', 'img'); this.ariaLabel ||= 'A zigzag stitch in thread on paper'
    this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; this.fresh(this.hasAttribute('seed') ? +this.getAttribute('seed') : Math.random() * 1e9 | 0)
    this.wait = +this.getAttribute('delay') || 0; this.eye = new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; if (this.seen) this.wake() }); this.eye.observe(this); this.layout(); this.paint()
    if (this.hasAttribute('fit')) { this.fits = new ResizeObserver(() => { if (Math.abs(this.clientWidth - this.size) > .5) { this.layout(); this.paint() } }); this.fits.observe(this) }
  }
  disconnectedCallback() { this.eye.disconnect(); this.fits?.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0 }
  attributeChangedCallback(n, a, b) { if (!this.eye || a === b) return; if (n === 'thread') this.dye(); else if (n === 'stitches' || n === 'spacing' || n === 'height') this.reshape(); else { if (n === 'seed') this.fresh(+b); this.layout() }
    this.wake(); if (!this.raf) this.paint() }
  shape() { const v = n => this.hasAttribute(n) ? +this.getAttribute(n) : undefined; return { stitches: v('stitches'), spacing: v('spacing'), height: v('height') } }
  layout() {
    this.size = Math.max(8, this.hasAttribute('fit') ? this.clientWidth : +this.getAttribute('size') || 220); this.flat = this.size <= 32 || !boot(); this.pad = this.flat ? 0 : PAD
    const d = Math.min(devicePixelRatio || 1, 2), full = this.size * (1 + 2 * this.pad); if (!this.hasAttribute('fit')) this.style.width = this.style.height = this.size + 'px'; this.c.width = this.c.height = Math.round(full * d); this.c.style.width = this.c.style.height = full + 'px'; this.c.style.left = this.c.style.top = -this.size * this.pad + 'px'
    this.R = Math.max(THIN, 58 / this.size) * (+this.getAttribute('weight') || 1); this.dye()
  }
  dye() {
    const s = getComputedStyle(this); this.css = [this.getAttribute('thread') || s.getPropertyValue('--rust').trim() || '#af2f12', s.getPropertyValue('--card').trim() || '#fff']; this.rgb = this.css.map(linear); this.rgb[1] = this.rgb[1].map(v => v * .925)
  }
  fresh(seed) {
    const inline = this.hasAttribute('across'); this.m = generate(seed, this.shape())
    if (inline) for (let i = 0; i < 400; i++) { const y = this.m.points.reduce((a, q) => a + q.y, 0) / this.m.points.length; if (this.m.horizontal && Math.abs(y - 50) < 5) break; this.m = generate(seed = seed + 7919 | 0, this.shape()) }
    const p = this.m.points, r = rand(seed ^ 0x5bd1); this.sway = p.map(() => (r() - .5) * 2)
    this.at = this.calm ? p.length - 1 : 0; this.phase = this.calm ? 'hold' : 'sew'; this.t = 0; this.holes = p.map(() => this.calm ? 1 : 0); this.born = p.map(() => this.calm ? 9000 : 0)
    // The loose end: a chain that hangs from wherever the thread is, and settles into the generator's own tail.
    this.curve = this.tailCurve(rand(seed ^ 0x7a11)); this.link = this.curve.link; const from = this.calm ? p.at(-1) : p[0]
    this.rope = this.curve.map(q => { const x = from.x + q.x, y = from.y + q.y; return { x, y, px: x, py: y, z: THIN } }); this.quiet = 0
  }
  reshape() {                                                           // new proportions on the same seed, shown finished; the loose end swings after
    if (!this.m) return; const seed = this.m.seed, r = rand(seed ^ 0x5bd1), p = (this.m = generate(seed, this.shape())).points; this.sway = p.map(() => (r() - .5) * 2)
    this.curve = this.tailCurve(rand(seed ^ 0x7a11)); this.link = this.curve.link; this.at = p.length - 1; this.holes = p.map(() => 1); this.born = p.map(() => 9000); this.phase = 'hold'; this.t = this.quiet = this.wait = 0
    if (this.calm) { const a = p.at(-1); this.rope.forEach((q, i) => { q.x = q.px = a.x + this.curve[i].x; q.y = q.py = a.y + this.curve[i].y }) }
  }
  tailCurve(r) {                                                        // where the loose end lies when nothing pulls on it, from its anchor
    // The loose end leaves the card on the side that the seam points to.
    const l = this.m.points.at(-1), a = this.m.tail[0], h = this.m.horizontal, bend = (r() < .5 ? -1 : 1) * (3 + r() * 4), P = [], inline = this.hasAttribute('across'), away = inline ? 94 + r() * 4 : 107 + r() * 11, side = (r() - .5) * (inline ? 12 : 26)
    if (inline) Object.assign(a, { x: l.x + 7, y: l.y + (50 - l.y) * .3 })
    const b = h ? { x: away, y: l.y + side + 5 } : { x: l.x + side, y: away }
    for (let i = 0; i <= 60; i++) { const q = i / 60, dx = b.x - l.x, dy = b.y - l.y, n = Math.hypot(dx, dy) || 1, c = Math.sin(q * 5.2) * bend * (.35 + q * .65); P.push({ x: 2 * (1 - q) * q * (a.x - l.x) * .9 + q * q * dx - dy / n * c, y: 2 * (1 - q) * q * (a.y - l.y) * .9 + q * q * dy + dx / n * c }) }
    const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y))
    const out = Array.from({ length: ROPE }, (_, k) => { const d = k / (ROPE - 1) * len.at(-1); let i = 1; while (i < 60 && len[i] < d) i++; const t = clamp((d - len[i - 1]) / (len[i] - len[i - 1])); return { x: mix(P[i - 1].x, P[i].x, t), y: mix(P[i - 1].y, P[i].y, t) } })
    out.link = len.at(-1) / (ROPE - 1); return out
  }
  again() { if (this.calm) { this.fresh(Math.random() * 1e9 | 0); this.paint(); return } if (this.phase !== 'unpick') { this.phase = 'unpick'; this.t = 0 } this.wake() }
  brush(e) {                                                            // the pointer pushes the loose end about
    const b = this.getBoundingClientRect(), k = 100 / b.width, x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k; if (this.flat || this.calm) return
    this.rope.forEach((n, i) => { const w = Math.exp(-((n.x - x) ** 2 + (n.y - y) ** 2) / 90) * i / ROPE; n.px -= clamp(e.movementX * k, -6, 6) * w * .3; n.py -= clamp(e.movementY * k, -6, 6) * w * .3; n.z += w * 1.2 }); this.quiet = 0; this.wake()
  }
  wake() { clearTimeout(this.nap); if (!this.raf && this.seen && !this.calm) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)) } }
  tick(now) {
    this.raf = 0; if (!this.seen) return; const ms = clamp(now - this.last, 0, 48); this.last = now
    if (this.wait > 0) this.wait -= ms; else this.step(ms)
    const asleep = this.phase === 'hold' && this.quiet > 30; this.paint(asleep)
    if (asleep) { clearTimeout(this.nap); this.nap = setTimeout(() => { this.t = HOLD; this.wake() }, Math.max(0, HOLD - this.t)); if (this.t < HOLD) return }
    this.raf = requestAnimationFrame(t => this.tick(t))
  }
  step(ms) {
    const p = this.m.points, n = p.length - 1, R = this.R; this.t += ms
    if (this.phase === 'sew') { this.at = Math.min(n, this.t / PER); if (this.t > n * PER + 200) { this.phase = 'hold'; this.t = 0; this.quiet = 0 } }
    else if (this.phase === 'hold') { if (this.t >= HOLD && !this.hasAttribute('seed')) { this.phase = 'unpick'; this.t = 0 } }
    else if (this.phase === 'unpick') { this.at = Math.max(0, this.at - ms / UNPICK); if (!this.at) { this.phase = 'heal'; this.t = 0 } }
    else { this.holes = this.holes.map(h => Math.max(0, h - ms / 420)); if (this.t > 460) { this.fresh(this.hasAttribute('seed') ? +this.getAttribute('seed') : Math.random() * 1e9 | 0); return } }
    for (let i = 0; i <= n; i++) if (this.at >= i - .02 && this.phase !== 'heal') { this.holes[i] = 1; this.born[i] += ms }else this.born[i] = 0
    const lead = this.lead(), rope = this.rope, settle = this.phase === 'hold' ? .03 : .008, sub = 2; let move = 0
    for (let s = 0; s < sub; s++) {
      for (let i = 1; i < ROPE; i++) { const q = rope[i], c = this.curve[i], r = { x: lead.x + c.x, y: lead.y + c.y }, vx = (q.x - q.px) * .86, vy = (q.y - q.py) * .86; q.px = q.x; q.py = q.y; q.x += vx + (r.x - q.x) * settle; q.y += vy + (r.y - q.y) * settle; const v = Math.hypot(vx, vy); move = Math.max(move, v); const o = this.hasAttribute('transparent') ? 0 : Math.max(-q.x, q.x - 100, -q.y, q.y - 100); q.z = mix(q.z, R * .95 - DEEP * .8 * smooth(o / 9) + Math.min(4, v * 4) + (i > 1) * .45 * Math.sin(i * 1.1) ** 2, .12) }
      rope[0].x = lead.x; rope[0].y = lead.y; rope[0].z = lead.z
      for (let k = 0; k < 8; k++) for (let i = 1; i < ROPE; i++) { const a = rope[i - 1], b = rope[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, f = (d - this.link) / d, w = i === 1 ? 1 : .5; b.x -= dx * f * w; b.y -= dy * f * w; if (i > 1) { a.x += dx * f * .5; a.y += dy * f * .5 } if (i > 1) { const e = rope[i - 2], ex = b.x - e.x, ey = b.y - e.y, D = Math.hypot(ex, ey) || .01, want = this.link * 1.86; if (D < want) { const h = (D - want) / D * .22; b.x -= ex * h; b.y -= ey * h; if (i > 2) { e.x += ex * h; e.y += ey * h } } } }
    }
    this.quiet = move < .004 ? this.quiet + 1 : 0
  }
  lead() { const p = this.m.points, R = this.R, i = Math.min(p.length - 2, Math.floor(this.at)), k = smooth((this.at - i) / .72), a = p[i], b = p[i + 1]; return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: R * .9 + Math.sin(k * Math.PI) * 5 - (k >= 1 || k <= 0 ? R * 1.3 : 0) } }
  paint(fine = this.calm || (this.phase === 'hold' && this.quiet > 30)) {
    if (this.flat) return this.paintFlat()
    if (!gl) { this.flat = true; return this.paintFlat() }
    const { S, Q, H, m } = this, p = m.points, whole = Math.min(p.length - 1, Math.floor(this.at + .28)), lead = this.lead(); let n = 0, u = 0
    Q.fill(-1); H.fill(0)
    const put = (a, b, y, z, w) => { S.set([a.x, a.y, b.x, b.y], n * 4); Q.set([u, y, z, w], n * 4); u += Math.hypot(b.x - a.x, b.y - a.y); n++ }
    for (let i = 0; i < whole; i++) {                                    // each stitch is pulled tight after the needle goes through
      const t = this.born[i + 1] / 1000, slack = t > 1.6 ? 0 : Math.exp(-t * 7) * Math.cos(t * 17); put(p[i], p[i + 1], this.R * (.2 + 1.15 * Math.abs(this.sway[i])) + Math.abs(slack) * 4, slack * 3.2 * (i % 2 ? 1 : -1) + this.sway[i] * .3, 0)
    }
    if (whole < p.length - 1 && this.at > 0 && Math.hypot(lead.x - p[whole].x, lead.y - p[whole].y) > .3) put(p[whole], lead, -this.R, lead.z, 10)
    if (this.phase !== 'heal') { const q = this.rope, turn = i => { if (i < 1 || i > ROPE - 2) return 0; const a = q[i - 1], b = q[i], c = q[i + 1], x = b.x - a.x, y = b.y - a.y, X = c.x - b.x, Y = c.y - b.y; return Math.atan2(x * Y - y * X, x * X + y * Y) }
      for (let i = 1; i < ROPE; i++) put(q[i - 1], q[i], q[i - 1].z, q[i].z, (i === ROPE - 1 ? 20 : 10) - clamp(this.link * (turn(i - 1) + turn(i)) / 16, -1.5, 1.5)) }
    p.forEach((q, i) => i < HOLES && H.set([q.x, q.y, this.holes[i]], i * 3))
    const w = this.c.width, px = Math.round(fine ? Math.min(w * 2, Math.max(w, 1900)) : Math.min(w, 1000))   // lighter while it moves, sharp when it stops
    let x0 = 1e3, y0 = 1e3, x1 = -1e3, y1 = -1e3; for (let i = 0; i < n * 4; i += 2) { x0 = Math.min(x0, S[i]); x1 = Math.max(x1, S[i]); y0 = Math.min(y0, S[i + 1]); y1 = Math.max(y1, S[i + 1]) }
    if (sheet.width < px) sheet.width = sheet.height = px
    gl.viewport(0, 0, px, px); gl.uniform2f(U.res, px, px); gl.uniform1f(U.unit, 100 * (1 + 2 * this.pad) / px); gl.uniform1f(U.pad, 100 * this.pad); gl.uniform1f(U.R, this.R); gl.uniform4f(U.B, x0 - 9, y0 - 6, x1 + 9, y1 + 11); gl.uniform1f(U.seed, m.seed % 97); gl.uniform1f(U.bare, this.hasAttribute('transparent') ? 1 : 0)
    gl.uniform4fv(U.S, S); gl.uniform4fv(U.Q, Q); gl.uniform3fv(U.H, H); gl.uniform3fv(U.thread, this.rgb[0]); gl.uniform3fv(U.paper, this.rgb[1]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.g.clearRect(0, 0, w, w); this.g.imageSmoothingQuality = 'high'; this.g.drawImage(sheet, 0, sheet.height - px, px, px, 0, 0, w, w)
  }
  paintFlat() {
    const g = this.g, w = this.c.width, k = w / 100, d = w / this.size, pts = [...this.m.points, ...this.m.tail], end = this.at + (this.phase === 'hold' ? 2 : 0); g.clearRect(0, 0, w, w)
    if (!this.hasAttribute('transparent')) { g.fillStyle = this.css[1]; g.fillRect(0, 0, w, w) }
    g.strokeStyle = this.css[0]; g.lineCap = g.lineJoin = 'round'; g.lineWidth = (this.size <= 20 ? 1.4 : 1.1) * d; g.beginPath(); g.moveTo(pts[0].x * k, pts[0].y * k)
    for (let i = 1; i < pts.length && end > i - 1; i++) { const t = clamp(end - i + 1), a = pts[i - 1], b = pts[i]; g.lineTo(mix(a.x, b.x, t) * k, mix(a.y, b.y, t) * k) } g.stroke()
  }
}
customElements.get('threads-stitch') || customElements.define('threads-stitch', ThreadsStitch)
}
