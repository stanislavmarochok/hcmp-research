import {r as React} from "./index-CWRCWwTA.js?rev=fd7b19396f83";

const labels = {
  elements:["Element detection","Detekcia prvkov"],
  pairs:["Pair detection","Detekcia dvojíc"],
  sections:["Section detection","Detekcia sekcií"],
  classification:["Readable text vs. symbols","Rozlíšenie textu a symbolov"],
  transcription:["Transcriptions","Prepisy"],
  identification:["Symbol identification","Identifikácia symbolov"],
  samples:["Samples","Vzorky"],
  geometry:["Geometric shape","Geometrický tvar"]
};
const stages = {
  key:["elements","pairs","sections","classification","transcription","identification"],
  message:["elements","classification","transcription","identification"],
  symbol:["samples","geometry"]
};
const el=(...args)=>React.createElement(...args);
const backend=()=>import("./workspace-client-D0rs_O04.js?rev=fd7b19396f83");
const revisions=new WeakMap();

// Uploaded records are invalidated by database triggers. For published files,
// the same review must follow an item from the grid to its detail page.
async function targetFor(kind,id,record){
  const key=kind+":"+id;
  if(!record)return key;
  if(!revisions.has(record)){
    const content=kind==="symbol" ? [record.samples,record.composition,record.geometry,record.letterCrops] :
      [record.image,record.annotationV1,record.transcription,record.scanAnnotations,record.review];
    const bytes=new TextEncoder().encode(JSON.stringify(content));
    revisions.set(record,crypto.subtle.digest("SHA-256",bytes).then(hash=>
      Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")));
  }
  return key+":"+await revisions.get(record);
}

// Batch the cards mounted in one render without keeping a session-wide permission cache.
const pending=[];
function readStatus(key){
  return new Promise((resolve,reject)=>{
    if(!pending.length)setTimeout(flush,0);
    pending.push({key,resolve,reject});
  });
}
async function flush(){
  const requests=pending.splice(0,250);
  if(pending.length)setTimeout(flush,0);
  try{
    const [{workspaceClient,workspaceRequest},targets]=await Promise.all([
      backend(),Promise.all(requests.map(r=>r.key()))
    ]);
    const result=await workspaceRequest(workspaceClient.rpc("hcmp_verification_status",{targets:[...new Set(targets)]})
      .abortSignal(AbortSignal.timeout(10000)));
    requests.forEach((request,i)=>request.resolve({target:targets[i],...result}));
  }catch(error){requests.forEach(request=>request.reject(error))}
}

function seal(){
  return el("svg",{width:18,height:18,viewBox:"0 0 24 24",fill:"none","aria-hidden":true},
    el("path",{fill:"currentColor",d:"M12 1 15 3 19 3.6 20.5 7 23 10 22 14 22 17 18 19 16 22 12 21.5 8 22 6 19 2 17 2 14 1 10 3.5 7 5 3.6 9 3Z"}),
    el("path",{d:"m7.5 12 3 3 6-6",stroke:"white",strokeWidth:2.4,strokeLinejoin:"round",strokeLinecap:"round"}));
}

export function Verification({record,id=record?.id,kind=record?.kind,language,user,card=false,updated}){
  if(kind==="ciphertext")kind="message";
  const sk=language==="sk",steps=stages[kind];
  const [result,setResult]=React.useState(null);
  const [busy,setBusy]=React.useState(false);
  const [error,setError]=React.useState(false);
  const [retry,reload]=React.useState(0);
  const item=React.useMemo(()=>({kind,id,record,user,updated,retry}),[kind,id,record,user,updated,retry]);
  React.useEffect(()=>{
    if(!id||!steps)return;
    let live=true;
    setError(false);
    readStatus(()=>targetFor(kind,id,record)).then(data=>{
      if(live)setResult({...data,item});
    },()=>{if(live)setResult({item,failed:true})});
    return ()=>{live=false};
  },[item]);
  if(!result||result.item!==item)return null;
  if(result.failed)return !card&&user?el("button",{type:"button",className:"text-link verification-retry",onClick:()=>reload(retry+1)},
    sk?"Overenie nie je dostupné · Skúsiť znova":"Verification unavailable · Retry"):null;
  const {target,items,canVerify}=result;
  const checks=items?.[target]||[];
  const count=steps.filter(s=>checks.includes(s)).length;
  const complete=count===steps.length;
  const title=sk?"Overené":"Verified";
  const badge=el("span",{className:"verified-mark",title,role:"img","aria-label":title},seal(),!card&&title);
  if(card||!user||!canVerify)return complete?badge:null;

  async function toggle(step,checked){
    setBusy(true);
    setError(false);
    try{
      const {workspaceClient,workspaceRequest}=await backend();
      const saved=await workspaceRequest(workspaceClient.rpc("hcmp_set_verification",
        {target,step,checked,expected:updated||null}).abortSignal(AbortSignal.timeout(12000)));
      setResult(current=>current?.item===item?{...current,...saved}:current);
    }catch{setError(true)}
    finally{setBusy(false)}
  }
  return el("details",{className:"verification"},
    el("summary",null,complete?badge:el("span",null,sk?"Overenie":"Verification"),
      el("span",{className:"verification-count","aria-live":"polite"},count+" / "+steps.length),
      el("svg",{width:14,height:14,viewBox:"0 0 16 16","aria-hidden":true},
        el("path",{d:"m3 6 5 5 5-5",fill:"none",stroke:"currentColor",strokeWidth:1.6}))),
    el("div",{className:"verification-checks","aria-busy":busy},
      steps.map(step=>el("label",{key:step},
        el("input",{type:"checkbox",checked:checks.includes(step),"aria-disabled":busy,
          onChange:event=>{if(!busy)toggle(step,event.target.checked)}}),labels[step][sk?1:0]))),
    error&&el("div",{role:"alert"},sk?"Zmenu sa nepodarilo uložiť. Obnovte stránku a skúste znova.":
      "Couldn’t save. Refresh the page and try again."));
}
