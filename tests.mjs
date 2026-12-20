import test from 'node:test'
import assert from 'node:assert/strict'
import {parseHR,parseCSV,csv,start,analyze,summary,stress} from './docs/core.js'
import {Band} from './docs/band.js'
import {frame,WhoopParser,crc32,crc16Modbus} from './docs/frames.js'
import {hrZone} from './docs/scores.js'
const view=b=>new DataView(Uint8Array.from(b).buffer)
test('Bluetooth: 8/16 bit, RR, energie, contact en afgeknotte packets',()=>{
  assert.equal(parseHR(view([0,72])).hr,72)
  assert.deepEqual(parseHR(view([25,100,0,9,0,0,4,0,2])).rr,[1000,500])
  for(const a of [[],[1,2],[4,70],[0,0],[8,60]])assert.equal(parseHR(view(a)),undefined)
})
test('CSV voor iPhone, dagopslag en webexport',()=>{
  const text='tijd;hr_bpm;rr_ms;batterij_pct\n2025-01-01T10:00:00.123Z;62;965 934;71\n1735725601;63;959;;33.45;1 0 0 0;H;231\n1735725601;68;900;;;;L\nbad;500'
  const s=parseCSV(text)
  assert.equal(s.length,2);assert.equal(s[1].steps,231);assert.equal(s[1].hr,63)
  assert.deepEqual(parseCSV(csv(s)),s)
  assert.deepEqual(summary(s),{min:62,max:63,avg:62.5})
})
test('Zonder metingen geen scores, zonder extra historie geen valse herstelwaarde',()=>{
  const d='2025-03-15',empty=analyze(d,[],[],{})
  assert.equal(empty.strain,null);assert.equal(empty.night,null)
  const data=Array.from({length:7200},(_,i)=>({t:start(d)+i,hr:60,rr:[i%2?976:1024]}))
  const a=analyze(d,data,data,{})
  assert.ok(a.night?.hrv>0);assert.equal(a.night.recovery,null)
  const b=analyze(d,data,data,{},[a,a,a,a])
  assert.ok(b.night.recovery>=1&&b.night.recovery<=99)
})
test('Zones, stappen na tellerreset en stress',()=>{
  const rows=[123,125,1,7].map((steps,t)=>({t,steps,hr:79,rr:[]}))
  assert.equal(analyze('2025-02-01',rows,[],{}).steps,9)
  assert.equal(hrZone(142,{maxHr:190,restingHr:55,zoneMode:'hrr'}),2)
  assert.equal(stress(rows,55)[0].hr,2)
})
test('WHOOP 5 historie met gefragmenteerd frame en 16-bit stappen',()=>{
  const data=new Uint8Array(124),v=new DataView(data.buffer)
  data.set([170,1,116,0,1,0])
  v.setUint16(6,crc16Modbus(data.slice(0,6)),true);data[8]=47;data[9]=18
  v.setUint32(15,1735725601,true);data[22]=60;data[61]=42;data[63]=17
  v.setUint32(120,crc32(data.slice(8,120)),true)
  const p=new WhoopParser()
  p.handleChunk(data.slice(0,25),'a');p.handleChunk(data.slice(25),'a')
  assert.equal(p.records[0].steps,42);assert.equal(p.records[0].hr,60)
  data[25]++;p.handleChunk(data,'a');assert.ok(p.badFrames)
})
test('Zoeken geeft bruikbare feedback en opent nooit vanzelf een tweede apparaatkiezer',async()=>{
  for(const [failure,expected] of [
    [new DOMException('Denied','NotAllowedError'),/Privacy en beveiliging/],
    [new TypeError('Invalid UUID'),/Invalid UUID/],
    ['Bluetooth powered off',/Zet Bluetooth aan/],
    [new DOMException('Cancelled','NotFoundError'),/Geen band gekozen/],
    [null,/apparatenlijst/],
    [{code:115},/115/]
  ]){
    let error,alternative,count=0
    const b=new Band({state(){},error:(msg,alt)=>{error=msg;alternative=alt}},
      {bluetooth:{requestDevice(){count++;throw failure}}})
    await b.pick()
    assert.equal(b.status,'idle');assert.equal(count,1)
    assert.match(error,expected);assert.equal(alternative,true)
  }
})
test('Na geweigerde zoekopties kan een nieuwe tik alleen hartslag aanvragen',async()=>{
  const c=new EventTarget(),calls=[],services=[]
  c.startNotifications=async()=>c
  let last,error
  const gatt={connect:async()=>gatt,getPrimaryService:async id=>{
    services.push(id)
    return {getCharacteristic:async name=>{assert.equal(name,'heart_rate_measurement');return c}}
  }}
  const platform={bluetooth:{async requestDevice(options){
    calls.push(options)
    if(options.acceptAllDevices)throw new TypeError('Invalid options')
    return {gatt}
  }}}
  const b=new Band({state(){},live:s=>last=s,error:msg=>error=msg},platform)
  await b.pick();assert.match(error,/Invalid options/);assert.equal(calls.length,1)
  const picked=b.pick(true)
  assert.deepEqual(calls[1],{filters:[{services:['heart_rate']}]})
  await picked
  assert.deepEqual(services,['heart_rate']);assert.equal(b.status,'connected')
  c.value=view([0,72]);c.dispatchEvent(new Event('characteristicvaluechanged'))
  assert.equal(last.hr,72);assert.equal(b.writer,null)
  b.stop()
})
test('Verbindingsfout na kiezen wordt niet gemeld als geweigerde toegang',async()=>{
  let error
  const b=new Band({state(){},error:msg=>error=msg},{bluetooth:{requestDevice:async()=>({
    gatt:{connect:async()=>{throw new Error('disconnected')}}
  })}})
  await b.pick()
  assert.equal(b.status,'idle');assert.match(error,/Verbinding mislukt/)
})
test('Gesimuleerde BLE-band: ontvangen, historie alleen lezen, verbreken',async()=>{
  let last,called=0,options
  const b=new Band({live:s=>last=s,state:()=>{},error:assert.fail,canSync:()=>true,sync:()=>{}},
    {bluetooth:{requestDevice:async request=>{options=request;return d}}})
  const c=new EventTarget();c.startNotifications=async()=>c
  const d=new EventTarget()
  d.gatt={connected:true,connect:async()=>d.gatt,disconnect(){d.gatt.connected=false},getPrimaryService:async id=>{
    if(id==='0000180d-0000-1000-8000-00805f9b34fb')return {getCharacteristic:async()=>c}
    throw Error('niet aanwezig')
  }}
  await b.pick()
  assert.deepEqual(options,{acceptAllDevices:true,optionalServices:[
    '0000180d-0000-1000-8000-00805f9b34fb','0000180f-0000-1000-8000-00805f9b34fb','fd4b0001-cce1-4033-93ce-002d5875f58a'
  ]})
  assert.equal(b.status,'connected');c.value=view([0,99]);c.dispatchEvent(new Event('characteristicvaluechanged'));assert.equal(last.hr,99)
  b.writer={writeValueWithResponse:async data=>{called++;assert.deepEqual([...data],frame(1,22,[0]))}}
  await b.sync();await b.sync();assert.equal(called,1)
  b.stop();assert.equal(b.status,'idle');assert.equal(d.gatt.connected,false)
  c.value=view([0,77]);c.dispatchEvent(new Event('characteristicvaluechanged'));assert.equal(last.hr,99)
})

test('Herverbinden: getDevices zonder kiezer, anders zoekt een tik alleen de vorige band',async()=>{
  const c=new EventTarget();c.startNotifications=async()=>c
  const d=new EventTarget();d.id='abc';d.name='WHOOP 4C123'
  d.gatt={connected:true,connect:async()=>d.gatt,disconnect(){},getPrimaryService:async()=>({getCharacteristic:async()=>c})}
  let picked=0
  const ui={state(){},live(){},error:assert.fail}
  const b=new Band(ui,{bluetooth:{getDevices:async()=>[d],requestDevice:async()=>{picked++;return d}}})
  assert.equal(await b.restore('abc',true),true);assert.equal(b.status,'connected');assert.equal(picked,0)
  b.stop()
  assert.equal(await new Band(ui,{bluetooth:{requestDevice:async()=>d}}).restore('abc'),false)
  assert.equal(await new Band(ui,{bluetooth:{getDevices:async()=>[]}}).restore('abc'),false)
  assert.equal(await new Band(ui,{bluetooth:{getDevices:async()=>{throw Error('x')}}}).restore('abc'),false)
  let options
  const n=new Band(ui,{bluetooth:{requestDevice:async o=>{options=o;return d}}})
  await n.pick(false,'WHOOP 4C123')
  assert.deepEqual(options.filters,[{name:'WHOOP 4C123'}]);assert.equal(options.acceptAllDevices,undefined)
  n.stop()
  await n.pick(true,'WHOOP 4C123')
  assert.deepEqual(options,{filters:[{name:'WHOOP 4C123',services:['heart_rate']}]})
  n.stop()
})
