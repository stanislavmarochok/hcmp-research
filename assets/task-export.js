import {creditFields,unpackDocument} from "./document-credits.js?rev=0cf4cb9296b1";
import {objectsOf} from "./document-data.js?rev=0cf4cb9296b1";
import {decode,fetchBytes,releasePath,reviewBytes} from "./annotation-v1.js?rev=0cf4cb9296b1";

const encode=value=>new TextEncoder().encode(typeof value==="string"?value:JSON.stringify(value,null,2));
const categories=["element","entry","section","line"];
const splits=["train","val","test","supplementary","unassigned"];
export const folder=split=>splits.includes(split)?split:"unassigned";
const active=page=>page.layers?.find(layer=>layer.path===page.activeLayer) || page.layers?.[0];
const safe=value=>String(value).replace(/[^A-Za-z0-9_-]/g,"_");
const bytes=async url=>{
  const res=await fetch(url);
  if (!res.ok) throw Error("Could not read "+url);
  return new Uint8Array(await res.arrayBuffer());
};

// Keep linked documents local to this download. A read-only export must never
// upload new blobs or freeze somebody else's currently accessible workspace.
export async function collectionSource({state,revision,id,catalog,store,getDocument},tools,progress) {
  const snapshot=structuredClone(state);
  snapshot.revision=revision;
  snapshot.datasetId=id;
  const local=new Map();
  async function put(data) {
    const checksum=await tools.hash(data);
    local.set(checksum,data);
    return {checksum,bytes:data.length};
  }
  const seen=new Set(snapshot.pages.map(p=>p.documentId).filter(Boolean));
  for (const documentId of new Set(snapshot.documentIds || [])) {
    if (seen.has(documentId)) continue;
    snapshot.pages.push({id:"linked-"+safe(documentId),pageId:documentId,documentId,review:{},layers:[]});
  }
  for (const page of snapshot.pages) {
    if (!page.documentId || page.image) continue;
    const key=page.documentId;
    progress(key);
    const record=catalog?.find(d=>d.id===key) || unpackDocument(await getDocument(key));
    if (!record?.image) throw Error("Document unavailable · "+key);
    const image=await bytes(record.image);
    const {width,height}=await tools.thumbnail(image);
    let json;
    if (record.annotationV1) {
      json=reviewBytes(await fetchBytes(releasePath("annotations/"+record.pageId+".json")),record.review);
      page.namespace="hcmp.annotation.v1";
      page.pageId=record.pageId;
    } else {
      const annotations=record.annotations || record.scanAnnotations ||
        (record.annotationFile ? decode(await bytes(record.annotationFile)) : []);
      json=encode({version:1,kind:record.kind,annotations,metadata:creditFields(record),plaintext:record.plaintext,transcription:record.transcription});
    }
    const doc=decode(json);
    const ext=image[0]===137?"png":image[0]===255?"jpg":"webp";
    Object.assign(page,{...creditFields(record),width,height,filename:page.id+"."+ext,kind:record.kind,sourceTitle:record.title,
      sourceUpdatedAt:record.updated_at,split:page.split || record.split || doc.metadata?.split || null,
      keyId:page.keyId ?? doc.metadata?.physical_key_id ?? null,image:await put(image),
      layers:[{path:page.pageId+".json",annotation:await put(json)}]});
  }
  const read={get:async ref=>local.get(ref.checksum) || store.get(ref)};
  const files=await tools.archive(snapshot,read,true);
  const saved=decode(files["dataset.json"]);
  return {files,id,version:revision,title:state.title,pages:saved.pages.map(page=>({
    id:page.id,pageId:page.pageId,split:page.split,source:page.documentId,...creditFields(page),
    image:page.image?.path,annotation:active(page)?.annotation.path,width:page.width,height:page.height
  }))};
}

export async function releaseSource(complete,tools,progress) {
  const files=Object.create(null);
  const hashes=decode(await fetchBytes(releasePath("files.json")));
  const ds=decode(await fetchBytes(releasePath("dataset.json")));
  const needed=new Set(ds.pages.flatMap(p=>[p.image,p.annotation]));
  // Every symbol sample is already present in its page's verified crop archive.
  const samples=new Map();
  const queue=Object.entries(hashes).filter(([name])=>{
    if (!complete) return needed.has(name);
    if (!tools.unzip || !/^(?:symbols|symbol-crops)\//.test(name)) return true;
    samples.set(name.split("/").pop(),name);
    return false;
  });
  let next=0, finished=0;
  async function worker() {
    while (next<queue.length) {
      const [name,hash]=queue[next++];
      const data=await fetchBytes(releasePath(name));
      if (await tools.hash(data)!==hash) throw Error("Checksum mismatch · "+name);
      files[name]=data;
      if (samples.size && name.startsWith("refined_crops/")) {
        const crops=tools.unzip(data,member=>samples.has(member));
        for (const [member,crop] of Object.entries(crops)) {
          const path=samples.get(member);
          if (await tools.hash(crop)!==hashes[path]) throw Error("Checksum mismatch · "+path);
          files[path]=crop;
          samples.delete(member);
        }
      }
      if (++finished%5===0 || finished===queue.length) progress(finished+" / "+queue.length+" · "+name);
    }
  }
  await Promise.all(Array.from({length:5},worker));
  if (samples.size) throw Error("Missing sample · "+samples.keys().next().value);
  return {files,id:ds.dataset_id,title:ds.name,version:ds.dataset_version,
    pages:ds.pages.map(p=>({...p,id:p.page_id,pageId:p.page_id,source:"tranchedino-"+p.page_id.toLowerCase().replaceAll("_","-")}))};
}

export async function openScan(data) {
  const bitmap=await createImageBitmap(new Blob([data]),{imageOrientation:"none"});
  const canvas=document.createElement("canvas");
  return {
    width:bitmap.width,height:bitmap.height,
    async crop(x,y,w,h) {
      canvas.width=w;canvas.height=h;
      canvas.getContext("2d").drawImage(bitmap,x,y,w,h,0,0,w,h);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if (!blob) throw Error("Cannot encode crop");
      return new Uint8Array(await blob.arrayBuffer());
    },
    close(){bitmap.close();}
  };
}

export async function taskFiles(source,tasks,symbols=[],progress=()=>{},open=openScan) {
  const {files,pages,id,version,title}=source;
  if (!pages.length) throw Error("No documents in this dataset.");
  if (!tasks.length || tasks.some(t=>!["yolo","coco","types","htr","symbols","complete"].includes(t)))
    throw Error("Select at least one valid task.");
  const has=t=>tasks.includes(t);
  const out=has("complete")?files:Object.create(null);
  const manifest={dataset_id:id,dataset_version:version,title,tasks,pages:[],skipped:[]};
  const crops=Object.fromEntries(["types","htr","symbols"].filter(has).map(t=>[t,[]]));
  const coco={},lists={};
  const groups=new Map();
  for (const symbol of symbols || []) for (const sample of symbol.samples || [])
    groups.set(sample.sourceKey+"/"+sample.elementId,symbol);
  let annotationId=0;
  for (const [index,p] of pages.entries()) {
    progress((index+1)+" / "+pages.length+" · "+p.pageId);
    const raw=files[p.annotation], image=files[p.image];
    const doc=raw?decode(raw):{};
    const split=folder(p.split || doc.metadata?.split);
    const item={id:p.id,page_id:p.pageId,document_id:p.source,split,image:p.image,...creditFields(p),...creditFields(doc),
      research_attribution:doc.metadata?.research_attribution,
      annotation:has("complete")?p.annotation:undefined,source_version:doc.dataset_version};
    manifest.pages.push(item);
    if (!image || !raw) {
      if (image) out[p.image]=image;
      manifest.skipped.push({page:p.id,reason:!image?"no image":"no annotation layer"});
      continue;
    }
    if (!has("yolo")&&!has("coco")&&!Object.keys(crops).length) continue;
    const scan=await open(image);
    try {
      const {width,height}=scan;
      if ((doc.image?.width && doc.image.width!==width) || (doc.image?.height && doc.image.height!==height))
        throw Error("Image dimensions differ · "+p.pageId);
      Object.assign(item,{width,height});
      out[p.image]=image;
      const objects=objectsOf(doc,width,height);
      const lines=[];
      if (has("coco")) {
        coco[split]??={info:{description:title,version:String(version)},images:[],annotations:[],
          categories:categories.map((name,i)=>({name,id:i+1}))};
        coco[split].images.push({id:index+1,width,height,file_name:p.image,page_id:p.pageId});
      }
      for (const [n,obj] of objects.entries()) {
        const [x,y,right,bottom]=obj.bbox_xyxy || [];
        const cls=categories.indexOf(obj.kind==="pair"?"entry":obj.kind);
        if (cls<0 || ![x,y,right,bottom].every(Number.isFinite) || x<0 || y<0 ||
            right>width || bottom>height || right<=x || bottom<=y) {
          manifest.skipped.push({page:p.id,object:obj.id,reason:"invalid bounds or class"});
          continue;
        }
        const w=right-x,h=bottom-y;
        if (has("yolo")) lines.push([cls,(x+w/2)/width,(y+h/2)/height,w/width,h/height].join(" "));
        if (has("coco")) coco[split].annotations.push({id:++annotationId,image_id:index+1,
          category_id:cls+1,bbox:[x,y,w,h],area:w*h,iscrowd:0,source_id:obj.id,
          elementType:["readable","symbol"].includes(obj.element_type)?obj.element_type:undefined,
          transcription:obj.transcription ?? undefined,variants:obj.variants?.length?obj.variants:undefined});
        if (obj.kind!=="element" || !Object.keys(crops).length) continue;
        const group=doc.dataset_id==="tranchedino" && ["0.21","0.22","0.23","0.24","0.25","0.26","0.27","0.28","0.29","0.30"].includes(doc.dataset_version) ?
          groups.get("tranchedino-"+doc.page_id.toLowerCase().replaceAll("_","-")+"/"+obj.id):null;
        const symbol=["0.24","0.25","0.26","0.27","0.28","0.29","0.30"].includes(doc.dataset_version)?obj.symbol_id:group?.status==="provisional"?group.code:obj.symbol_id;
        const labels={};
        if (crops.types) labels.types=obj.element_type || "unknown";
        if (crops.htr && obj.transcription?.trim()) labels.htr=obj.transcription;
        else if (crops.htr && obj.element_type!=="symbol" && obj.variants?.length>1) labels.htr=null;
        if (crops.symbols && (obj.element_type==="symbol" || symbol)) labels.symbols=symbol || null;
        if (!Object.keys(labels).length) continue;
        const path="crops/"+split+"/"+safe(p.id)+"/"+(n+1)+".png";
        const left=Math.floor(x),top=Math.floor(y);
        out[path]=await scan.crop(left,top,Math.ceil(right)-left,Math.ceil(bottom)-top);
        for (const [task,label] of Object.entries(labels)) {
          const entry={page_id:p.pageId,source_id:p.id,element_id:obj.id,split,path,label,
            bbox_xyxy:obj.bbox_xyxy,review_flags:obj.review_flags,verification:obj.semantic_verification_status};
          if (task==="symbols") entry.status=group?.status || (label?"source":"unidentified");
          if (task==="htr" && obj.variants?.length>1) entry.variants=obj.variants;
          crops[task].push(entry);
        }
      }
      if (has("yolo")) {
        const label=p.image.replace(/^images\//,"labels/").replace(/\.[^.]+$/,".txt");
        out[label]=encode(lines.join("\n")+"\n");
        (lists[split]??=[]).push("./"+p.image);
      }
    } finally {scan.close();}
  }
  if (has("yolo")) {
    const yaml=["path: ."];
    for (const [split,paths] of Object.entries(lists)) {
      out[split+".txt"]=encode(paths.join("\n")+"\n");
      yaml.push(split+": "+split+".txt");
    }
    out["data.yaml"]=encode(yaml.join("\n")+"\nnames: "+JSON.stringify(categories)+"\n");
  }
  for (const [split,data] of Object.entries(coco)) out["coco/instances_"+split+".json"]=encode(data);
  for (const [name,items] of Object.entries(crops))
    out[name+"/labels.json"]=encode({dataset_id:id,dataset_version:version,items});
  if(has("symbols")||has("complete")){
    const included=has("symbols")&&!has("complete")?new Set(crops.symbols.map(c=>c.label)):null;
    const classes=symbols.filter(s=>s.composition&&(!included||included.has(s.code)))
      .map(s=>({symbol_id:s.code,composition:s.composition}));
    if(classes.length)out["symbols/compositions.json"]=encode({dataset_id:id,dataset_version:version,classes});
  }
  out["manifest.json"]=encode(manifest);
  return out;
}
