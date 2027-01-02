import {uniqueTags} from "./document-tags.js?rev=3625c64de96a";
// The archive trigger checks every asset path against auth.uid() before snapshotting.
// Never infer the publisher from user-editable fields in the manifest.
import {compose,components} from "./symbol-geometry.js?rev=3625c64de96a";
import {decode,fetchBytes,reviewBytes,releasePath} from "./annotation-v1.js?rev=3625c64de96a";

const curator="bd8cbb04-f247-4c3b-befd-315075d079f2";
export const isAdmin=account=>account?.user?.id===curator;
const marker=curator+"/catalog-review-v1.json";
const backend=()=>import("./workspace-client-D0rs_O04.js?rev=3625c64de96a");
let current;

async function latest(){
  const {publicWorkspaceClient:client,workspaceRequest:read}=await backend();
  const [row]=await read(client.from("hcmp_dataset_versions")
    .select("dataset_id,revision,state").contains("assets",[marker]).eq("published",true)
    .order("created_at",{ascending:false}).limit(1).abortSignal(AbortSignal.timeout(6000)));
  return row||{revision:0,state:{title:"HCMP · Library revisions",format:"hcmp-review-1",pages:[],sources:[],documents:{},symbols:{},samples:{}}};
}

// Five curator removals are incorporated in the v0.25 baseline. Retire only
// those exact null deltas. A new removal saved after migration still applies.
export function rebaseReview(state){
  if(state.tranchedinoVersion)return state;
  for(const [page,number] of [["s097_R","0098"],["s097_R","0125"],["s097_R","0141"],["s088_R","0052"],["s087_R","0048"]]){
    const id=page+"_refined_element_"+number;
    const edits=state.documents["tranchedino-"+page.toLowerCase().replace("_","-")];
    if(state.samples[id]!==null||edits?.[id]?.symbol_id!==null)continue;
    delete state.samples[id];
    delete edits[id].symbol_id;
    if(!Object.keys(edits[id]).length)delete edits[id];
  }
  state.tranchedinoVersion="0.25";
  return state;
}

export async function reviewedCatalog(catalog){
  try{current=await latest()}catch{
    current=null;
    return {...catalog,offlineReview:true};
  }
  const {documents,symbols,samples,tags}=rebaseReview(current.state);
  const byCode=new Map(catalog.symbols.map(s=>[s.code,s]));
  for(const doc of catalog.documents)if(documents[doc.id]){
    doc.review=documents[doc.id];
    if(doc.review.message)Object.assign(doc,doc.review.message);
    const {acquisition_project,acknowledgements}=doc.review.metadata||{};
    if(acquisition_project!=null)doc.metadata.acquisition_project=acquisition_project;
    if(acknowledgements!=null)doc.metadata.acknowledgements=acknowledgements;
  }
  for(const doc of catalog.documents)if(Array.isArray(tags?.[doc.id]))doc.tags=uniqueTags(tags[doc.id]);
  for(const symbol of catalog.symbols){
    const changes=symbols[symbol.id];
    if(changes?.parts){
      const graph=compose(changes.parts);
      symbol.composition={version:1,sampleId:symbol.composition?.sampleId,...graph,status:"edited"};
    }
    symbol.samples=symbol.samples.filter(sample=>!Object.hasOwn(samples,sample.elementId));
  }
  for(const entry of Object.values(samples)){
    if(entry)byCode.get(entry.code)?.samples.push(entry.sample);
  }
  for(const symbol of catalog.symbols){
    const graph=symbol.composition;
    if(graph&&!symbol.samples.some(s=>s.id===graph.sampleId))graph.sampleId=symbol.samples[0]?.id;
  }
  // Include encrypted-document crops in the version reviewed on each symbol page.
  const byId=new Map([...catalog.symbols,...catalog.legacy?.symbols||[]].map(s=>[s.id,s]));
  for(const doc of [...catalog.documents,...catalog.legacy?.documents||[]]){
    if(!["ciphertext","message"].includes(doc.kind))continue;
    for(const mark of doc.scanAnnotations||[]){
      const symbol=byId.get(mark.symbolId??mark.cipherToken?.symbolId);
      if(!symbol||mark.kind!=="element"||!mark.box)continue;
      if(!symbol.letterCrops)Object.defineProperty(symbol,"letterCrops",{value:[]});
      symbol.letterCrops.push([doc.id,mark.box]);
    }
  }
  return catalog;
}

async function publish(account,change){
  if(!isAdmin(account))throw Error("Administrator sign-in required.");
  if(!current)throw Error("Unable to load revisions. Reload before editing.");
  const {workspaceClient:client,workspaceRequest:read}=await backend();
  const previous=current;
  const state=structuredClone(previous.state);
  await change(state);
  const live=await latest();
  const conflict="The library changed. Reload before editing.";
  if(live.dataset_id!==previous.dataset_id||live.revision!==previous.revision)throw Error(conflict);
  const table=()=>client.from("hcmp_datasets");
  // A retry can reuse a draft left by an interrupted publish.
  const [draft]=await read(table().select("id,revision").contains("assets",[marker]).order("revision",{ascending:false}).limit(1));
  if(draft && (draft.id!==previous.dataset_id || draft.revision!==previous.revision)){
    const fresh=await latest();
    if(fresh.dataset_id!==previous.dataset_id||fresh.revision!==previous.revision||
      previous.dataset_id&&draft?.id!==previous.dataset_id)throw Error(conflict);
  }
  const data={state,assets:[marker],visibility:"public"};
  if(!draft){
    if(previous.dataset_id)throw Error(conflict);
    const {error}=await client.storage.from("hcmp-archive").upload(marker,
      new Blob([JSON.stringify({format:state.format})],{type:"application/json"}));
    if(error&&String(error.statusCode)!=="409")throw error;
    // Visibility is owner-updatable only, new datasets start private.
    const created=await read(table().insert({state,assets:data.assets}).select("id,revision").single());
    return finish(created);
  }
  return finish(draft);
  async function finish(row){
    const saved=await read(table().update(data).eq("id",row.id).eq("revision",row.revision).select("revision").maybeSingle());
    if(!saved)throw Error(conflict);
    await read(client.rpc("hcmp_publish_dataset",{target:row.id,expected:saved.revision}));
    window.location.reload();
  }
}

// Editor tags and the corresponding transcription share one revision.
function storeDocumentTags(state,id,tags) {
  if(!Array.isArray(tags))return;
  state.tags??={};
  state.tags[id]=uniqueTags(tags);
}
export function publishMessage(account,id,message,tags){
  return publish(account,state=>{
    state.documents[id]={message};
    storeDocumentTags(state,id,tags);
  });
}
export function publishTags(account,docs,tag,remove){
  return publish(account,state=>{
    for (const doc of docs) {
      if (doc.workspace||!Array.isArray(doc.tags)) throw Error("Unsupported document");
      const tags=new Set(doc.tags);
      if (remove) tags.delete(tag);
      else tags.add(tag);
      storeDocumentTags(state,doc.id,[...tags]);
    }
  });
}
export function saveParts(account,symbol,parts){
  return publish(account,state=>{
    if(!parts.length)throw Error("Empty composition");
    state.symbols[symbol.id]={version:2,parts:components(parts)};
  });
}
export function unlink(account,sample){
  return publish(account,state=>{
    const {elementId,sourceKey}=sample;
    const edits=state.documents[sourceKey]??={};
    const delta=edits[elementId]??={};
    delta.symbol_id=null;
    state.samples[elementId]=null;
  });
}

function crop(scan,[x,y,right,bottom]){
  const canvas=document.createElement("canvas");
  canvas.width=right-x;
  canvas.height=bottom-y;
  canvas.getContext("2d").drawImage(scan,-x,-y);
  return canvas.toDataURL();
}
export async function publishPage(account,record,bytes,symbols){
  const original=await fetchBytes(releasePath("annotations/"+record.pageId+".json"));
  const baseline=decode(original),before=decode(reviewBytes(original,record.review)),after=decode(bytes);
  if(after.page_id!==record.pageId)throw Error("Wrong page");
  return publish(account,async state=>{
    const edits=state.documents[record.id]={};
    let scan;
    for(const key of ["sections","entries","elements"]){
      for(const [i,item] of after[key].entries()){
        const delta=Object.fromEntries(Object.entries(item).filter(([field,value])=>
          JSON.stringify(value)!==JSON.stringify(baseline[key][i][field])));
        if(Object.keys(delta).length)edits[item.id]=delta;
        if(key!=="elements")continue;
        const old=before.elements[i];
        const moved=String(old.bbox_xyxy)!==String(item.bbox_xyxy);
        if(item.symbol_id===old.symbol_id&&!moved&&old.element_type===item.element_type)continue;
        const existing=symbols.find(s=>s.samples.some(row=>row.elementId===item.id));
        const shape=item.symbol_id?symbols.find(s=>s.code===item.symbol_id):
          (item.element_type==="symbol"&&existing?.status==="unidentified"?existing:null);
        if(item.symbol_id&&(!shape||item.element_type!=="symbol"))throw Error("Check symbol ID · "+item.id);
        if(!shape){state.samples[item.id]=null;continue}
        let sample=existing?.samples.find(s=>s.elementId===item.id);
        if(!sample||moved){
          if(!scan){scan=new Image();scan.src=record.image;await scan.decode()}
          sample={id:item.id+"_occ",sourceKey:record.id,elementId:item.id,
            bbox:item.bbox_xyxy,image:crop(scan,item.bbox_xyxy)};
        }
        state.samples[item.id]={code:shape.code,sample};
      }
    }
    if(after.metadata){
      const {tags,...metadata}=after.metadata;
      edits.metadata=metadata;
      storeDocumentTags(state,record.id,tags);
    }
  });
}
