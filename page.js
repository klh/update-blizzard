const $=id=>document.getElementById(id)
const [year,month]=await Promise.all(['data/cve_yearly.csv','data/cve_monthly.csv'].map(async f=>(await (await fetch(f)).text()).trim().split('\n').slice(1).map(r=>r.split(','))))
const y=month.filter(r=>r[2]==='yes').map(r=>+r[1])
const scale=+year[0][1]/y.slice(0,12).reduce((a,b)=>a+b)      // 2024 comes from a tracker that counts higher
for(let i=0;i<12;i++)y[i]*=scale
// Least squares for a*exp(b*t): a has a closed form for each b, so search b alone.
function fit(n){
  const sse=b=>{let p=0,q=0;for(let t=0;t<n;t++){const e=Math.exp(b*t);p+=y[t]*e;q+=e*e}
    const a=p/q;let s=0;for(let t=0;t<n;t++)s+=(y[t]-a*Math.exp(b*t))**2;return [s,a]}
  let lo=-.1,hi=.4
  for(let i=0;i<100;i++){const m=lo+(hi-lo)/3,k=hi-(hi-lo)/3;sse(m)[0]<sse(k)[0]?hi=k:lo=m}
  const b=(lo+hi)/2,[s,a]=sse(b),mean=y.slice(0,n).reduce((p,c)=>p+c)/n
  return {a,b,r2:1-s/y.slice(0,n).reduce((p,c)=>p+(c-mean)**2,0)}
}
function draw(){
  const n=+$('end').value,{a,b,r2}=fit(n),f=t=>a*Math.exp(b*t)
  let total=0;for(let t=36;t<48;t++)total+=f(t)
  $('total').textContent='~'+(Math.round(total/5000)*5000).toLocaleString('en')
  $('detail').textContent=`CVEs in 2027. ×${Math.exp(12*b).toFixed(2)} a year, R² ${r2.toFixed(2)}`
  $('month').textContent=new Date(Date.UTC(2024,n-1,1)).toLocaleString('en',{month:'long',year:'numeric',timeZone:'UTC'})
  const top=Math.max(20000,f(47))*1.05,X=t=>6+t/47*708,Y=v=>270-v/top*260
  const line=(s,e)=>Array.from({length:61},(_,i)=>s+(e-s)*i/60).map(t=>X(t).toFixed(1)+','+Y(f(t)).toFixed(1)).join(' ')
  $('plot').innerHTML=y.map((v,t)=>`<circle cx="${X(t)}" cy="${Y(v)}" r="4.5" fill="${t<n?'#f1f3f0':'none'}" stroke="#f1f3f0" stroke-width="1.5"/>`).join('')+
    `<polyline points="${line(0,n-1)}" fill="none" stroke="#f1f3f0" stroke-width="2.5"/><polyline points="${line(n-1,47)}" fill="none" stroke="#f1f3f0" stroke-width="2.5" stroke-dasharray="6 6"/>`+
    [2024,2025,2026,2027].map((l,i)=>`<text x="${X(i*12)}" y="295" fill="#f1f3f0" font-size="18" font-family="inherit">${l}</text>`).join('')
}
$('end').addEventListener('input',draw);draw()
