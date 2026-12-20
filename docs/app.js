import {now,key,start,analyze,summary,parseCSV,csv,demo,stress} from './core.js'
import {hrZone,beats,rmssd,sleepNeedMin,strain,DEFAULT_CALIBRATION} from './scores.js'
import {Band} from './band.js?v=3'
import {read,write,latest} from './storage.js'
import {$,icon,ring,metric,chart,fmt,hm,clock,colors} from './view.js'
const all=q=>[...document.querySelectorAll(q)]
const pref=(k,fallback)=>{try{return JSON.parse(localStorage.getItem('pulse.'+k))??fallback}catch{return fallback}}
function set(k,value){try{localStorage.setItem('pulse.'+k,JSON.stringify(value))}catch{notice('De browser kan je voorkeuren niet bewaren.')}}
let day=key(),tab='today',example=false,points=[],week=[],rows=[],model={},refreshId=0
let profile=pref('profile',{maxHr:190,restingHr:55}),saving=pref('saving',true),sync=pref('sync',true),wake=pref('wake','07:00')
let sessionMin=Infinity,sessionMax=0,sum=0,total=0,temp=null,selectedDay=key(),historyCount=0,liveSince=0,lastDay=key(),cache=new Map(),dirty=false,refreshing=false
const notice=s=>{$('alert').hidden=!s;$('alert').textContent=s}
const storageError=()=>notice('Opslaan lukt niet. Controleer de vrije ruimte en de opslagrechten van deze browser.')
function persist(row){
  if(!saving)return
  dirty=true
  const d=key(row.t)
  cache.delete(d);cache.delete(key(start(d,1)))
  write([row]).catch(storageError)
}
const band=new Band({
  state(s){
    if(s==='select'){notice('');sessionMin=Infinity;sum=total=sessionMax=0;temp=null;points=[]}
    if(s==='connected'){
      close();if(location.hash==="#voorbeeld")history.replaceState(null,"",location.pathname);
      liveSince=now();example=false;set('example',false);day=key()
      notice('')
      if(band.device.id||band.device.name){set('device',band.device.id||null);set('deviceName',band.device.name||null);set('hrOnly',band.hrOnly)}
      go('live')
      $('syncText').textContent=''
    }
    if(s==='idle'){$('syncText').textContent='';points=[];historyCount=0;refresh()}
    live()
  },
  live(s){
    sum+=s.hr;total++;sessionMin=Math.min(sessionMin,s.hr);sessionMax=Math.max(sessionMax,s.hr)
    if(points.at(-1)?.t===s.t)points.pop()
    points.push(s)
    while(points.length&&points[0].t<s.t-3600)points.shift()
    persist(s);live()
  },
  record(s){
    if(!sync||!saving)return
    if(s.skinTemp&&(!temp||s.t>temp.t))temp=s
    persist(s);historyCount++
    $('syncText').textContent=historyCount.toLocaleString('nl-NL')+' historische metingen ontvangen.'
  },
  canSync:()=>sync&&saving,
  sync:t=>$('syncText').textContent=t,
  error(message,alternative){
    notice(message)
    if(typeof alternative==='boolean'){
      const button=document.createElement('button')
      button.className='wide sub'
      button.style.marginTop='10px'
      button.textContent=alternative?'Zoek alleen hartslag':'Zoek alle apparaten'
      button.onclick=()=>connect(alternative)
      $('alert').append(button)
    }
    window.scrollTo(0,0)
  }
})
function modal(title,html){
  $('modalTitle').textContent=title;$('body').innerHTML=html
  if(!$('dialog').open)$('dialog').showModal()
}
const close=()=>$('dialog').close()
$('close').onclick=close
$('dialog').onclick=e=>{if(e.target===$('dialog')&&e.clientX<$('dialog').getBoundingClientRect().left)close()}
function help(){
  modal('Bluetooth verbinden',`<p>Schakel in de WHOOP-app <b>Heart Rate Broadcast</b> in. Draag de band en kies in Pulse <b>Live → Instellingen → Zoek band</b>. Een andere band met een standaard hartslagservice werkt ook.</p>
  <h2>Op je iPhone</h2><p>Safari heeft geen ingebouwde Web Bluetooth. Open deze pagina in <a target="_blank" rel="noopener" href="https://apps.apple.com/nl/app/bluefy-web-ble-browser/id1492822055">Bluefy</a>. Zet Bluetooth aan en geef Bluefy toegang via Instellingen → Privacy en beveiliging → Bluetooth.</p>
  <p>Verschijnt er geen lijst? Tik op <b>Zoek alleen hartslag</b>. Dan krijg je live hartslag zonder WHOOP-historie of batterijgegevens.</p>
  <button class="sub" id="copy">Kopieer webadres</button>
  <p>Op een pc kun je Chrome of Edge gebruiken via HTTPS of localhost.</p>
  <h2>Als je scherm uitgaat</h2><p>iOS kan de browser pauzeren. Bij terugkeer probeert Pulse de verbinding te herstellen en beschikbare WHOOP 5-metingen op te halen. Er kunnen gaten blijven. Als je de browser sluit, stopt de live-opname.</p>
  <button class="sub import">Open een Pulse-bestand</button>`)
  $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+location.pathname);$('copy').textContent='Gekopieerd'}catch{$('copy').textContent=location.origin+location.pathname}}
}
function connect(hrOnly=false){
  if(band.status!=='idle'){set('device',null);set('deviceName',null);band.stop();settings();return}
  if(!navigator.bluetooth?.requestDevice||!isSecureContext){help();return}
  band.pick(hrOnly)
  if($('dialog').open)close()
}
// Zonder getDevices (zoals in Bluefy) blijft een tik nodig. Deze knop zoekt alleen de vorige band.
function again(){
  const name=pref('deviceName',null),hrOnly=pref('hrOnly',false)
  if(!name&&!pref('device',null))return
  if(!navigator.bluetooth?.requestDevice||!isSecureContext)return
  notice('')
  const button=document.createElement('button')
  button.className='wide'
  button.textContent='Verbind met '+(name||'je band')
  button.onclick=()=>{notice('');band.pick(hrOnly,name)}
  $('alert').hidden=false;$('alert').append(button)
}
const isToday=()=>day===key()
const safe=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const mean=arr=>{const a=arr.filter(Number.isFinite);return a.length?a.reduce((s,n)=>s+n,0)/a.length:null}
const txt=(n,u='',d=0)=>Number.isFinite(n)?fmt(n,d)+u:'--'
const full=n=>Number.isFinite(n)?n.toLocaleString('nl-NL'):'--'
const card=(label,content)=>'<article>'+(label?'<h2>'+label+'</h2>':'')+content+'</article>'
const btn=(label,act=label)=>'<button class="wide gray" data-action="'+act+'">'+label+'</button>'
const recColor=n=>n==null?'#8a939e':n>=67?'#00ff5a':n>=34?'#ffe600':'#ff1744'
function recording(){
  $('record').hidden=!example&&(!saving||!total)
  $('count').textContent=example?'Voorbeeld · geen opname':total+' metingen ontvangen · houd de browser open'
}
function toggle(){saving=!saving;set('saving',saving);recording();if(saving)band.sync()}
$('save').onclick=()=>{if(example){choose(key());return}toggle()}
function settings(){
  const connected=band.status!=='idle'
  modal('Instellingen',`<h2>Band</h2><article><div class="row"><span>${({idle:'Niet verbonden',connected:'Verbonden',select:'Zoeken…',retry:'Wachten op band…',connecting:'Verbinden…'})[band.status]}</span><button id="pair" style="color:${connected?'var(--hr)':'var(--accent)'}">${connected?'Verbreek':'Zoek band'}</button></div></article>
  ${connected?'':'<button id="heartOnly">Zoek alleen hartslag</button>'}
  <button id="info">Bluetooth en iPhone</button>
  <h2>Synchronisatie</h2><article><label><input id="hist" type="checkbox" ${sync?'checked':''}> WHOOP-historie opvragen</label>
  ${band.writer&&sync&&saving?'<button id="sync">Nu synchroniseren</button>':''}
  <p>Beschikbare blokken lezen zonder ze van de band te wissen. Een volledige synchronisatie is niet gegarandeerd.</p></article>
  <h2>Opnames</h2><article><label><input id="keep" type="checkbox" ${saving?'checked':''}> Altijd alles opnemen</label>
  <p>Hartslag en RR blijven in deze browser. Bij vergrendeling kan iOS de opname pauzeren. Sluiten van het tabblad stopt de opname.</p>
  <button class="sub import">Importeer CSV</button><button class="sub download">Exporteer dag</button>
  <div id="more"></div></article>
  <h2>Weergave</h2><article id="options"></article>
  <button class="sub profile">Profiel</button><button id="demo">Toon voorbeeldgegevens</button>`)
  $('pair').onclick=()=>connect();$('info').onclick=help
  if(!connected)$('heartOnly').onclick=()=>connect(true)
  $('keep').onchange=()=>{toggle();settings()}
  $('hist').onchange=()=>{sync=$('hist').checked;set('sync',sync);settings();band.sync()}
  if($('sync'))$('sync').onclick=()=>{close();band.sync(true)}
  $('demo').disabled=connected
  $('demo').onclick=()=>{close();example=true;day=key();go('today')}
  const p=points.at(-1),hrv=rmssd(beats(points.filter(s=>s.t>=now()-300)))
  if(p)$('more').innerHTML=metric('HRV',txt(hrv),'ms')+metric('RR-interval',txt(p.rr.at(-1)),'ms')
  for(const [k,l] of Object.entries({minmax:'Live: min / gem / max',skin:'Live: huidtemperatuur',stress:'Vandaag: stresstegel',curve:'Vandaag: stressgrafiek',stages:'Slaap: slaapfases',age:'Gezondheid: biologische leeftijd',pace:'Gezondheid: verouderingstempo'})){
    const el=document.createElement('label')
    el.innerHTML='<input type="checkbox" '+(pref(k,true)?'checked':'')+'> '+l
    el.firstChild.onchange=()=>{set(k,el.firstChild.checked);refresh()};$('options').append(el)
  }
}
function editProfile(){
  modal('Profiel',`<form id="prefs"><label>Geboortedatum<input id="birth" type="date" min="1900-01-01" max="${key()}" value="${safe(profile.birth||'')}"></label>
  <label>Geslacht<select id="sex"><option value="m">Man</option><option value="v" ${profile.male===false?'selected':''}>Vrouw</option></select></label>
  <label>Maximale hartslag (bpm)<input type="number" min="90" max="240" required id="max" value="${+profile.maxHr}"></label>
  <label>Rusthartslag (bpm)<input type="number" min="25" max="120" required id="rest" value="${+profile.restingHr}"></label>
  <label>Krachttraining per week (min)<input type="number" min="0" max="10080" id="strength" value="${profile.strength==null?'':+profile.strength}"></label>
  <label>Stappen per dag<input type="number" min="0" max="150000" id="dailySteps" value="${profile.steps==null?'':+profile.steps}"></label>
  <button class="primary wide">Bewaar</button></form>`)
  $('prefs').onsubmit=e=>{
    e.preventDefault()
    if(+$('rest').value>=+$('max').value){$('rest').setCustomValidity('Kies een waarde lager dan je maximum.');$('rest').reportValidity();return}
    profile={maxHr:+$('max').value,restingHr:+$('rest').value,birth:$('birth').value,male:$('sex').value==='m',strength:$('strength').value===''?null:+$('strength').value,steps:$('dailySteps').value===''?null:+$('dailySteps').value}
    set('profile',profile);cache.clear();close();refresh()
  }
  $('prefs').oninput=()=>$('rest').setCustomValidity('')
}
$('settings').onclick=settings;$('status').onclick=settings
function go(next){
  tab=next
  for(const name of ['today','health','live'])$(name).hidden=name!==tab
  for(const b of all('[data-tab]'))if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
  if(tab==='health'&&day!==key()){selectedDay=day;day=key()}
  else if(tab==='today'&&selectedDay!==key()){day=selectedDay;selectedDay=key()}
  window.scrollTo(0,0);refresh()
}
for(const b of all('[data-tab]'))b.onclick=()=>go(b.dataset.tab)
const earliest=()=>key(start(key(),-30))
function header(){
  $('mode').hidden=!example
  $('prev').disabled=day<=earliest();$('next').disabled=isToday();$('home').hidden=isToday()
  const yesterday=day===key(start(key(),-1))
  $('day').textContent=(yesterday?'Gisteren, ':'')+new Date(start(day)*1000).toLocaleDateString('nl-NL',{weekday:yesterday?undefined:'long',day:'numeric',month:'long'})
  $('battery').innerHTML=band.battery!=null?icon('battery')+band.battery+'%':''
}
function choose(d){
  if(d&&d<=key()&&d>='2020-01-01'){day=d;example=false;selectedDay=key();if(location.hash==='#voorbeeld')history.replaceState(null,'',location.pathname);refresh()}
}
$('prev').onclick=()=>choose(key(start(day,-1)))
$('next').onclick=()=>choose(key(start(day,1)))
$('home').onclick=$('mode').onclick=()=>choose(key())
$('calendar').onclick=()=>{
  modal('Kalender','<input id="date" aria-label="Kies dag" type="date" min="2020-01-01" max="'+key()+'" value="'+day+'">'+btn('Vandaag'))
  $('date').onchange=e=>{if(e.target.value){close();choose(e.target.value)}}
}
let touch
$('today').ontouchstart=e=>{touch=e.touches[0]}
$('today').ontouchend=e=>{
  if(!touch)return
  const p=e.changedTouches[0],x=p.clientX-touch.clientX
  if(Math.abs(x)>40&&Math.abs(x)>2*Math.abs(p.clientY-touch.clientY))$(x>0?'prev':'next').click()
  touch=null
}

function exampleDay(){
  const n={sleepPerf:86,recovery:78,hrv:64,rhr:53,skinTemp:33.4,resp:14.8,asleepMin:447,needMin:465,efficiency:94,lightMin:227,deepMin:94,remMin:126,awakeMin:29,onset:start(day,-1,23)+38*60,wake:start(day,0,7)+34*60}
  model={day,night:n,steps:8472,strain:12.4,minutes:1290,zoneMin:[1170,45,34,32,8,1]}
  week=[7.2,12.7,9.3,15.2,8.6,10.1,12.4].map((strain,i)=>({strain,day:key(start(day,i-6))}))
  rows=demo(day)
}
async function refresh(){
  const id=++refreshId,d=day
  header()
  if(tab==='live'){live();return}
  if(!example&&(model.day!==day||model.example)){
    rows=[];week=[];model={day,zoneMin:[0,0,0,0,0,0],minutes:0};render()
  }
  if(example){exampleDay();model.example=true;render();return}
  refreshing=true;dirty=false
  try{
    const prev=[]
    for(let i=-6;i<=0;i++){
      const k=key(start(d,i)),lo=start(k),hi=start(k,1)
      let v=cache.get(k)
      if(!v||i===0){
        const full=await read(start(k,-1,18),hi)
        if(id!==refreshId)return
        const part=full.filter(s=>s.t>=lo)
        v=analyze(k,part,full,profile,prev)
        cache.set(k,v)
        if(i===0)rows=part
      }
      prev.push(v)
    }
    model=prev.at(-1);week=prev;render()
  }catch{storageError()}
  finally{refreshing=false}
}
const vitals=n=>metric('Rusthartslag',fmt(n?.rhr),'bpm','heart','#ff526d')+metric('HRV',fmt(n?.hrv),'ms','pulse','#56e6a1')+metric('Ademfrequentie',fmt(n?.resp,1),'/min','lungs','#69b5ff')+metric('Huidtemperatuur',fmt(n?.skinTemp,1),'°C','thermo','#ffa45d')
const zone=(i,m)=>`<div class="zone"><span>${hm(Math.round(m))}</span>${i?'Zone '+i:'Rust'}<div><b style="width:${100*m/Math.max(1,...model.zoneMin)}%;background:${colors[i]}"></b></div></div>`
function nightInfo(n){
  const stages=n&&pref('stages',true)?metric('Lichte slaap',hm(n.lightMin))+metric('Diepe slaap',hm(n.deepMin))+metric('Remslaap',hm(n.remMin)):''
  return n?metric('In slaap',clock(n.onset))+metric('Wakker',clock(n.wake))+metric('Geslapen',hm(n.asleepMin))+stages+metric('Slaapbehoefte',hm(Math.round(n.needMin)))+'<p>Geschat uit je metingen. Zonder bewegingsgegevens kan rust als slaap meetellen.</p>':'<p>Geen nachtdata. Importeer een nacht uit Pulse of haal de beschikbare historie van je WHOOP op.</p>'
}
const journalInfo=()=>{
  const past=new Date().getHours()<14,word=past?'gisteren':'vandaag',k='journal.'+key(start(key(),past?-1:0))
  const a=pref(k,null)
  return {word,k,a:Array.isArray(a)?a:null}
}
function plan(){
  const [h,m]=wake.split(':').map(Number),debtMin=model.night?.debtMin||0
  const eff=Math.max(60,Math.min(100,mean(week.map(v=>v.night?.efficiency))||90))
  const need=sleepNeedMin({debtMin,prevDayStrain:model.strain||0})
  const minutes=5*Math.ceil((need*pref('goal',1)*100/eff+15)/5)
  return {minutes,bed:clock(start(day,1,h)+60*(m-minutes)),need}
}
const actRow=(name,value,from,to,sleep=false,id=0)=>`<button class="activity" data-action="${sleep?'Slaap':'edit'+id}" style="--c:${sleep?'var(--sleep)':'var(--blue)'}"><b>${icon(sleep?'moon':'walk')}${value}</b><span>${safe(name)}</span><small>${key(from)!==key()?'['+new Date(from*1000).toLocaleDateString('nl-NL',{weekday:'short'})+'] ':''}${clock(from)}<br>${clock(to)}</small></button>`
const zonetime=(d,start,end)=>d?.strain==null?null:d.zoneMin.slice(start,end+1).reduce((a,b)=>a+b,0)
const avg=(field,previous=week.slice(0,-1))=>mean(previous.map(d=>d.night?.[field]))
function graph(){
  const x=i=>23+i*47,y=v=>179-v*7.5
  let svg=''
  for(const v of [0,5,10,15,20])svg+='<path stroke="var(--line)" d="M5 '+y(v)+'h310"/><text x="330" y="'+(y(v)+4)+'">'+v+'</text>'
  for(const k of ['strain','recovery']){
    let last=null
    week.forEach((s,i)=>{
      const r=example?[62,84,67,81,56,71,78][i]:s.night?.recovery,v=k==='strain'?s.strain:r==null?null:r*.21,c=k==='strain'?'var(--blue)':'var(--accent)'
      if(k==='strain')svg+='<text x="'+x(i)+'" y="197">'+new Date(start(s.day)*1000).toLocaleDateString('nl-NL',{weekday:'short'})+'</text>'
      if(v==null){last=null;return}
      if(last)svg+='<line x1="'+last[0]+'" y1="'+last[1]+'" x2="'+x(i)+'" y2="'+y(v)+'" stroke="'+c+'" stroke-width="2"/>'
      svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.5" fill="'+c+'"/>'
      if(k==='recovery')svg+='<text fill="'+recColor(r)+'" x="'+x(i)+'" y="'+(y(v)-9)+'">'+r+'%</text>'
      last=[x(i),y(v)]
    })
  }
  $('week').innerHTML='<svg viewBox="0 0 342 202" text-anchor="middle" fill="var(--mut)" font-size="11" role="img" aria-label="Belasting en herstel per dag">'+svg+'</svg>'
}
function dashboard(){
  const prev=week.slice(0,-1),n=model.night
  const data=[['HRV',n?.hrv,avg('hrv'),' ms'],['Rust-HR',n?.rhr,avg('rhr'),' bpm'],['Slaap',n?.asleepMin,avg('asleepMin'),'time'],['Zone 1–3',zonetime(model,1,3),mean(prev.map(s=>zonetime(s,1,3))),' min'],['Zone 4–5',zonetime(model,4,5),mean(prev.map(s=>zonetime(s,4,5))),' min'],['Huidtemp (nacht)',n?.skinTemp,avg('skinTemp'),' °C'],['Stappen',model.steps,mean(prev.map(d=>d.steps)),''],['Gemeten',model.minutes,null,'time']]
  $('dashboard').innerHTML='<div><div></div><b>VANDAAG</b><span>JIJ NORMAAL</span></div>'+data.map(([name,v,b,u])=>{
    const f=z=>u==='time'?hm(z):txt(z,u,u===' °C'?1:0)
    return '<div>'+name+'<b>'+f(v)+'</b><span>'+(name==='Gemeten'?'':f(b))+'</span></div>'
  }).join('')
}
function render(){
  const n=model.night
  if(tab==='health'){health();return}
  $('rings').innerHTML=[['Slaap','#00d5ff',n?.sleepPerf,100],['Herstel',recColor(n?.recovery),n?.recovery,100],['Belasting','#1e6bff',model.strain,21]].map(([label,color,v,limit])=>`<button data-action="${label}">${ring('',color,v,limit,limit===100?'%':'')}<span class="ringname">${label}</span></button>`).join('')
  $('noNight').hidden=!!n
  const usual=mean(week.slice(0,-1).map(d=>d.steps))
  $('steps').innerHTML=icon('walk')+full(model.steps)+(usual!=null?'<span>normaal '+full(Math.round(usual))+'</span>':'')
  $('acts').innerHTML=n?actRow('Slaap',hm(n.asleepMin),n.onset,n.wake,true):''
  const acts=pref('acts.'+day,[])
  acts.forEach((a,i)=>{
    const [h,m]=a.time.split(':').map(Number),from=start(day,0,h)+60*m,to=from+60*a.min
    const part=rows.filter(s=>s.t>=from&&s.t<to)
    const value=part.length&&!example?strain(part,{...DEFAULT_CALIBRATION,profile:{...DEFAULT_CALIBRATION.profile,...profile}}).strain.toFixed(1):'–'
    $('acts').insertAdjacentHTML('beforeend',actRow(a.name,value,from,to,false,i))
  })
  for(const name of ['add','journal','tonight'])$(name).hidden=!isToday()
  const {word,a}=journalInfo()
  $('jtext').textContent=a?word[0].toUpperCase()+word.slice(1)+(a.length?': '+a.length+' aangetikt':': niets bijzonders'):'Tik aan wat '+word+' gold'
  const {bed,minutes}=plan()
  $('plan').innerHTML=`<span class="row"><span><span class="cap" style="--c:var(--sleep)">${icon('moon')} Bedtijd</span><strong>${bed}</strong></span><span class="inBed"><b>${hm(minutes)}</b><span class="caption">In bed</span></span><span><span class="cap" style="--c:var(--warn)">${icon('clock')} Wekker</span><strong>${safe(wake)}</strong></span></span>`
  const delta=n?.rhr!=null&&avg('rhr')!=null?n.rhr-avg('rhr'):null,high=delta>3
  const line=Number.isFinite(n?.rhr)?'Rust-HR '+fmt(n.rhr)+(delta!=null?' · '+(delta<0?'−':'+')+fmt(Math.abs(delta))+' vs. normaal':''):'Rust-HR'
  const last=stress(rows,n?.rhr||profile.restingHr).at(-1)
  $('healthStatus').innerHTML=`<button class="card" data-action="Vitale waarden"><span class="title">Vitale waarden</span><span class="line" style="--c:${high?'#ff7a00':'var(--accent)'}">${high?'⚠':icon('ok')}<span><b>${!Number.isFinite(n?.rhr)?'GEEN DATA':high?'VERHOOGD':'NORMAAL'}</b>${line}</span></span></button>`
  if(pref('stress',true)&&isToday())$('healthStatus').innerHTML+=`<button class="card" data-action="Stress"><span class="title">Stress</span><span class="line" style="--c:${!last?'var(--mut)':last.hr<1?'var(--accent)':last.hr<2?'var(--warn)':'var(--hr)'}"><strong>${fmt(last?.hr)}</strong><span><b>${!last?'GEEN DATA':last.hr<1?'LAAG':last.hr<2?'MIDDEL':'HOOG'}</b>${last?clock(last.t):''}</span></span></button>`
  $('stressBox').hidden=!pref('curve',true);$('stressName').textContent=isToday()?'Stress vandaag':'Stress'
  graph();dashboard();daily()
}
function daily(){
  if(tab!=='today')return
  const data=stress(rows,model.night?.rhr||profile.restingHr)
  $('daily').style.height=data.length>1?'170px':'auto'
  if(data.length>1)chart('daily',data,start(day),start(day,1),'#00ff5a',true,example,model.night)
  else $('daily').innerHTML='<span class="muted">Nog te weinig metingen vandaag.</span>'
}
function live(){
  if(tab!=='live')return
  const t=now(),connected=band.status==='connected',from=t-300
  const data=example?Array.from({length:301},(_,i)=>({t:from+i,hr:Math.round(133+4*Math.sin(i/15)+5*Math.sin(i/34)+2*Math.cos(i/4)+Math.sin(i*1.3)+Math.sin(i*3.1)),rr:[]})):points.filter(s=>s.t>=from)
  const last=data.at(-1),hr=(example||connected)&&last&&t-last.t<10?last.hr:null,z=hr?hrZone(hr,profile):0
  $('status').hidden=connected||example
  const wait=band.status!=='idle'
  $('liveText').textContent=wait?'Wachten op de band…':'Niet verbonden · verbinden in Instellingen'
  $('status').style.setProperty('--state',wait?'orange':'#8e8e93')
  if($('heart').dataset.bpm!==String(hr)+'-'+z+'-'+profile.maxHr){
    $('heart').dataset.bpm=String(hr)+'-'+z+'-'+profile.maxHr
    $('heart').innerHTML=ring('heart',hr?colors[z]:'#8a939e',hr,profile.maxHr,z?'Zone '+z:'Rust')
  }
  const a=example?summary(data):{min:sessionMin,avg:sum/total,max:sessionMax}
  const mm=total||example?[a.min,a.avg,a.max].map(v=>fmt(v)).join(' / '):'--'
  $('tiles').innerHTML=(pref('minmax',true)?card('Min / gem / max','<strong class="small">'+mm+'</strong>'):'')+(pref('skin',true)?card('Huidtemp','<strong>'+(example?'33.4':temp?temp.skinTemp.toFixed(1):'--')+'</strong> <small>°C</small>'):'')
  if(data.length)chart('current',data,from,t,colors[z])
  else $('current').replaceChildren()
  recording()
}

function health(){
  const n=model.night,age=profile.birth?(now()-start(profile.birth))/31557600:null
  const nights=week.map(s=>s.night).filter(Boolean),fullDays=week.filter(s=>s.minutes>=960)
  const values=k=>nights.map(n=>n[k]).filter(Number.isFinite)
  const factors=[],contrib=(name,n,limit)=>factors.push([name,Math.max(-limit,Math.min(limit,n))])
  if(values('consistency').length>=3)contrib('Slaapregelmaat',(75-mean(values('consistency')))/20,1.5)
  if(nights.length>=3)contrib('Uren slaap',Math.abs(mean(values('asleepMin'))/60-7.5)*.85-.4,2)
  if(fullDays.length>=3){
    contrib('Zones 1–3 per week',(150-7*mean(fullDays.map(d=>zonetime(d,1,3))))/67,2)
    contrib('Zones 4–5 per week',(25-7*mean(fullDays.map(d=>zonetime(d,4,5))))/50,1.5)
  }
  if(profile.strength!=null)contrib('Krachttraining per week',(90-profile.strength)/61,1.5)
  if(profile.steps!=null)contrib('Stappen per dag',(8300-profile.steps)/4000,1.5)
  const rhr=mean(values('rhr')),vo=age&&rhr&&values('rhr').length>=3?15.3*(208-.7*age)/rhr:null
  if(vo){contrib('VO₂max (geschat)',((profile.male===false?40:47)-.35*(age-25)-vo)*.34,3);contrib('Rusthartslag',(rhr-60)*.1,1.5)}
  const offset=factors.reduce((a,f)=>a+f[1],0),pace=Math.max(-1,Math.min(3,1+offset/5)),ok=!!age&&nights.length>=3
  const prompt=!age?card('','Vul je geboortedatum in.<button class="primary profile">Profiel invullen</button>'):''
  const orb=pref('age',true)?`<div class="orb"><strong>${ok?fmt(age+offset):'--'}</strong><span class="cap">Biologische leeftijd</span><b style="color:${ok?(offset>0?'#ff7a00':'#00d5ff'):'var(--mut)'}">${ok?fmt(Math.abs(offset))+' jaar '+(offset>=0?'ouder':'jonger'):'Te weinig data'}</b></div>`:''
  const scale=pref('pace',true)?card('',`<div class="scale">${'<i></i>'.repeat(41)}${ok?'<b style="left:'+((pace+1)*25)+'%"></b>':''}</div><div class="row"><small>−1,0×</small><small>1,0×</small><small>3,0×</small></div><small>${ok?'Vergelijking met vorige week volgt na twee weken meten.':'Te weinig data: het tempo verschijnt na 3 gemeten nachten.'}</small><small>Verouderingstempo; 100% = kalender.</small>`):''
  const skin=values('skinTemp').length>=4&&n?.skinTemp&&avg('skinTemp')?n.skinTemp-avg('skinTemp'):null
  const metricLine=(l,v,b)=>'<div class="metric"><div>'+l+'<small>'+b+'</small></div><strong>'+v+'</strong></div>'
  const monitor=card("Band 's nachts",metricLine('Zuurstof (SpO2)',txt(n?.spo2,'%'),'voorlopige meting, nog niet bevestigd')+metricLine('Huidtemperatuur',skin==null?'--':(skin>=0?'+':'')+fmt(skin,1)+' °C',skin==null?'afwijking verschijnt na 4 nachten':'t.o.v. je normaal')+metricLine('Ademfrequentie',txt(n?.resp,'/min'),'per nacht, tijdens de slaap'))
  const bins=new Map()
  let prev
  for(const s of rows){
    if(s.steps==null||s.t<n?.wake)continue
    const m=Math.floor(s.t/60)
    if(!bins.has(m))bins.set(m,false)
    if(s.steps>prev)bins.set(m,true)
    prev=s.steps
  }
  const inactive=card('Inactiviteit',bins.size?'<strong>'+hm([...bins.values()].filter(x=>!x).length)+'</strong> uur stil vandaag':'<p>Nog geen stappen van de band.</p>')
  const signals=card('Lichaamssignalen',nights.length>=6?vitals(n):'<p>Verschijnt na 6 gemeten nachten: dan is je eigen normaal bekend.</p>')
  const actions=['Maandrapport','Weekrapport','Verbeterpunten'].map(l=>'<button class="card" data-action="'+l+'"><span class="title">'+l+icon('right')+'</span></button>').join('')
  $('healthBody').innerHTML=prompt+orb+scale+monitor+inactive+signals+card('VO₂max (geschat)',txt(vo,' ml/kg/min'))+card('Herstel na inspanning',hrr())+actions+'<button class="wide gray cap" id="life" '+(!age?'disabled':'')+'>Naar levensduur-details</button>'
  $('life').onclick=()=>modal('Levensduur',ok?factors.map(([l,v])=>metric(l,fmt(v,1),'jaar')).join('')+'<p>Eigen schatting op basis van beschikbare dagen. Geen medische meting.</p>':'<p>Te weinig data.</p>')
}
function hrr(){
  const values=[]
  for(const a of pref('acts.'+day,[])){
    const [h,m]=a.time.split(':').map(Number),end=start(day,0,h)+60*(m+a.min)
    const v=t=>mean(rows.filter(s=>Math.abs(s.t-t)<=5).map(s=>s.hr))
    if(v(end)&&v(end+60))values.push(v(end)-v(end+60))
  }
  return values.length?metric('Na 1 minuut',fmt(mean(values)),'bpm'):'<p>Nog geen meting na een activiteit.</p>'
}
function journal(){
  const {word,k,a}=journalInfo()
  const tags=['Alcohol','Laat gegeten','Sport','Laat scherm','Cafeïne na 14:00','Stress',...pref('tags',[])]
  modal('Dagboek','<h2>Wat gold '+word+'?</h2><div id="tags"></div><form id="new"><input id="tag" placeholder="Eigen factor toevoegen" maxlength="60" required><button class="sub">Voeg toe</button></form><button class="primary wide" id="done">Klaar</button>')
  function add(t){$('tags').insertAdjacentHTML('beforeend','<label class="row"><input type="checkbox" value="'+safe(t)+'" '+(a?.includes(t)?'checked':'')+'> '+safe(t)+'</label>')}
  tags.forEach(add)
  $('new').onsubmit=e=>{e.preventDefault();const t=$('tag').value.trim();if(t&&!tags.includes(t)){tags.push(t);set('tags',tags.slice(6));add(t)}$('tag').value=''}
  $('done').onclick=()=>{set(k,all('#tags input:checked').map(i=>i.value));close();render()}
}
function workout(i){
  const acts=pref('acts.'+day,[]),a=acts[i]
  modal(a?'Activiteit wijzigen':'Activiteit toevoegen',`<form id="workout"><label>Activiteit<input id="sport" maxlength="46" required placeholder="Bijvoorbeeld hardlopen" value="${safe(a?.name||'')}"></label><label>Begintijd<input type="time" required id="begin" value="${safe(a?.time||clock(now()))}"></label><label>Duur in minuten<input id="minutes" type="number" min="1" max="1440" value="${a?+a.min:30}" required></label><button class="primary wide">Bewaar</button></form>${a?'<button id="remove" style="color:var(--hr)">Verwijder</button>':''}`)
  function save(){set('acts.'+day,acts);close();render()}
  if(a)$('remove').onclick=()=>{if(confirm('Deze activiteit verwijderen?')){acts.splice(i,1);save()}}
  $('workout').onsubmit=e=>{e.preventDefault();acts[a?i:acts.length]={name:$('sport').value,time:$('begin').value,min:+$('minutes').value};save()}
}
function planner(){
  const {minutes,bed,need}=plan()
  modal('Slaapplanner',metric('Bedtijd',bed)+metric('In bed',hm(minutes))+metric('Slaapbehoefte vannacht',hm(need))+`<form id="planner"><label>Doel<select id="goal"><option value="1">100%</option><option value="0.85">85%</option><option value="0.7">70%</option></select></label><label>Wektijd<input type="time" required id="wake" value="${safe(wake)}"></label><p>Dit is een planning. De webversie kan geen wekker op je band instellen.</p><button class="primary wide">Bewaar</button></form>`)
  $('goal').value=pref('goal',1)
  $('planner').onsubmit=e=>{e.preventDefault();wake=$('wake').value;set('wake',wake);set('goal',+$('goal').value);close();render()}
}
async function report(label){
  const days=label==='Maandrapport'?30:7,history=[]
  modal(label,'<p>Metingen laden…</p>')
  for(let i=days-1;i>=0;i--){
    const k=key(start(day,-i)),d=cache.get(k)
    if(d){history.push(d);continue}
    const full=await read(start(k,-1,18),start(k,1))
    if(!$('dialog').open||$('modalTitle').textContent!==label)return
    history.push(analyze(k,full.filter(s=>s.t>=start(k)),full,profile,history))
  }
  const m=f=>mean(history.map(f))
  modal(label,metric('Gemeten dagen',history.filter(v=>v.minutes).length)+metric('Gemiddelde slaap',hm(m(v=>v.night?.asleepMin)))+metric('Gemiddeld herstel',txt(m(v=>v.night?.recovery),'%'))+metric('Gemiddelde belasting',txt(m(v=>v.strain),'',1))+metric('Stappen per dag',txt(m(v=>v.steps))))
}
function action(label){
  const n=model.night
  const detail=i=>$('rings').children[i].firstChild.outerHTML
  if(label==='Vandaag'){close();choose(key())}
  if(label==='Slaap')modal(label,detail(0)+nightInfo(n)+(n?metric('Slaapefficiëntie',txt(n.efficiency,'%'))+metric('Regelmaat',txt(n.consistency,'%')):''))
  if(label==='Herstel')modal(label,detail(1)+vitals(n)+(n?.recovery==null?'<p>Voor herstel zijn een nacht met HRV en vier eerdere HRV-nachten nodig.</p>':''))
  if(label==='Belasting')modal(label,detail(2)+card('Tijd per zone',model.zoneMin.map((m,i)=>zone(i,m)).join(''))+'<div class="plot" id="hrDay"></div>')
  if(label==='Belasting')chart('hrDay',rows,start(day),start(day,1),'#ff1744',false,example)
  if(label==='Dagboek')journal()
  if(label==='Activiteiten')workout()
  if(label.startsWith('edit'))workout(+label.slice(4))
  if(label==='Vanavond')planner()
  if(label==='Vitale waarden')modal(label,vitals(n))
  if(label==='Stress'){
    const data=stress(rows,n?.rhr||profile.restingHr)
    modal('Stressmonitor',metric('Stress',fmt(data.at(-1)?.hr,1),'/ 3')+['Laag','Middel','Hoog'].map((l,i)=>metric(l,hm(5*data.filter(s=>Math.min(2,Math.floor(s.hr))===i).length))).join('')+'<div id="stressGraph" class="plot"></div>')
    chart('stressGraph',data,start(day),start(day,1),'#00ff5a',true,example,n)
  }
  if(label.endsWith('rapport'))report(label).catch(storageError)
  if(label==='Verbeterpunten')modal(label,n?metric('Slaaptekort',hm(Math.max(0,n.needMin-n.asleepMin)))+metric('Slaapregelmaat',txt(n.consistency,'%'))+metric('Stappen',full(model.steps)):'<p>Nog te weinig metingen.</p>')
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.dataset.action)action(b.dataset.action)
  if(b.classList.contains('profile'))editProfile()
  if(b.classList.contains('import'))importDialog()
  if(b.classList.contains('download')){close();download()}
  if(b.dataset.tip){
    const c=b.closest('article'),p=c.querySelector('.hint')
    if(p){p.remove();return}
    const t={hr:'Het verloop van je hartslag in de laatste vijf minuten.',stress:'Je stressniveau door de dag. Het gekleurde vlak is je slaap.',dash:'Vandaag naast je eigen normaal (gemiddelde van je eerdere dagen).',week:'Of je inspanning en je herstel deze week in balans waren.'}
    c.insertAdjacentHTML('beforeend','<p class="hint">'+t[b.dataset.tip]+'</p>')
  }
})

function importDialog(){
  modal('Metingen importeren',`<p>Kies een of meer hartslagbestanden (HARTSLAG_….csv) of dagbestanden (jjjj-mm-dd.csv) uit Pulse. Kijk in Bestanden onder ‘Op mijn iPhone’ bij Pulse.</p>
  <p>Je bestanden blijven in deze browser. Metingen op dezelfde seconde worden vervangen. De actieve band wordt niet verbroken.</p><button class="primary" id="browse">Kies CSV-bestanden</button>`)
  $('browse').onclick=()=>$('file').click()
}
$('file').onchange=async e=>{
  const files=Array.from(e.target.files)
  e.target.value=''
  if(!files.length)return
  close()
  let count=0,last=0
  try{
    for(const f of files){
      if(f.size>40000000){notice('Kies een CSV-bestand van maximaal 40 MB.');return}
      notice('Metingen lezen…')
      const data=parseCSV(await f.text())
      for(let i=0;i<data.length;i+=4000)await write(data.slice(i,i+4000))
      count+=data.length;last=Math.max(last,data.at(-1)?.t||0)
    }
    if(!count){notice('Geen geldige hartslagmetingen gevonden. Kies een Pulse-bestand met tijd en bpm.');return}
    if(location.hash==='#voorbeeld')history.replaceState(null,'',location.pathname)
    example=false;selectedDay=key();cache.clear();day=key(last);go('today')
    notice(count.toLocaleString('nl-NL')+' metingen ingelezen. Je bekijkt de laatste ingelezen dag.')
  }catch{notice('Import is onderbroken. Controleer het bestand en de vrije ruimte.')}
}
async function download(){
  const d=tab==='live'?key():day
  try{
    const data=await read(start(d),start(d,1))
    if(!data.length){notice('Geen opgeslagen metingen voor deze dag. Voorbeeldgegevens worden niet geëxporteerd.');return}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([csv(data)],{type:'text/csv;charset=utf-8'}))
    link.download='Pulse-'+d+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch{storageError()}
}
window.addEventListener('resize',()=>{live();daily()})
function resume(){
  if(document.hidden)return
  if(key()!==lastDay){if(day===lastDay)day=key();lastDay=key()}
  band.resume();refresh()
}
document.addEventListener('visibilitychange',resume)
window.addEventListener('pageshow',e=>{if(e.persisted)resume()})
setInterval(()=>{if(!document.hidden){live();if(lastDay!==key())resume()}},1000)
setInterval(()=>{if(dirty&&!refreshing&&!document.hidden&&tab!=='live')refresh()},30000)
async function init(){
  try{
    const last=await latest()
    example=location.hash==='#voorbeeld'
    if(last&&!example)day=key(last)
  }catch{storageError()}
  await refresh()
  if(!example&&!await band.restore(pref('device',null),pref('hrOnly',false))&&band.status==='idle')again()
}
init()
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{})
