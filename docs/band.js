import {parseHR,now} from './core.js'
import {WhoopParser,frame} from './frames.js'
const uuid=n=>'fd4b000'+n+'-cce1-4033-93ce-002d5875f58a'
const standard=id=>'0000'+id+'-0000-1000-8000-00805f9b34fb'
const hr=standard('180d'),battery=standard('180f')
function selectionError(e){
  // Sommige browsers geven een tekst of een foutcode terug in plaats van een DOMException.
  const reason=[e?.name,typeof e==='string'?e:e?.message,e?.code].filter(Boolean).join(' ').slice(0,200)
  const detail=reason?' ('+reason+')':''
  if(/powered.?off|turned off|bluetooth (is )?(off|disabled)/i.test(reason))
    return 'Zet Bluetooth aan in de instellingen van je telefoon en zoek opnieuw.'
  if(/NotFoundError|AbortError|cancel/i.test(reason))
    return 'Geen band gekozen. Zet Heart Rate Broadcast aan in WHOOP en zoek opnieuw.'
  if(/NotAllowedError|SecurityError|unauthori[sz]ed|permission|denied/i.test(reason))
    return 'Controleer de Bluetooth-toegang van je browser. Op iPhone vind je Bluefy onder Instellingen → Privacy en beveiliging → Bluetooth.'+detail
  if(/TypeError|unsupported|invalid|NotSupportedError/i.test(reason))
    return 'De browser kon deze zoekopdracht niet starten. Probeer de andere zoekmethode.'+detail
  return 'De apparatenlijst kon niet worden geopend. Controleer of Bluetooth aanstaat en Bluefy toegang heeft.'+detail
}
export class Band {
  constructor(ui,platform=globalThis.navigator){
    this.platform=platform
    this.ui=ui;this.status='idle';this.seq=0;this.tries=0;this.listeners=[]
    this.lost=()=>{if(this.device)this.retry()}
  }
  state(s){this.status=s;this.ui.state(s)}
  // Geeft true als de band zonder apparaatkiezer wordt verbonden. Bij false kan de app
  // een knop tonen, want requestDevice() vraagt altijd een tik van de gebruiker.
  async restore(id,hrOnly=false){
    if(!id||!this.platform?.bluetooth?.getDevices)return false
    try{
      const d=(await this.platform.bluetooth.getDevices()).find(item=>item.id===id)
      if(this.status!=='idle')return true
      if(!d)return false
      this.hrOnly=hrOnly
      this.device=d;d.addEventListener?.('gattserverdisconnected',this.lost)
      this.tries=1
      await this.connect()
      return true
    }catch{return false}
  }
  // Met name toont de kiezer alleen de eerder gekozen band, zodat één tik volstaat.
  async pick(hrOnly=false,name=null){
    if(this.status!=='idle')return
    this.hrOnly=hrOnly
    this.state('select')
    const options=name?(hrOnly?{filters:[{name,services:['heart_rate']}]}:
      {filters:[{name}],optionalServices:[hr,battery,uuid(1)]}):
      hrOnly?{filters:[{services:['heart_rate']}]}:
      {acceptAllDevices:true,optionalServices:[hr,battery,uuid(1)]}
    let device
    try{
      device=await this.platform.bluetooth.requestDevice(options)
    }catch(e){
      if(this.status!=='select')return
      this.stop();this.ui.error(selectionError(e),!hrOnly);return
    }
    if(this.status!=='select')return
    if(!device?.gatt?.connect){
      this.stop();this.ui.error('Geen bruikbare band gekozen. Kies je hartslagband opnieuw.',!hrOnly);return
    }
    this.device=device
    device.addEventListener?.('gattserverdisconnected',this.lost)
    await this.connect()
  }
  clear(){
    clearTimeout(this.timer);clearTimeout(this.syncTimer)
    for(const [ch,fn] of this.listeners)ch.removeEventListener?.('characteristicvaluechanged',fn)
    this.listeners=[];this.writer=null;this.battery=null;this.lastRR=null;this.lastHR=null;this.version={}
  }
  stop(){
    const d=this.device;this.device=null;this.tries=0;this.clear()
    d?.removeEventListener?.('gattserverdisconnected',this.lost)
    if(d?.gatt?.connected)d.gatt.disconnect?.()
    this.state('idle')
  }
  retry(){
    this.clear();this.state('retry')
    const delay=Math.min(30000,1500*2**Math.min(5,this.tries++))
    this.timer=setTimeout(()=>{this.timer=null;this.connect()},delay)
  }
  async connect(){
    if(!this.device)return
    this.clear()
    const ver=this.version,active=()=>ver===this.version,d=this.device
    this.state(this.tries?'retry':'connecting')
    const listen=async(ch,cb)=>{
      if(!active())return
      const fn=e=>{if(active())cb(e.target.value)}
      this.listeners.push([ch,fn])
      ch.addEventListener('characteristicvaluechanged',fn)
      await ch.startNotifications()
    }
    try{
      const g=await d.gatt.connect()
      if(!active()){if(this.device!==d)g.disconnect();return}
      let normal=false,custom=false
      try{
        const svc=await g.getPrimaryService(this.hrOnly?'heart_rate':hr)
        await listen(await svc.getCharacteristic(this.hrOnly?'heart_rate_measurement':standard('2a37')),v=>{
          const s=parseHR(v)
          if(s){this.lastHR=s.t;if(this.lastRR&&s.t-this.lastRR.t<3)s.rr=this.lastRR.rr;this.ui.live(s)}
        })
        normal=true
      }catch{}
      if(!active())return
      if(!this.hrOnly)try{
        const svc=await g.getPrimaryService(uuid(1)),p=new WhoopParser()
        await listen(await svc.getCharacteristic(uuid(5)),v=>{
          p.handleChunk(new Uint8Array(v.buffer,v.byteOffset,v.byteLength),'data')
          for(const row of p.live.splice(0)){
            if(!row.hr)continue
            const s={t:now(),hr:row.hr,rr:row.rr}
            if(s.rr.length)this.lastRR=s
            if(!normal||!this.lastHR||s.t-this.lastHR>3)this.ui.live(s)
          }
          for(const r of p.records.splice(0)){
            if(!r.hr||r.time>now()+60)continue
            this.ui.record({t:r.time,hr:r.hr,rr:r.rr,q:r.motion.every(Number.isFinite)?r.motion:null,skinTemp:r.skinTemp,steps:r.steps,spo2:r.spo2,rec:true})
          }
          p.trims.length=p.responses.length=0
          if(p.seen.size>100000)p.seen.clear()
        })
        custom=true
        const w=await svc.getCharacteristic(uuid(2))
        if(active())this.writer=w
      }catch{}
      if(!active())return
      if(!normal&&!custom){
        if(this.tries){this.retry();return}
        this.stop();this.ui.error('Geen hartslag ontvangen. Zet Heart Rate Broadcast aan in WHOOP en kies je band opnieuw.',!this.hrOnly);return
      }
      this.tries=0;this.state('connected')
      if(this.hrOnly)return
      try{
        const bat=await (await g.getPrimaryService(battery)).getCharacteristic(standard('2a19'))
        const update=v=>{if(active()&&v.byteLength&&v.getUint8(0)<=100)this.battery=v.getUint8(0)}
        if(bat.properties?.read)update(await bat.readValue())
        if(bat.properties?.notify)await listen(bat,update)
      }catch{}
      if(active())this.syncTimer=setTimeout(()=>this.sync(),3000)
    }catch{
      if(!active())return
      if(this.tries)this.retry()
      else {this.stop();this.ui.error('Verbinding mislukt. Houd de band dichtbij, sluit andere verbindingen met de band en probeer opnieuw.')}
    }
  }
  async sync(manual=false){
    if(!this.writer||!this.ui.canSync()||(!manual&&now()-(this.requested||0)<120))return
    this.requested=now()
    // Alleen historie opvragen. Geen bevestiging (cmd 23) die records van de band kan wissen.
    const msg=Uint8Array.from(frame(++this.seq,22,[0]))
    try{
      if(this.writer.writeValueWithResponse)await this.writer.writeValueWithResponse(msg)
      else await this.writer.writeValue(msg)
      this.ui.sync('Historie opgevraagd. De band bepaalt welke metingen beschikbaar zijn.')
    }catch{this.ui.sync('Geen historie ontvangen. Probeer het opnieuw met de band dichtbij.')}
  }
  resume(){
    if(this.status==='retry'&&this.timer&&this.device&&!this.device.gatt.connected){clearTimeout(this.timer);this.timer=null;this.connect();return}
    if(this.status!=='connected')return
    if(!this.device.gatt.connected)this.retry()
    else this.sync()
  }
}

