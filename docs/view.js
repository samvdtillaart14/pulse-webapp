const paths={
person:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 19q7-10 14 0',
health:'M5 1h14q4 0 4 4v14q0 4-4 4H5q-4 0-4-4V5q0-4 4-4M9 10C4 4 14 2 9 10M9 10C0 3 10 2 9 10M13 6v1.5h7V6zM5 13v1.5h15V13zM5 17v1.5h15V17z',
battery:'M2 6h17v12H2zM22 11v2M5 9h9v6H5z',
ok:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',

sun:'M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5m0-14.2-1.5 1.5M6.4 17.6l-1.5 1.5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
pulse:'M2 12h5l3-9 4 18 3-9h5',heart:'M12 21 3.6 12.5C-2 6 6 0 12 6.4 18 0 26 6 20.4 12.5Z',
bt:'M6 6l12 11-6 5V2l6 5L6 18',gear:'M10 2h4l.7 2.5 2 .9 2.4-1.2 2 3.5-2 1.9v4.8l2 1.9-2 3.5-2.4-1.2-2 .9L14 22h-4l-.7-2.5-2-.9-2.4 1.2-2-3.5 2-1.9V9.6l-2-1.9 2-3.5 2.4 1.2 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',x:'M6 6l12 12M6 18 18 6',
calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm2-3v6m10-6v6M3 11h18',
in:'M3 12v7q0 2 2 2h14q2 0 2-2v-7M12 3v12m-5-5 5 5 5-5',
out:'M3 12v7q0 2 2 2h14q2 0 2-2v-7M12 15V3m-5 5 5-5 5 5',
moon:'M21 14A9 9 0 0 1 10 3a9.3 9.3 0 1 0 11 11Z',
bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',lungs:'M12 3v8l-5 4m5-4 5 4M9 8C5 5 0 19 3 21c1 1 7-1 7-4v-3m5-6c4-3 9 11 6 13-1 1-7-1-7-4v-3',
thermo:'M9 14V5a3 3 0 1 1 6 0v9a4.5 4.5 0 1 1-6 0Zm3-5v9M18 5h3m-3 5h2',
walk:'M14 5a1.6 1.6 0 1 1 0-3.2A1.6 1.6 0 1 1 14 5M5 13l1-4 6-2 4 5h4M12 7l-2 7 5 3 1 5M10 14l-2 5-4 3',
book:'M5 20V5q0-2 2-2h12v18H7q-2 0-2-2t2-2h12M9 7h6m-6 4h4',
activity:'M3 20v-6m6 6V8m6 12V4m6 16v-9',
clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2'}
export const $=id=>document.getElementById(id)
export function icon(name){return '<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" fill-rule="evenodd" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg></i>'}
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
export const fmt=(n,d=0)=>Number.isFinite(n)?n.toFixed(d).replace('.',','):'–'
export const hm=n=>Number.isFinite(n)?Math.floor(Math.round(n)/60)+':'+String(Math.round(n)%60).padStart(2,'0'):'–'
export const clock=t=>new Date(t*1000).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})
export const colors=['#22d3ee','#1e6bff','#00ff5a','#ffe600','#ff7a00','#ff1744']
export function ring(sym,color,n,limit,unit=''){
  const f=Math.max(0,Math.min(1,(n||0)/limit))
  const big=sym==='heart',text=Number.isFinite(n)?n.toFixed(limit===21?1:0)+(!big?unit:''):'--'
  const angle=360*f
  return `<div class="ring" style="--c:${color};--period:${n?60/n:0}s"><svg class="meter" viewBox="0 0 100 100" aria-hidden="true">
    <g fill="none" stroke-width="${big?6.667:9}" transform="rotate(-90 50 50)">
    <circle cx="50" cy="50" r="50" stroke="var(--line)"/>
    ${big&&n?Array.from({length:90},(_,i)=>`<circle cx="50" cy="50" r="50" stroke="var(--c)" pathLength="360" stroke-dasharray="${angle/90+.05} 360" stroke-dashoffset="${-angle*i/90}" opacity="${.4+.6*i/90}"/>`).join(''):''}
    <circle class="arc" cx="50" cy="50" r="50" stroke="var(--c)" pathLength="100" stroke-linecap="round" stroke-dasharray="${f*100} 100" opacity="${f?(big?.35:1):0}"/></g></svg><div>${big?icon(sym):''}<strong>${text}</strong>${big?'<span class="cap" style="letter-spacing:2px">BPM'+(n?' · '+unit:'')+'</span>':''}</div></div>`
}
export const metric=(label,v,u='',sym='',color='')=>`<div class="metric"><span style="--c:${color}">${sym?icon(sym):''}${label}</span><strong>${v} <small>${u}</small></strong></div>`
export function chart(id,rows,from,to,color,stress=false,demo=false,night=null){
  const el=$(id)
  if(!el.clientWidth)return
  if(!rows.length){el.innerHTML='<div class="empty">Nog geen metingen in deze periode</div>';return}
  if(!el.querySelector('canvas'))el.innerHTML='<canvas role="img"></canvas><div class="tip" hidden></div>'
  const canvas=el.firstChild,tip=el.lastChild,w=el.clientWidth,h=el.clientHeight,r=window.devicePixelRatio||1
  canvas.setAttribute('aria-label',(stress?'Stress':'Hartslag')+' van '+clock(from)+' tot '+clock(to))
  canvas.width=w*r;canvas.height=h*r
  const ctx=canvas.getContext('2d');ctx.scale(r,r)
  let min=Infinity,max=0
  for(const s of rows){min=Math.min(min,s.hr);max=Math.max(max,s.hr)}
  const low=stress?0:Math.max(0,Math.floor((min-5)/10)*10),span=stress?3:Math.max(30,Math.ceil((max+4-low)/30)*30)
  const left=stress?10:1,right=w-25,bottom=h-(stress?22:8),X=t=>left+(right-left)*(t-from)/(to-from),Y=v=>bottom-(v-low)/span*(bottom-10)
  ctx.font='12px system-ui';ctx.textBaseline='middle';ctx.fillStyle='#98a3b2'
  for(let i=0;i<4;i++){
    const v=low+span*i/3,y=Y(v)
    ctx.fillText(Math.round(v),right+5,y);ctx.strokeStyle='#ffffff15';ctx.beginPath();ctx.setLineDash([3,4]);ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke()
  }
  ctx.textAlign='center'
  const ticks=6
  for(let i=0;stress&&i<ticks;i++){
    const t=from+(to-from)*i/ticks
    ctx.fillText(clock(t).slice(0,2),X(t),h-8)
  }
  if(stress&&night){ctx.fillStyle='#00d5ff1f';ctx.fillRect(left,10,Math.max(0,X(night.wake)-left),bottom-10)}
  const stressColor=ctx.createLinearGradient(0,bottom,0,10)
  stressColor.addColorStop(0,'#00ff5a');stressColor.addColorStop(1,'#ffe600')
  ctx.setLineDash([]);ctx.lineJoin='round';ctx.lineCap='round'
  const grad=ctx.createLinearGradient(0,10,0,bottom)
  grad.addColorStop(0,color+'66');grad.addColorStop(1,color+'03')
  let segment=[],buckets=[]
  function flush(){
    if(!segment.length)return
    const a=segment[0],z=segment.at(-1)
    ctx.beginPath();ctx.moveTo(X(a.t),Y(a.hr))
    for(const s of segment)ctx.lineTo(X(s.t),Y(s.hr))
    ctx.strokeStyle=stress?stressColor:color;ctx.lineWidth=stress?1.7:2.5;ctx.stroke()
    if(segment.length===1){ctx.fillStyle=color;ctx.beginPath();ctx.arc(X(a.t),Y(a.hr),2.6,0,Math.PI*2);ctx.fill()}
    else if(!stress){ctx.lineTo(X(z.t),bottom);ctx.lineTo(X(a.t),bottom);ctx.closePath();ctx.fillStyle=grad;ctx.fill()}
    segment=[]
  }
  function average(){if(buckets.length)segment.push({t:buckets[0].t,hr:buckets.reduce((a,s)=>a+s.hr,0)/buckets.length});buckets=[]}
  let prev
  for(const s of rows){
    if(prev&&s.t-prev.t>(stress?310:demo?65:10)){average();flush()}
    if(buckets.length&&Math.floor(X(s.t)*1.6)!==Math.floor(X(buckets[0].t)*1.6))average()
    buckets.push(s);prev=s
  }
  average();flush()
  const z=rows.at(-1)
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(X(z.t),Y(z.hr),1.2,0,Math.PI*2);ctx.fill()
  canvas.onpointermove=e=>{
    const time=from+(e.offsetX-left)/(right-left)*(to-from)
    let l=0,h=rows.length-1
    while(l<h){const mid=(l+h)>>1;if(rows[mid].t<time)l=mid+1;else h=mid}
    const s=rows[l]
    tip.textContent=clock(s.t)+' · '+fmt(s.hr,stress?1:0)+(stress?'':' bpm')
    tip.style.left=Math.max(66,Math.min(w-66,X(s.t)))+'px';tip.hidden=false
  }
  canvas.onpointerleave=()=>tip.hidden=true
}
