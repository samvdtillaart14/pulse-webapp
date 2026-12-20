import * as S from './scores.js'
export const now=()=>Math.floor(Date.now()/1000)
export function key(t=now()){
  const d=new Date(t*1000)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function start(day,offset=0,hour=0){
  const d=new Date(day+'T00:00:00')
  d.setDate(d.getDate()+offset);d.setHours(hour)
  return d.getTime()/1000
}
export function parseHR(v){
  if(v.byteLength<2)return
  const flags=v.getUint8(0),wide=flags&1
  if(v.byteLength<2+wide || (flags&6)===4)return
  const hr=wide?v.getUint16(1,true):v.getUint8(1),rr=[]
  let pos=2+wide+(flags&8?2:0)
  if(hr<=0||hr>255||pos>v.byteLength)return
  if(flags&16)for(;pos+1<v.byteLength;pos+=2)rr.push(Math.round(v.getUint16(pos,true)*1000/1024))
  return {t:now(),hr,rr}
}
export function parseCSV(text){
  const m=new Map()
  for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const p=line.split(';')
    if(p.length<2)continue
    const t=/^\d{10}$/.test(p[0])?Number(p[0]):Math.floor(Date.parse(p[0])/1000)
    const hr=Number(p[1])
    if(!(t>=1577836800&&t<=now()+120&&Number.isInteger(hr)&&hr>0&&hr<=255))continue
    const rr=(p[2]||'').trim().split(/[ ,|]+/).map(Number).filter(x=>x>=200&&x<=2500).slice(0,8)
    const q=(p[5]||'').trim().split(/ +/).map(Number)
    const row={t,hr,rr}
    if(q.length===4&&q.every(Number.isFinite))row.q=q
    if(+p[4]>=5&&+p[4]<=45)row.skinTemp=+p[4]
    if(p[7]&&Number.isSafeInteger(+p[7])&&+p[7]>=0)row.steps=+p[7]
    if(+p[8]>=70&&+p[8]<=100)row.spo2=+p[8]
    if(p[6]==='H')row.rec=true
    const prev=m.get(t)
    if(!prev?.rec)m.set(t,prev&&!row.rec?{...prev,...row,rr:prev.rr.concat(rr).slice(-8)}:row)
  }
  return [...m.values()].sort((a,b)=>a.t-b.t)
}
export function csv(rows){
  return '\uFEFFtijd;hr_bpm;rr_ms;beweging;huidtemp;q;bron;stappen;spo2\n'+rows.map(s=>[new Date(s.t*1000).toISOString(),s.hr,s.rr.join(' '),'',s.skinTemp,s.q?.join(' '),s.rec?'H':'L',s.steps,s.spo2].join(';')).join('\n')
}
export function analyze(day,rows,nightRows,profile,previous=[]){
  const c={...S.DEFAULT_CALIBRATION,profile:{...S.DEFAULT_CALIBRATION.profile,...profile}}
  const stats=S.strain(rows,c)
  let steps=null,last
  for(const s of rows)if(Number.isFinite(s.steps)){
    steps??=0
    if(last!=null)steps+=s.steps>=last?s.steps-last:s.steps
    last=s.steps
  }
  const nights=previous.map(x=>x.night).filter(Boolean)
  const tz=-new Date(start(day,0,12)*1000).getTimezoneOffset()
  const end=start(day,0,14)
  const samples=nightRows.filter(s=>s.t<end)
  let n=samples.length>1800?S.analyzeNight(samples,c,S.baselineFrom(nights,c),tz):null
  if(n&&key(n.wake-1)!==day)n=null
  if(n){
    const h=new Date(n.wake*1000).getHours()
    if((h>=c.sleep.nightStartHour||h<5)&&now()-n.wake<14400)n=null
  }
  if(n){
    const prev=previous.at(-1),p=prev?.night
    n.debtMin=p?S.sleepDebt({prevDebtMin:p.debtMin,prevNeedMin:p.needMin,prevAsleepMin:p.asleepMin},c):0
    n.needMin=S.sleepNeedMin({debtMin:n.debtMin,prevDayStrain:prev?.strain||0,napMin:n.naps.reduce((s,a)=>s+a.minutes,0)},c)
    n.consistency=S.sleepConsistency([...nights,n],tz)
    n.sufficiency=S.sleepSufficiency(n.asleepMin,n.needMin)
    n.sleepPerf=S.sleepPerformance(n,c)
    const ox=samples.filter(s=>s.spo2&&s.t>=n.onset&&s.t<n.wake)
    if(ox.length)n.spo2=ox.reduce((v,s)=>v+s.spo2,0)/ox.length
    n.recovery=null
    if(nights.filter(h=>h.hrv>0).length>=c.recovery.minHistory&&n.hrv>0)n.recovery=S.recovery(n,nights,c)
  }
  return {day,night:n,steps,strain:rows.length?stats.strain:null,zoneMin:stats.zoneMin,minutes:new Set(rows.map(s=>Math.floor(s.t/60))).size}
}
export function stress(rows,rhr){
  const bins=new Map()
  for(const s of rows){
    const t=Math.floor(s.t/300)*300,b=bins.get(t)||{t,n:0,total:0}
    b.total+=Math.max(0,Math.min(3,(s.hr-rhr)/12));b.n++;bins.set(t,b)
  }
  return Array.from(bins.values(),b=>({t:b.t,hr:b.total/b.n}))
}
export function summary(data){
  if(!data.length)return {}
  let min=Infinity,max=0,sum=0
  for(const {hr} of data){min=Math.min(hr,min);max=Math.max(hr,max);sum+=hr}
  return {min,max,avg:sum/data.length}
}
export function demo(day){
  const base=start(day),rows=[]
  let seed=base%5477+1
  function noise(){seed=seed*16807%2147483647;return seed/2147483647}
  let walk=0
  for(let i=0;i<1290;i++){
    const bump=(x,w)=>Math.exp(-(((i-x)/w)**2))
    walk=walk*.85+(noise()-.5)*8
    const hr=Math.round(55+walk*.55+noise()*4+(i>423?17+walk+8*Math.sin(i/77)+noise()*6:0)+19*bump(440,19)+25*bump(605,18)+18*bump(715,17)+45*bump(970,22)+60*bump(1030,28)+35*bump(1080,13)+19*bump(1220,33))
    rows.push({t:base+i*60,hr,rr:[]})
  }
  return rows
}

