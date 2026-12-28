// Personal drawings have their own store. They never impersonate a manuscript crop.
const table="drawings";
const stores=new Map();
export function drawingStore(owner){
  if(typeof owner!=="string"||!owner)throw Error("Sign in to manage samples.");
  if(!stores.has(owner))stores.set(owner,openStore(owner));
  return stores.get(owner);
}
function openStore(owner){
let opening;
function database() {
  if (!opening) opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open("hcmp-symbol-drawings-"+owner,1);
    request.onupgradeneeded=()=>{
      const store=request.result.createObjectStore(table,{keyPath:"id"});
      store.createIndex("symbol",["symbolId","created","id"],{unique:true});
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();opening=null;};
      resolve(db);
    };
  }).catch(error=>{opening=null;throw error;});
  return opening;
}

async function transaction(write,run) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(table,write?"readwrite":"readonly");
    const store=tx.objectStore(table);
    tx.onabort=()=>reject(tx.error);
    try {
      const result=run(store);
      tx.oncomplete=()=>resolve(result());
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

const range=id=>id?IDBKeyRange.bound([id],[id,[]]):undefined;
let countsCache;
function drawingCounts(){
  if(countsCache)return countsCache;
  countsCache=transaction(false,store=>{
    const counts=new Map();
    const request=store.index("symbol").openKeyCursor();
    request.onsuccess=()=>{
      const cursor=request.result;
      if(!cursor)return;
      const [id]=cursor.key;
      counts.set(id,(counts.get(id)||0)+1);
      cursor.continue();
    };
    return ()=>counts;
  }).catch(error=>{countsCache=null;throw error;});
  return countsCache;
}

function drawings(id,offset=0,limit=12) {
  return transaction(false,store=>{
    const index=store.index("symbol"),key=range(id);
    const total=index.count(key);
    const rows=[];
    const request=index.openCursor(key,"prev");
    request.onsuccess=()=>{
      const cursor=request.result;
      if(!cursor)return;
      if(offset){const skip=offset;offset=0;cursor.advance(skip);return;}
      rows.push(cursor.value);
      if(rows.length<limit)cursor.continue();
    };
    return ()=>({rows,total:total.result});
  });
}

// Notify other tabs after the write has committed, including when a user goes
// back to the library from a symbol opened in a separate window.
const updates=new EventTarget();
const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("hcmp-drawings-v1-"+owner):null;
function signal(id){
  // An insertion needs one indexed count, even with thousands of other samples.
  if(!id)countsCache=null;
  else if(countsCache){
    const updated=transaction(false,store=>{
      const request=store.index("symbol").count(range(id));
      return ()=>request.result;
    });
    countsCache=Promise.all([countsCache,updated]).then(([previous,n])=>{
      const next=new Map(previous);
      if(n)next.set(id,n);else next.delete(id);
      return next;
    }).catch(()=>{countsCache=null;return drawingCounts();});
  }
  updates.dispatchEvent(new CustomEvent("change",{detail:id}));
}
if(channel)channel.onmessage=event=>signal(event.data);
function changed(id){signal(id);channel?.postMessage(id);}
function subscribe(callback){
  updates.addEventListener("change",callback);
  return ()=>updates.removeEventListener("change",callback);
}
async function saveDrawing(record) {
  await transaction(true,store=>{store.put(record);return ()=>{};});
  changed(record.symbolId);
}
async function removeDrawing(record) {
  await transaction(true,store=>{store.delete(record.id);return ()=>{};});
  changed(record.symbolId);
}

const schema="hcmp.drawings.v1";
const encoder=new TextEncoder();
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validId=/^[A-Za-z0-9_-]{1,140}$/;
const pathFor=(code,id)=>"drawings/"+code+"/"+id+".png";
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0));

async function downloadDrawings(symbol,progress) {
  const {drawingZip,downloadFile}=await import("./managed-datasets-DLKy2dIB.js?rev=b8a6fc62e228");
  const {rows}=await drawings(symbol?.id,0,Infinity);
  if (!rows.length)throw Error("Empty collection");
  const files=Object.create(null),items=[];
  for (const {id,symbolId,code,name,created,png,width,height} of rows) {
    const path=pathFor(code,id);
    files[path]=new Uint8Array(await png.arrayBuffer());
    items.push({id,symbol_id:symbolId,label:code,name,created,path,width,height,
      source:"hand_drawn",document_id:null});
    if(items.length%50===0){progress(items.length+" / "+rows.length);await yieldFrame();}
  }
  files["symbols/labels.json"]=encoder.encode(JSON.stringify({schema,items},null,2));
  downloadFile(drawingZip(files),"hcmp-drawings-"+(symbol?.code||"all")+".zip");
}

async function restoreDrawings(file,progress) {
  const {drawingUnzip}=await import("./managed-datasets-DLKy2dIB.js?rev=b8a6fc62e228");
  const files=drawingUnzip(new Uint8Array(await file.arrayBuffer()));
  const {schema:format,items}=JSON.parse(new TextDecoder().decode(files["symbols/labels.json"]));
  if(format!==schema || !Array.isArray(items) || !items.length)throw Error("Invalid archive");
  const seen=new Set(),rows=[];
  for(const item of items) {
    const {id,symbol_id:symbolId,label:code,name,created,path,width,height}=item;
    if(typeof id!=="string"||!uuid.test(id)||seen.has(id)||typeof symbolId!=="string"||
       !validId.test(symbolId)||typeof code!=="string"||!validId.test(code)||
       typeof name!=="string"||name.length>500||typeof created!=="string"||
       !Number.isFinite(Date.parse(created))||item.source!=="hand_drawn"||item.document_id!==null||
       path!==pathFor(code,id))throw Error("Invalid drawing");
    seen.add(id);
    const bytes=files[path];
    if(!bytes||bytes.length<32||bytes.length>2*1024*1024||
      ![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw Error("Invalid PNG");
    const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(width!==header.getUint32(16)||height!==header.getUint32(20)||
      width<1||height<1||width>1024||height>1024)throw Error("Invalid dimensions");
    const png=new Blob([bytes],{type:"image/png"});
    const bitmap=await createImageBitmap(png);
    bitmap.close();
    rows.push({id,symbolId,code,name,created,width,height,png});
    if(rows.length%50===0){progress(rows.length+" / "+items.length);await yieldFrame();}
  }
  const added=await transaction(true,store=>{
    let count=0;
    for (const row of rows) {
      const request=store.getKey(row.id);
      request.onsuccess=()=>{if(request.result===undefined){store.add(row);count++;}};
    }
    return ()=>count;
  });
  if(added)changed(null);
  return added;
}
return {drawingCounts,drawings,saveDrawing,removeDrawing,subscribe,downloadDrawings,restoreDrawings};
}
