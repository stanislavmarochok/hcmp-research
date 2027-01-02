import {decode,reviewBytes} from "./annotation-v1.js?rev=fd7b19396f83";
import {readingIssue} from "./key-readings.js?rev=fd7b19396f83";
import {objectsOf} from "./document-data.js?rev=fd7b19396f83";

export function selectDocuments(docs,scope) {
  const tags=scope.tags||(scope.tag?[scope.tag]:[]);
  return docs.filter(doc=>(!scope.ids||scope.ids.has(doc.id))&&
    (!scope.kind||scope.kind===(isLetter(doc)?"letters":"keys"))&&
    (!tags.length||tags.some(tag=>doc.labels.includes(tag))));
}

const isLetter=doc=>doc.kind==="ciphertext"||doc.kind==="message";
export const sectionKeys=["alphabet","ngrams","nulls","codebooks","expressions","metadata","references","other"];
const sections=new Map([
  ["alphabet",["alphabet","letters","letter","abeceda","pismena"]],
  ["ngrams",["ngram_doubled_letters","ngram","ngrams","n_grams","n_gram","n_gramy","zdvojene_pismena"]],
  ["nulls",["null_symbols","nulls","null","nulove_symboly","nulove_prvky","nuly"]],
  ["codebooks",["nomenclator_column","codebook","codebooks","nomenclator","nomenklator"]],
  ["expressions",["expressions","phrases","vyrazy","frazy"]],
  ["metadata",["heading","metadata","nadpis","metadata_section"]],
  ["references",["cross_reference_note","cross_reference","references","odkaz"]]
].flatMap(([key,aliases])=>aliases.map(name=>[name,key])));

// Section membership follows the annotated hierarchy, independently of
// the reading's type. Workspace elements can belong directly to a section.
function sectionLookup(objects,annotations) {
  const parents=new Map(),types=new Map();
  for (const [index,obj] of objects.entries()) {
    const raw=annotations?.[index];
    if (obj.kind==="section") {
      const name=String(obj.section_type||raw?.section_type||obj.caption||raw?.caption||obj.semantic_group||"")
        .normalize("NFD").replace(/\p{M}/gu,"").trim().toLowerCase().replace(/[-\s]+/gu,"_").replace(/_\d+$/u,"");
      types.set(obj.id,sections.get(name)||"other");
    }
    if (obj.parent_id||raw?.sectionParent) parents.set(obj.id,obj.parent_id||raw.sectionParent);
    for (const id of obj.child_ids||[]) if (!parents.has(id)) parents.set(id,obj.id);
  }
  return (id,role)=>{
    const seen=new Set();
    while (id&&!seen.has(id)) {
      if (types.has(id)) return types.get(id);
      seen.add(id);
      id=parents.get(id);
    }
    return role==="null_symbol"?"nulls":role==="metadata"?"metadata":"other";
  };
}

// Measure only whole readings. Combining marks stay with their base letter.
function classify(text) {
  if (/^\p{Nd}+$/u.test(text)) return {form:"numbers",length:[...text].length};
  if (/\s/u.test(text)) return {form:"phrases"};
  if (/^(?:\p{L}\p{M}*)+$/u.test(text)) {
    const length=text.match(/\p{L}/gu).length;
    return {form:length===1?"letters":"grams",length};
  }
  if (/^[\p{S}\p{P}\p{M}]+$/u.test(text)) return {form:"symbols"};
  return {form:"mixed"};
}

function describe({text,symbol,variants,token,classified}) {
  if (text) return {type:"text",value:text,...classify(text)};
  if (symbol) return {type:"symbol",value:symbol,form:"symbols"};
  if (variants?.length) return {type:"variants",value:variants.join(" / "),form:"mixed"};
  if (token) return /^\p{Nd}+$/u.test(token)
    ? {type:"text",value:token,...classify(token)}
    : {type:"token",value:token,form:"mixed"};
  return classified?{type:"unclassified",value:"",form:"symbols"}:{type:"missing",value:"",form:"missing"};
}

const reading=value=>typeof value==="string"||typeof value==="number"?String(value).trim():"";

// Only annotated elements have known boundaries and a location on a scan.
export function documentRows(record) {
  const rows=[];
  const message=isLetter(record);
  const lines=record.transcription?.lines||[];
  const objects=record.scanAnnotations || objectsOf(record,1,1);
  const sectionFor=sectionLookup(objects,record.annotations);
  const {width=1,height=1}=record.image||{};
  for (const [index,a] of objects.entries()) {
    if (a.kind!=="element") continue;
    const role=record.annotations?.[index]?.tokenKind==="null"?"null_symbol":
      a.semantic_role||a.role||a.field||(message?"ciphertext":"unknown");
    const symbol=reading(a.symbol_id||a.symbolId||a.cipherToken?.symbolId||
      (a.element_type==="symbol"&&a.variants?.length===1?a.variants[0]:null));
    const text=reading(a.transcription??a.reading);
    const issue=readingIssue({...a,symbol_id:symbol,transcription:text});
    const id=record.scanAnnotations?"scan-"+index:a.id;
    const token=reading(a.cipherToken);
    const variants=a.variants?.map(reading).filter(Boolean);
    const classified=a.element_type==="symbol"||!!symbol;
    const label=describe({text,symbol,variants,token,classified});
    const section=message?null:sectionFor(a.id,role);
    const [x,y,right,bottom]=a.bbox_xyxy||[];
    const box=a.box||[x/width,y/height,(right-x)/width,(bottom-y)/height];
    const crop=a.crop_ref;
    rows.push({id,number:index+1,role,section,text,symbol,flagged:issue==="uncertain",...label,
      box:box.every(Number.isFinite)&&box[2]>0&&box[3]>0?box:null,
      crop:crop&&crop.width===right-x&&crop.height===bottom-y?crop:null});
  }
  const elements=rows.length;
  const structure=message?{
    elements,lines:lines.length,tokens:lines.reduce((n,line)=>n+(line.elements||line).length,0)
  }:{
    elements,sections:objects.filter(o=>o.kind==="section").length,
    entries:objects.filter(o=>o.kind==="entry").length,
    // Each explicit mapping counts once, including a pair with several alternatives.
    pairs:record.mappings?.length??record.transcription?.pairs?.filter(p=>p.plaintext&&p.ciphertext?.length).length??0
  };
  return {rows,message,structure,image:typeof record.image==="string"?record.image:null};
}

export async function readDocument(doc,signal,workspaceReadings) {
  if (doc.workspace) {
    const {workspaceClient,workspaceRequest}=await import("./workspace-client-D0rs_O04.js?rev=fd7b19396f83");
    const data=await workspaceRequest(workspaceClient.rpc("hcmp_document",{doc_id:doc.id}).abortSignal(signal));
    if (!data) throw Error("Unavailable document");
    return documentRows({kind:data.kind,image:data.image,...workspaceReadings(data)});
  }
  if (!doc.annotationV1) return documentRows(doc);
  const response=await fetch(new URL(".."+doc.annotationV1,import.meta.url),{signal});
  if (!response.ok) throw Error("Unavailable annotations");
  const page=decode(reviewBytes(new Uint8Array(await response.arrayBuffer()),doc.review));
  if (page.page_id!==doc.pageId||!Array.isArray(page.elements)) throw Error("Unexpected page");
  const result=documentRows(page);
  for (const row of result.rows) if (doc.review?.[row.id]?.bbox_xyxy) row.crop=null;
  return result;
}

const layer=role=>role==="plaintext"?"plain":role==="ciphertext"||role==="null_symbol"?"signs":"other";
export const mean=(sum,units)=>units?sum/units:null;
export const layerKeys=["plain","signs","other"];
export const forms=["letters","grams","phrases","numbers","symbols","mixed","missing"];

// A box can carry both a transcription and a graphical class. Use the
// complete reading when it matches, otherwise allow the symbol filter
// to select the class. A union of filters still emits at most one hit.
function match(row,selected,gramLength,digitLength) {
  if (!selected.length) return row;
  const length=row.form==="grams"?gramLength:row.form==="numbers"?digitLength:0;
  const matches=selected.includes(row.form)&&(!length||row.length===length);
  if (matches&&row.form!=="symbols") return row;
  if (selected.includes("symbols")&&row.symbol) return {type:"symbol",form:"symbols",value:row.symbol};
  if (matches) return row;
}

export function summarize(documents,{roles=[],sections=[],selected=[],exact=false,omit=false,gramLength=0,digitLength=0}={}) {
  const frequencies=new Map(),byDocument=[];
  const empty=()=>({elements:0,...Object.fromEntries(forms.map(key=>[key,0])),flagged:0});
  const totals=empty(), layers=Object.fromEntries(layerKeys.map(key=>[key,empty()]));
  const keys={documents:0,elements:0,sections:0,entries:0,pairs:0};
  const messages={documents:0,elements:0,lines:0,tokens:0};
  const lengths={grams:new Set(),numbers:new Set()};
  let flagged=0;
  for (const {doc,data} of documents) {
    const group=data.message?messages:keys;
    group.documents++;
    for (const [k,v] of Object.entries(data.structure)) group[k]+=v;
    const counts=empty();
    const distinct=new Map(),hits=[];
    const image=data.image||doc.image;
    for (const row of data.rows) {
      if (!data.message&&sections.length&&!sections.includes(row.section)) continue;
      const key=layer(row.role);
      if (roles.length&&!roles.includes(key)) continue;
      lengths[row.form]?.add(row.length);
      const label=match(row,selected,gramLength,digitLength);
      if (!label) continue;
      if (row.flagged) {
        flagged++;
        if (omit) continue;
      }
      const {form,type,value,length}=label;
      const normalized=(!exact&&(type==="text"||type==="variants")?value.toLowerCase():value).normalize("NFC");
      const id=type==="text"?normalized:type+"\0"+normalized;
      for (const counter of [totals,layers[key],counts]) {
        counter.elements++;
        counter[form]++;
        if (row.flagged) counter.flagged++;
      }
      const hit={row,layer:key,id,form,type,value,image};
      hits.push(hit);
      const first=distinct.get(id);
      if (first) first.count++;
      else distinct.set(id,{hit,count:1});
      let item=frequencies.get(id);
      if (!item) {
        item={id,type,value,form,length,count:0,documents:new Map(),sample:hit};
        frequencies.set(id,item);
      }
      item.count++;
      let ref=item.documents.get(doc.id);
      if (!ref) {
        ref={doc,count:0,element:row.id,hits:[]};
        item.documents.set(doc.id,ref);
      }
      ref.count++;
      ref.hits.push(hit);
    }
    byDocument.push({doc,counts,image,hits,unique:[...distinct.values()],structure:data.structure,distinct:distinct.size});
  }
  return {totals,frequencies,byDocument,layers,keys,messages,lengths,flagged};
}

export function toCSV(rows) {
  const field=value=>{
    const raw=String(value??"");
    const safe=/^\s*[=+\-@]|^[\t\r\n]/u.test(raw)?"'"+raw:raw;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  return "\uFEFF"+rows.map(row=>row.map(field).join(",")).join("\r\n")+"\r\n";
}
