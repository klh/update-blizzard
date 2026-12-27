// The update blizzard. No libraries. Three parts: data, curve, pictures.
const $=id=>document.getElementById(id)
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim()
const SKY=css('--sky'),SNOW=css('--snow'),INK=css('--ink'),SOOT=css('--soot'),HOT=css('--hot')
const still=matchMedia('(prefers-reduced-motion:reduce)').matches
const TAU=Math.PI*2,DAY=864e5,YEAR=365.25*DAY,T0=Date.UTC(2024,0,1)
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>1-(1-t)**3
const comma=n=>Math.round(n).toLocaleString('en')
const day=(d,o)=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC',...o})

/* ---------- data ----------
   The CSV files are the saved copy. The page draws from them at once, then asks the sources for
   newer counts and keeps those for six hours. If a source is down or answers oddly, the saved copy stays. */
const EIGHT=['npmjs.org','proxy.golang.org','repo1.maven.org','nuget.org','pypi.org','packagist.org','crates.io','rubygems.org']
const EIGHT_FROM=Date.UTC(2026,9,23)
const csv=async f=>(await (await fetch('data/'+f)).text()).trim().split('\n').slice(1).map(r=>r.split(','))
const D={cost:{},months:[],asOf:0,counts:[],eightThen:0,eightNow:0,eightAt:0,read:Date.now(),live:false}
async function saved(){
  const [m,v,e,k]=await Promise.all(['cve_monthly.csv','package_versions_all_registries.csv','eight_registries.csv','cost_inputs.csv'].map(csv))
  for(const r of k)D.cost[r[0]]=+r[1]
  D.months=m.map(r=>+r[1]);D.asOf=Date.UTC(2026,11,27,12)
  D.counts=v.map(r=>[Date.parse(r[0]),+r[1]])
  D.eightThen=e.reduce((a,r)=>a+ +r[1],0);D.eightNow=e.reduce((a,r)=>a+ +r[2],0);D.eightAt=Date.UTC(2026,11,27)
}
const ask=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(u+' '+r.status);return r.json()}
async function askCves(){
  const now=new Date().getUTCFullYear(),years=[2024,2025,2026,2027,2028].filter(y=>y<=now)
  const got=await Promise.all(years.map(y=>ask(`https://cve.icu/data/cve_${y}.json`)))
  const months=got.flatMap(g=>Array.from({length:12},(_,i)=>+g.date_data.monthly_distribution[i+1]||0))
  const asOf=Date.parse(got.at(-1).processing_stats.processed_at+'Z')
  return {months:months.slice(0,monthOf(asOf)+1),asOf}
}
async function askReleases(){
  let all=[]
  for(let p=1;p<=6;p++){const r=await ask('https://packages.ecosyste.ms/api/v1/registries?page='+p);all=all.concat(r);if(r.length<100)break}
  const eight=EIGHT.map(n=>all.find(r=>r.name===n)?.versions_count)
  return {total:all.reduce((a,r)=>a+(+r.versions_count||0),0)/1e6,eight:eight.every(Boolean)?eight.reduce((a,b)=>a+b):0,at:Date.now()}
}
const monthOf=ms=>{const d=new Date(ms);return (d.getUTCFullYear()-2024)*12+d.getUTCMonth()}
async function cached(name,get){
  const key='blizzard:'+name
  try{const c=JSON.parse(localStorage.getItem(key));if(c&&Date.now()-c.t<6*36e5){D.read=Math.min(D.read,c.t);return c.v}}catch{}
  const v=await get()
  try{localStorage.setItem(key,JSON.stringify({t:Date.now(),v}))}catch{}
  return v
}
async function refresh(){
  const [c,r]=await Promise.allSettled([cached('cves',askCves),cached('releases',askReleases)])
  let cves=false,rel=false
  // Counts can be corrected a little downwards, but a big drop or a gap means a broken answer.
  if(c.status==='fulfilled'){
    const v=c.value,sum=a=>a.slice(0,36).reduce((p,q)=>p+q,0)
    if(v.asOf>=D.asOf-2*DAY&&v.months.length>=36&&v.months.every((n,i)=>Number.isFinite(n)&&(n>0||i===v.months.length-1))&&sum(v.months)>sum(D.months)*.98){D.months=v.months;D.asOf=v.asOf;cves=true}
  }
  if(r.status==='fulfilled'){
    const v=r.value,last=D.counts.at(-1)
    if(v.total>last[1]*.99&&v.total<last[1]*20){
      if(v.at-last[0]<2*DAY)D.counts[D.counts.length-1]=[v.at,v.total];else D.counts.push([v.at,v.total])
      if(v.eight>D.eightThen){D.eightNow=v.eight;D.eightAt=v.at}
      rel=true
    }
  }
  D.live=cves&&rel?'both':cves?'cves':rel?'releases':false
}

/* ---------- curve ----------
   Least squares for a*exp(b*t): a has a closed form for each b, so search b alone. */
function fit(t,y){
  const sse=b=>{let p=0,q=0,s=0;for(let i=0;i<t.length;i++){const e=Math.exp(b*t[i]);p+=y[i]*e;q+=e*e}
    const a=p/q;for(let i=0;i<t.length;i++)s+=(y[i]-a*Math.exp(b*t[i]))**2;return [s,a]}
  let lo=-1,hi=3
  for(let i=0;i<120;i++){const m=lo+(hi-lo)/3,k=hi-(hi-lo)/3;sse(m)[0]<sse(k)[0]?hi=k:lo=m}
  const b=(lo+hi)/2,[s,a]=sse(b),mean=y.reduce((p,c)=>p+c,0)/y.length
  return {at:x=>a*Math.exp(b*x),year:Math.exp(b),r2:1-s/y.reduce((p,c)=>p+(c-mean)**2,0)}
}
const complete=()=>Math.min(59,monthOf(D.asOf))                     // months fully counted
function fitMonths(n){
  const f=fit(D.months.slice(0,n).map((_,i)=>i/12),D.months.slice(0,n));const sum=from=>{let s=0;for(let m=from;m<from+12;m++)s+=f.at(m/12);return s}
  return {...f,y27:sum(36),y28:sum(48)}
}
const yr=ms=>(ms-T0)/YEAR
function releaseTotals(){
  const c=D.counts,at=ms=>{                                           // constant growth between counts
    let i=c.findIndex(p=>p[0]>=ms);if(i<0)return c.at(-1)[1];if(!i)return c[0][1]
    const [a,b]=[c[i-1],c[i]];return Math.exp(mix(Math.log(a[1]),Math.log(b[1]),(ms-a[0])/(b[0]-a[0])))}
  const recent=c.filter(p=>p[0]>=Date.UTC(2026,0,1)),f=fit(recent.map(p=>yr(p[0])),recent.map(p=>p[1]))
  return [c[0][1],at(Date.UTC(2024,11,31)),at(Date.UTC(2025,11,31)),at(Date.UTC(2026,11,31)),f.at(yr(Date.UTC(2027,11,31))),f.at(yr(Date.UTC(2028,11,31)))]
}
const about=v=>'~'+comma(v>=1e5?Math.round(v/1e4)*1e4:Math.round(v/5e3)*5e3)
const perSecond=()=>(D.eightNow-D.eightThen)/((D.eightAt-EIGHT_FROM)/1000)

/* ---------- drawing helpers ---------- */
function sheet(id){                                                   // a canvas that knows its size
  const c=$(id),g=c.getContext('2d'),s={c,g,w:0,h:0,size(){
    const r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);s.w=r.width;s.h=r.height
    c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);g.setTransform(d,0,0,d,0,0);s.d=d}}
  s.size();return s
}
const watch=(el,cb)=>new IntersectionObserver(e=>cb(e.at(-1).isIntersecting)).observe(el)
function grain(){
  const c=document.createElement('canvas');c.width=c.height=180;const g=c.getContext('2d'),p=g.createImageData(180,180)
  for(let i=0;i<p.data.length;i+=4){const v=Math.random()<.5?0:255;p.data[i]=p.data[i+1]=p.data[i+2]=v;p.data[i+3]=Math.random()*30}
  g.putImageData(p,0,0);document.documentElement.style.setProperty('--grain',`url(${c.toDataURL()}) 0 0/120px`)
}

/* Dots are stamped from small ready-made images. Thousands of vector circles per frame are slow on most graphics chips. */
const stamps=new Map
function stampOf(r,col,open,d){
  r=Math.round(r*d*8)/8;const key=r+col+open;let s=stamps.get(key);if(s)return s
  if(stamps.size>400)stamps.clear()
  const line=open?Math.max(.7*d,r*.5):0,px=Math.ceil(r*2+line)+3,c=document.createElement('canvas');c.width=c.height=px
  const g=c.getContext('2d');g.beginPath();g.arc(px/2,px/2,r,0,TAU);if(open){g.strokeStyle=col;g.lineWidth=line;g.stroke()}else{g.fillStyle=col;g.fill()}
  s={c,w:px/d,h:px/d/2};stamps.set(key,s);return s
}

/* One layer of a drift: a slowly turning superellipse seen at an angle, with wind in its edge.
   Units match the poster: half width 98. The layer's mean height is always k*gap. */
const N=64,COS=[],SIN=[];for(let i=0;i<=N;i++){COS.push(Math.cos(i/N*TAU));SIN.push(Math.sin(i/N*TAU))}
function layer(h,seed,turn,X,Y){
  const t=h/450,e=2/(3.4-Math.min(t*1.6,1)),rot=.1+1.15*t+turn,c=Math.cos(rot),s=Math.sin(rot)
  const w=.93+.07*Math.cos(h/62+seed),amp=Math.min(9,h*.16),sway=17*Math.sin(h/78+seed)*Math.min(1,h/60)
  let mx=1,my=.001
  for(let i=0;i<=N;i++){const x=Math.sign(COS[i])*Math.abs(COS[i])**e,y=Math.sign(SIN[i])*Math.abs(SIN[i])**e
    X[i]=(x*c-y*s)*w;Y[i]=(x*s+y*c)*w;mx=Math.max(mx,Math.abs(X[i]));my=Math.max(my,Math.abs(Y[i]))}
  for(let i=0;i<=N;i++){const a=i/N*TAU,y=Y[i]/Math.max(1,my)
    const wave=amp*(Math.sin(2*a+h/48+seed*1.7)*.62+Math.sin(3*a-h/70+seed)*.38)
    X[i]=X[i]/mx*98+sway+y*12;Y[i]=-h-wave+y*37}
}
function dots(g,X,Y,step,stamp,ox,oy,k,front){                            // evenly spaced dots along a layer
  let l0=0,r0=0;if(front)for(let i=1;i<N;i++){if(X[i]<X[l0])l0=i;if(X[i]>X[r0])r0=i}
  const slope=front?(Y[r0]-Y[l0])/(X[r0]-X[l0]):0
  let all=0;for(let i=0;i<N;i++)all+=Math.hypot(X[i+1]-X[i],Y[i+1]-Y[i])
  step=all/Math.max(3,Math.round(all/step));let left=0,put=0;const most=Math.round(all/step)
  for(let i=0;i<N;i++){const dx=X[i+1]-X[i],dy=Y[i+1]-Y[i],l=Math.hypot(dx,dy)||1e-6
    while(left<l&&put<most){put++;const q=left/l,u=X[i]+dx*q,v=Y[i]+dy*q;left+=step
      if(front&&v<Y[l0]+(u-X[l0])*slope-1)continue                     // the layer above hides the back half
      g.drawImage(stamp.c,ox+u*k-stamp.h,oy+v*k-stamp.h,stamp.w,stamp.w)}
    left-=l}
}
const LX=new Float32Array(N+1),LY=new Float32Array(N+1),CX=new Float32Array(N+1),CY=new Float32Array(N+1)
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
const blend=(a,b,t)=>{if(t<=0)return a;if(t>=1)return b;const p=rgb(a),q=rgb(b);return `rgb(${p.map((v,i)=>Math.round(mix(v,q[i],t))).join()})`}
/* A stack grown to c layers of `goal`; c moves smoothly and the snow cap rides on it.
   Layers up to `dark` are last year's. Layers above `solid` are projected and drawn as rings. */
function drawStack(g,o){
  const {x,y,k,c,goal,dark=0,solid=1e9,gap,step,r,fg,bg,seed=.4,turn=0,fall=130,air=1}=o,reach=3.6
  const face=(col,X,Y,w)=>{g.beginPath();for(let i=0;i<N;i+=2)g.lineTo(x+X[i]*k,y+Y[i]*k);g.closePath();g.fillStyle=g.strokeStyle=col;g.lineWidth=w;g.lineJoin='round';g.fill();g.stroke()}
  const d=g.getTransform().a
  const ink=(X,Y,t,open,a=1,front=false)=>{g.globalAlpha=a;dots(g,X,Y,step,stampOf(r*k,blend(fg,HOT,Math.round(t*8)/8),open,d),x,y,k,front);g.globalAlpha=1}
  const whole=Math.floor(c+1e-6)
  for(let i=1;i<=whole;i++){const t=clamp(dark-i+1);layer(i*gap,seed,turn,LX,LY);face(blend(bg,SOOT,t),LX,LY,gap*k*(t>.5?.95:.5));ink(LX,LY,t,i>solid,1,i<whole)}
  layer(c*gap,seed,turn,CX,CY);let mx=0,my=0;for(let i=0;i<N;i++){mx+=CX[i]/N;my+=CY[i]/N}
  if(c>whole+.02)face(bg,CX,CY,gap*k*.3)
  const px=mx+41*Math.cos(seed*2.1+turn),py=my-30-4*Math.sin(seed)
  for(let j=1;j<8;j++){const u=j/8,v=u**.8;for(let i=0;i<=N;i++){LX[i]=mix(CX[i],px,v);LY[i]=mix(CY[i],py,v)-9*Math.sin(Math.PI*u)}
    face(bg,LX,LY,gap*k*.4);ink(LX,LY,0,c>solid)}
  for(let i=whole+1;i<=goal;i++){                                       // layers still in the air land without a jolt
    const f=1-(i-c)/reach;if(f<=0)break
    layer(i*gap,seed,turn,LX,LY);const up=fall*(1-f)**1.7;for(let j=0;j<=N;j++)LY[j]-=up
    ink(LX,LY,clamp(dark-i+1),i>solid,air*clamp(f*1.8))}
}

/* ---------- 1. the storm: real release rate, landing on real letters ---------- */
function storm(){
  const s=sheet('snow'),h1=document.querySelector('h1'),spans=[...h1.children],hero=$('hero')
  let mask,mw,mh,settled,flakes=[],on=true,last=0,wind=0,want=0,px=null,born=performance.now(),made=0,ridge=[]
  const ground=(x,j,t)=>s.h*(.80+j*.021+j*j*.0016)-s.h*(.085-.004*j)*Math.exp(-(((x/s.w-.70+.012*j)/.30)**2))-s.h*.02*Math.sin(x/s.w*4.2+j*.34+t*.12)+4*Math.sin(x/90+j*.8-t*.35)
  function letters(g){
    const cs=getComputedStyle(h1),fs=parseFloat(cs.fontSize);g.font=`300 ${fs}px "Inter Display"`;if('letterSpacing' in g)g.letterSpacing=cs.letterSpacing;g.textBaseline='alphabetic'
    const base=hero.getBoundingClientRect()
    for(const sp of spans){const r=sp.getBoundingClientRect(),m=g.measureText('x'),lh=parseFloat(cs.lineHeight)
      g.fillText(sp.textContent,r.left-base.left,r.top-base.top+lh/2+(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2)}
  }
  function setup(){
    s.size();mw=Math.ceil(s.w);mh=Math.ceil(s.h)
    const c=new OffscreenCanvas(mw,mh),g=c.getContext('2d',{willReadFrequently:true});letters(g)
    const a=g.getImageData(0,0,mw,mh).data;mask=new Uint8Array(mw*mh);for(let i=0;i<mask.length;i++)mask[i]=a[i*4+3]>110?1:0
    settled=document.createElement('canvas');settled.width=s.c.width;settled.height=s.c.height
    settled.getContext('2d').setTransform(s.d,0,0,s.d,0,0);flakes=[]
    for(let i=0;i<Math.min(900,mw*.85);i++){const f=flake();if(s.w<700)f.r*=.6;f.y=0;for(let k=0;k<mh;k+=2){f.y=k;if(hit(f)){land(f);break}}}
    if(!still)for(let i=0;i<20;i++){const f=flake();f.y=Math.random()*mh*.75;if(!mask[(f.y|0)*mw+(f.x|0)])flakes.push(f)}
    h1.classList.add('drawn')
  }
  const flake=()=>{const r=mix(1.7,4.4,Math.random()**1.7)*(s.w<700?.8:1.1);return {x:Math.random()*mw,y:-8,r,v:mix(38,92,r/4.2),p:Math.random()*TAU}}
  const hit=f=>{const x=f.x|0,y=(f.y+f.r)|0;return x>1&&x<mw-2&&y>0&&y<mh&&mask[y*mw+x]===1}
  const deep=(x,y)=>{let d=0;while(d<14&&y+d<mh&&x>1&&x<mw-2&&!mask[(y+d)*mw+x])d++;return d}
  function land(f){
    // A flake rolls towards the lower side, so snow gathers in soft caps instead of spikes.
    for(let i=0;i<14;i++){const y=(f.y+f.r)|0,o=Math.max(2,f.r*1.1)|0,L=deep((f.x-o)|0,y),R=deep((f.x+o)|0,y);if(Math.max(L,R)<2)break
      f.x+=L===R?(Math.random()<.5?-o:o):L>R?-o:o;for(let d=0;d<12&&!hit(f);d++)f.y++;if(!hit(f))return}
    const g=settled.getContext('2d');g.fillStyle='#fff';g.beginPath();g.arc(f.x,f.y,f.r,0,TAU);g.fill()
    const r=Math.max(1,f.r*.62);for(let y=-r|0;y<=r;y++)for(let x=-r|0;x<=r;x++){const X=(f.x+x)|0,Y=(f.y+y)|0;if(X>=0&&X<mw&&Y>=0&&Y<mh&&x*x+y*y<=r*r)mask[Y*mw+X]=1}
  }
  function paint(t){
    const g=s.g;g.fillStyle=SKY;g.fillRect(0,0,s.w,s.h);g.fillStyle=SNOW;letters(g);g.drawImage(settled,0,0,s.w,s.h)
    g.fillStyle='#fff';g.beginPath();for(const f of flakes){g.moveTo(f.x+f.r,f.y);g.arc(f.x,f.y,f.r,0,TAU)}g.fill()
    const step=s.w<700?11:14
    for(let j=0;j<13;j++){const r=1.3+j*.17
      g.beginPath();g.moveTo(-9,s.h+9);for(let x=-9;x<=s.w+18;x+=9)g.lineTo(x,ground(x,j,t));g.lineTo(s.w+18,s.h+9);g.fillStyle=SKY;g.fill()
      g.beginPath();for(let x=(j%2)*step/2-((t*3)%step);x<s.w+step;x+=step*(1+j*.045)){const y=ground(x,j,t);g.moveTo(x+r,y);g.arc(x,y,r,0,TAU)}g.fillStyle=SNOW;g.fill()}
  }
  function frame(now){
    if(!on)return
    const dt=Math.min(.05,(now-last)/1000||0);last=now;wind+=(want-wind)*dt*2.4;want*=1-dt*.9
    const due=Math.floor((now-born)/1000*perSecond());for(let i=0;made<due;made++,i++)if(i<6)flakes.push(flake())
    $('since').textContent=comma(due);if(due>9)$('live').classList.add('on')
    flakes=flakes.filter(f=>{f.y+=f.v*dt;f.x+=(Math.sin(now/900+f.p)*9+wind*(.5+f.r/4))*dt;if(f.x<-9)f.x=mw+8;if(f.x>mw+9)f.x=-8
      if(hit(f)){land(f);return false}return f.y<ground(f.x,0,now/1000)+f.r})
    paint(now/1000);requestAnimationFrame(frame)
  }
  hero.addEventListener('pointermove',e=>{if(px!==null)want=clamp(want+(e.clientX-px)*5,-420,420);px=e.clientX},{passive:true})
  hero.addEventListener('pointerleave',()=>px=null)
  setup();paint(0)
  if(!still){$('live').hidden=false;watch(hero,v=>{const was=on;on=v;if(v&&!was){last=performance.now();requestAnimationFrame(frame)}});last=performance.now();requestAnimationFrame(frame)}
  let w=s.w;return ()=>{const r=s.c.getBoundingClientRect();if(r.width!==w||Math.abs(r.height-s.h)>120){w=r.width;setup();if(still||!on)paint(0)}}
}

/* ---------- 2. one stack, five years: scroll drops the layers, the camera pulls back ---------- */
let story=[]
const LAYER=1e4
function tell(){
  const m=D.months,sum=i=>m.slice(i*12,i*12+12).reduce((a,b)=>a+b,0),full=new Date(D.asOf).getUTCFullYear()>2026
  const f=fitMonths(complete()),v=[sum(0),sum(1),sum(2),f.y27,f.y28],n=complete()
  story=[
    {year:2024,text:'A record at the time.',key:'One layer is 10,000 CVEs.'},
    {year:2025,text:`${Math.round((v[1]/v[0]-1)*100)}% more than 2024.`,key:'Black shows the year before.'},
    {year:2026,text:`${full?'':'Up to '+day(D.asOf)+'. '}${(v[2]/v[1]).toFixed(1)} times 2025.`,key:'Black shows the year before.'},
    {year:2027,text:`Projected from the last ${n} months.`,key:'Open dots are projected.',open:true},
    {year:2028,text:'The same curve, one year on.',key:'Open dots are projected.',open:true}]
  story.forEach((s,i)=>{s.v=v[i];s.n=Math.round(s.v/LAYER);s.from=i?v[i-1]:s.v;s.dark=i?story[i-1].n:0;s.solid=i<3?1e9:i===3?s.dark:0})
  const li=document.querySelectorAll('.facts li')
  story.forEach((s,i)=>li[i].textContent=`${s.year}: ${s.open?about(s.v).replace('~','about '):comma(s.v)} CVEs. ${i>1?s.text:''}`)
}
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
function stage(){
  const s=sheet('stack'),el=$('stage'),read=el.querySelector('.read'),REST=.3,SPAN=4+REST;let shown='',cam=null,raf=0,on=false,last=0
  const at=()=>{const r=el.getBoundingClientRect(),room=r.height-innerHeight;return still||room<9?SPAN:clamp(-r.top/room)*SPAN}
  function draw(now=performance.now()){
    raf=0;const goal=at(),dt=Math.min(.05,(now-last)/1000);last=now
    cam=cam===null||still?goal:goal+(cam-goal)*Math.exp(-dt/.16);if(Math.abs(goal-cam)<.0004)cam=goal
    // 2024 is already standing when the section arrives. Each later year gets one unit of scroll.
    const u=Math.max(0,cam-REST),i=u<=0?0:Math.min(4,1+Math.floor(u)),q=i?clamp(u-(i-1)):1,p=story[i]
    const drop=i?smooth((q-.14)/.7):1,c=mix(p.dark,p.n,drop),tall=mix(Math.max(p.dark,9),Math.max(p.n,9),drop)
    const dark=i?mix(story[i-1].dark,p.dark,smooth(q/.2)):0
    const phone=s.w<800,gap=6.1,top=phone?read.getBoundingClientRect().bottom-s.c.getBoundingClientRect().top+30:s.h*.09
    const room=s.h*(phone?.95:.92)-top,wide=phone?s.w*.36:s.w*.17
    const k=Math.min(wide/118,room/(tall*gap+92),4.4),x=phone?s.w*.44:s.w*.755,y=s.h*(phone?.95:.92)-44*k
    const g=s.g;g.fillStyle=SKY;g.fillRect(0,0,s.w,s.h)
    drawStack(g,{x,y,k,c,goal:p.n,dark,solid:p.solid,gap,step:Math.max(6.2,3.9/k),r:Math.max(1.85,1.15/k),fg:SNOW,bg:SKY,turn:cam*.36,air:smooth(q/.16),fall:Math.min(150,room/k*.4)})
    // Heights of earlier years stay in view as the camera pulls back.
    g.font=`500 ${phone?13:15}px Inter,sans-serif`;g.fillStyle=SNOW;g.textBaseline='middle';let below=1e9
    for(let j=i-1;j>=0;j--){const h=y-story[j].n*gap*k,lx=x+(phone?116:122)*k;if(j<i-1&&Math.abs(h-below)<17)continue;below=h
      g.globalAlpha=j===i-1?smooth(q/.2):1;g.beginPath();for(let d=0;d<5;d++){g.moveTo(lx+d*6+1,h);g.arc(lx+d*6,h,1,0,TAU)}g.fill();g.fillText(story[j].year,lx+34,h);g.globalAlpha=1}
    const val=mix(p.from,p.v,drop),txt=p.open?about(val):comma(val)
    if(txt!==shown){shown=txt;$('tally').textContent=txt}
    if($('year').textContent!=p.year||$('note').textContent!==p.text){$('year').textContent=p.year;$('note').textContent=p.text;$('key').textContent=p.key}
    if(cam!==goal)kick()
  }
  const kick=()=>{if(!raf&&(on||still)){if(performance.now()-last>120)last=performance.now()-16;raf=requestAnimationFrame(draw)}}
  watch(el,v=>{on=v;kick()});addEventListener('scroll',kick,{passive:true});draw()
  return ()=>{s.size();cancelAnimationFrame(raf);raf=0;on=true;draw()}
}

/* ---------- 3. each total starts from the year before and adds its own layers ---------- */
function race(){
  const s=sheet('race'),li=[...document.querySelectorAll('.race li')];let began=0,seen=false,v
  function read(){
    v=releaseTotals();const last=D.counts.at(-1),in26=new Date(last[0]).getUTCFullYear()<2027
    const b=li.map(l=>l.querySelector('b')),i=li.map(l=>l.querySelector('i')),ten=n=>'~'+Math.round(n/10)*10+'M'
    b[0].textContent='~'+Math.round(v[1])+'M';b[1].textContent='~'+Math.round(v[2])+'M'
    b[2].textContent=(in26?'':'~')+Math.floor(v[3])+'M';i[2].textContent=in26?'on '+day(last[0]):'at year end'
    b[3].textContent=ten(v[4]);b[4].textContent=ten(v[5])
  }
  function draw(now){
    const g=s.g,col=s.w/5,n=v.map(t=>Math.round(t/10)),k=Math.min(col*.43,130)/118,gap=(s.h-86*k)/(n[5]+2)/k
    const t=seen?(still?1e9:(now-began)/1000):0;g.fillStyle=SNOW;g.fillRect(0,0,s.w,s.h);let busy=false
    for(let i=0;i<5;i++){const q=(t-i*.35)/(1.5+(n[i+1]-n[i])*.09),c=mix(n[i],n[i+1],smooth(q));if(q<1)busy=true
      drawStack(g,{x:col*(i+.5),y:s.h-42*k,k,c,goal:n[i+1],dark:n[i],solid:n[3],gap,step:Math.max(5.2,3.4/k),r:Math.max(1.45,.95/k),fg:INK,bg:SNOW,seed:2.2+i*1.3,air:smooth(q*6),fall:90/k*.7})}
    if(seen&&busy&&!still)requestAnimationFrame(draw)
  }
  read();if(still)seen=true;draw(0)
  new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();seen=true;began=performance.now()+250;requestAnimationFrame(draw)}},{threshold:.35}).observe(s.c)
  return ()=>{s.size();read();if(seen)began=-1e9;draw(performance.now())}
}

/* ---------- 4. months as columns of dots, and a curve you can pull ---------- */
function months(){
  const s=sheet('months'),range=$('end'),box=range.parentElement,COLS=60,UNIT=2000,ROWS=59
  let end=35,f,heights=null,now27=0,now28=0,raf=0,last=0,auto=false,seen=false
  const name=n=>new Date(Date.UTC(2024,n-1,1)).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})
  const col=()=>s.w/COLS,foot=78
  function place(){
    range.max=complete();if(+range.value>range.max||!seen)range.value=range.max
    // The slider sits exactly under the months it chooses between.
    const c=col(),a=+range.min,b=+range.max;range.style.left=(a-.5)*c-15+'px';range.style.width=(b-a)*c+30+'px'
  }
  function target(){
    end=+range.value;f=fitMonths(end)
    range.setAttribute('aria-valuetext',name(end))
    $('detail').textContent=`CVEs per year, projected from January 2024 to ${name(end)}. Growth ×${f.year.toFixed(2)} a year.`
    kick()
  }
  function draw(now=performance.now()){
    raf=0;const dt=Math.min(.05,(now-last)/1000);last=now;const pull=still?1:1-Math.exp(-dt/.09)
    const g=s.g,c=col(),row=Math.min(c*.98,(s.h-foot-10)/ROWS),r=Math.max(1.3,Math.min(c,row)*.37),base=s.h-foot,full=complete();let moving=false
    const goal=m=>(m<full?D.months[m]:f.at(m/12))/UNIT
    if(!heights){heights=Float32Array.from({length:COLS},(_,m)=>goal(m));now27=f.y27;now28=f.y28}
    g.fillStyle=SOOT;g.fillRect(0,0,s.w,s.h)
    const shapes=[new Path2D,new Path2D,new Path2D]
    for(let m=0;m<COLS;m++){
      const to=goal(m);heights[m]+=(to-heights[m])*pull;if(Math.abs(to-heights[m])>.02)moving=true;else heights[m]=to
      const p=shapes[m>=full?2:m>=end?1:0],x=(m+.5)*c,h=heights[m],q=Math.max(1,Math.round(h))
      for(let i=0;i<q;i++){const y=base-(i+.5)*row;p.moveTo(x+r,y);p.arc(x,y,r,0,TAU)}
    }
    g.fillStyle=SNOW;g.fill(shapes[0]);g.globalAlpha=.34;g.fill(shapes[1]);g.globalAlpha=1
    g.strokeStyle=SNOW;g.lineWidth=Math.max(.7,r*.34);g.stroke(shapes[2])
    g.beginPath();for(let m=0;m<=COLS-1;m+=.5)g.lineTo((m+.5)*c,base-f.at(m/12)/UNIT*row);g.strokeStyle=HOT;g.lineWidth=3;g.lineJoin='round';g.stroke()
    const hx=(end-.5)*c;g.setLineDash([0,7]);g.lineCap='round';g.beginPath();g.moveTo(hx,base+4);g.lineTo(hx,base+foot-38);g.stroke();g.setLineDash([]);g.lineCap='butt'
    g.fillStyle=SNOW;g.font=`500 ${s.w<700?13:15}px Inter,sans-serif`;g.textBaseline='top'
    for(let y=0;y<5;y++)g.fillText(2024+y,y*12*c+(s.w<700?1:2),base+12)
    now27+=(f.y27-now27)*pull;now28+=(f.y28-now28)*pull
    if(Math.abs(f.y28-now28)>400)moving=true;else{now27=f.y27;now28=f.y28}
    $('y27').textContent=about(now27);$('y28').textContent=about(now28)
    if(moving)kick()
  }
  const kick=()=>{if(!raf){if(performance.now()-last>120)last=performance.now()-16;raf=requestAnimationFrame(draw)}}
  const stop=()=>{auto=false}
  range.addEventListener('input',()=>{stop();target()})
  let drag=false;const pull=e=>{const b=box.getBoundingClientRect(),v=clamp(Math.round((e.clientX-b.left)/col()+.5),+range.min,+range.max);if(v!==+range.value){range.value=v;target()}}
  s.c.addEventListener('pointerdown',e=>{stop();drag=true;s.c.setPointerCapture(e.pointerId);pull(e)})
  s.c.addEventListener('pointermove',e=>{if(drag)pull(e)});for(const t of ['pointerup','pointercancel'])s.c.addEventListener(t,()=>drag=false)
  place();target()
  // On arrival the last month slides from the end of 2025 to now, once.
  if(!still)new IntersectionObserver((e,o)=>{if(!e.some(x=>x.isIntersecting))return;o.disconnect();seen=true;auto=true;const top=+range.max,t0=performance.now()+500;range.value=24;target()
    const run=now=>{if(!auto)return;const v=Math.round(mix(24,top,clamp((now-t0)/2800)));if(v!==+range.value){range.value=v;target()}if(v<top)requestAnimationFrame(run)};requestAnimationFrame(run)},{threshold:.5}).observe(s.c)
  else seen=true
  return ()=>{s.size();place();target()}
}

/* ---------- 5. hours as people: dots piled in columns ---------- */
function heap(id,n,across){                                            // columns of dots that ease to new heights
  const s=sheet(id);let to=[],now=null,raf=0,last=0
  function draw(t=performance.now()){
    raf=0;const dt=Math.min(.05,(t-last)/1000);last=t;const pull=still?1:1-Math.exp(-dt/.28),g=s.g,col=s.w/n,k=across(s.w),step=col*.8/k,r=step*.36;let busy=false
    g.clearRect(0,0,s.w,s.h);g.fillStyle=g.strokeStyle=SOOT;g.lineWidth=Math.max(.7,r*.34)
    const full=new Path2D,open=new Path2D
    to.forEach(([solid,all],i)=>{const a=now[i];a[0]+=(solid-a[0])*pull;a[1]+=(all-a[1])*pull
      if(Math.abs(all-a[1])>.3||Math.abs(solid-a[0])>.3)busy=true;else{a[0]=solid;a[1]=all}
      const m=Math.max(1,Math.round(a[1])),f=Math.round(a[0])
      for(let d=0;d<m;d++){const x=col*(i+.1)+(d%k+.5)*step,y=s.h-((d/k|0)+.5)*step,p=d<f?full:open;p.moveTo(x+r,y);p.arc(x,y,r,0,TAU)}})
    g.fill(full);g.stroke(open);if(busy)kick()
  }
  const kick=()=>{if(!raf){if(performance.now()-last>120)last=performance.now()-16;raf=requestAnimationFrame(draw)}}
  return {c:s.c,size:s.size,set(v,from){to=v;if(from||!now)now=(from||v).map(a=>[...a]);kick()}}
}
const million=v=>v>=1e7?(v/1e6).toFixed(0):(v/1e6).toFixed(1)
const money=v=>v>=1e9?`$${(v/1e9).toFixed(1)}B`:`$${Math.round(v/1e7)*10}M`
function writing(){
  const h=heap('write',5,w=>w<700?14:24),li=[...document.querySelectorAll('#write-list li')],DOT=10;let seen=still
  function show(from){
    const hours=story.map(s=>s.v*D.cost.write_hours),n=hours.map(v=>v/D.cost.work_year)
    li.forEach((l,i)=>{l.querySelector('b').textContent='~'+comma(Math.round(n[i]/100)*100);l.querySelector('i').textContent=`people, ${million(hours[i])}M hours, ${money(hours[i]*D.cost.hour_rate)}`})
    const goal=n.map((v,i)=>[i<3?v/DOT:0,v/DOT]),start=goal.map((_,i)=>[i<3?goal[Math.max(0,i-1)][0]:0,goal[Math.max(0,i-1)][1]])
    if(from)h.set(goal,start);else if(seen)h.set(goal);else h.set(start,start)
  }
  show()
  if(!still)new IntersectionObserver((e,o)=>{if(!e.some(x=>x.isIntersecting))return;o.disconnect();seen=true;show(true)},{threshold:.4}).observe(h.c)
  return ()=>{h.size();show()}
}
function installing(){
  const h=heap('install',3,w=>w<700?12:22),li=[...document.querySelectorAll('#install-list li')],range=$('share'),STEPS=[.1,.2,.3,.5,.7,1,1.5,2,3,4,5]
  const say=v=>v<10?v.toFixed(1):comma(v)
  function show(){
    const pc=STEPS[+range.value],n=story.slice(2).map(s=>s.v*pc/100),people=n.map(u=>[u*D.cost.install_median/D.cost.work_year,u*D.cost.install_mean/D.cost.work_year])
    $('share-out').textContent=`${pc}% is about ${comma(n[0]>1e3?Math.round(n[0]/10)*10:n[0])} updates in 2026`;range.setAttribute('aria-valuetext',pc+'%');range.style.setProperty('--p',range.value/range.max)
    li.forEach((l,i)=>{l.querySelector('b').textContent=`${say(people[i][0])} to ${say(people[i][1])}`;l.querySelector('i').textContent=`people, for ${comma(Math.round(n[i]/10)*10)} updates`})
    h.set(people)
  }
  range.addEventListener('input',show);show()
  return ()=>{h.size();show()}
}

function edge(){                                                      // the snow section starts with a drift
  const e=$('edge'),w=e.clientWidth||innerWidth,h=e.clientHeight||120,at=(x,j)=>h*(.62+.09*j)-h*.42*Math.exp(-(((x/w-.26-.03*j)/.24)**2))-h*.10*Math.sin(x/w*5+1+j*.4)
  const line=j=>{let d='';for(let x=-6;x<=w+6;x+=w/90)d+=(d?'L':'M')+x.toFixed(1)+' '+at(x,j).toFixed(1);return d}
  e.setAttribute('viewBox',`0 0 ${w} ${h}`)
  e.innerHTML=`<path d="${line(0)}L${w+6} ${h+2}L-6 ${h+2}Z" fill="${SNOW}"/>`+[1,2,3,4,5,6].map(j=>`<path d="${line(j)}" fill="none" stroke="${INK}" stroke-width="${2+j*.25}" stroke-linecap="round" stroke-dasharray="0 ${8+j}"/>`).join('')
}
function sayWhere(){
  const n=perSecond();document.querySelector('.lede p').textContent=`Each dot is a package release. The eight largest registries publish ${n.toFixed(1)} every second.`
  const t=new Date(D.read),clock=t.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
  $('fresh').textContent={both:`Counts read from cve.icu and ecosyste.ms: ${comma(D.months.reduce((a,b)=>a+b,0))} CVEs since 2024 and ${comma(D.counts.at(-1)[1]*1e6)} releases, on ${t.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})} at ${clock}.`,
    cves:'CVE counts are live from cve.icu. Release counts were saved on 27 December 2026.',
    releases:'Release counts are live from ecosyste.ms. CVE counts were saved on 27 December 2026.'}[D.live]||'Counts saved on 27 December 2026.'
}

grain()
await Promise.all([saved(),document.fonts.load('300 80px "Inter Display"'),document.fonts.load('500 15px Inter')])
tell()
const redraw=[storm(),stage(),race(),months(),writing(),installing()];edge()
let wait;addEventListener('resize',()=>{clearTimeout(wait);wait=setTimeout(()=>{redraw.forEach(f=>f());edge()},120)})
await refresh();if(D.live){tell();redraw.slice(1).forEach(f=>f())}sayWhere()
