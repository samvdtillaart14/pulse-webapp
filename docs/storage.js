const ready=new Promise((resolve,reject)=>{
  const req=indexedDB.open('PulseWeb',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('records',{keyPath:'t'})
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
})
export async function read(from,to){
  const db=await ready
  return new Promise((resolve,reject)=>{
    const req=db.transaction('records').objectStore('records').getAll(IDBKeyRange.bound(from,to,false,true))
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
export async function write(rows){
  const db=await ready
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('records','readwrite'),store=tx.objectStore('records')
    for(const row of rows)store.put(row)
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error)
  })
}
export async function latest(){
  const db=await ready
  return new Promise((resolve,reject)=>{
    const req=db.transaction('records').objectStore('records').openKeyCursor(null,'prev')
    req.onsuccess=()=>resolve(req.result?.key)
    req.onerror=()=>reject(req.error)
  })
}
