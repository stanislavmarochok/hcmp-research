import {decode,reviewBytes} from "./annotation-v1.js?rev=1a3b26c08143";
import {readingIssue} from "./key-readings.js?rev=1a3b26c08143";
import {objectsOf} from "./document-data.js?rev=1a3b26c08143";

export function selectDocuments(docs,scope) {
  if (scope.ids) return docs.filter(d=>scope.ids.has(d.id));
  if (scope.tag) return docs.filter(d=>d.labels.includes(scope.tag));
  return docs;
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
  const message=record.kind==="ciphertext"||record.kind==="message";
  const lines=record.transcription?.lines||[];
  const objects=record.scanAnnotations || objectsOf(record,1,1);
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
    rows.push({id,number:index+1,role,text,symbol,flagged:issue==="uncertain",...label});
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
  return {rows,message,structure};
}

export async function readDocument(doc,signal,workspaceReadings) {
  if (doc.workspace) {
    const {workspaceClient,workspaceRequest}=await import("./workspace-client-D0rs_O04.js?rev=1a3b26c08143");
    const data=await workspaceRequest(workspaceClient.rpc("hcmp_document",{doc_id:doc.id}).abortSignal(signal));
    if (!data) throw Error("Unavailable document");
    return documentRows({kind:data.kind,...workspaceReadings(data)});
  }
  if (!doc.annotationV1) return documentRows(doc);
  const response=await fetch(new URL(".."+doc.annotationV1,import.meta.url),{signal});
  if (!response.ok) throw Error("Unavailable annotations");
  const page=decode(reviewBytes(new Uint8Array(await response.arrayBuffer()),doc.review));
  if (page.page_id!==doc.pageId||!Array.isArray(page.elements)) throw Error("Unexpected page");
  return documentRows(page);
}

const layer=role=>role==="plaintext"?"plain":role==="ciphertext"?"signs":role==="null_symbol"?"nulls":"other";
export const mean=(sum,units)=>units?sum/units:null;
export const layerKeys=["plain","signs","nulls","other"];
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

export function summarize(documents,{roles=[],selected=[],exact=false,omit=false,gramLength=0,digitLength=0}={}) {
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
    const distinct=new Set();
    let firstMissing;
    for (const row of data.rows) {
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
      distinct.add(id);
      for (const counter of [totals,layers[key],counts]) {
        counter.elements++;
        counter[form]++;
        if (row.flagged) counter.flagged++;
      }
      if (form==="missing") firstMissing??=row.id;
      let item=frequencies.get(id);
      if (!item) {
        item={id,type,value,form,length,count:0,documents:new Map()};
        frequencies.set(id,item);
      }
      item.count++;
      let ref=item.documents.get(doc.id);
      if (!ref) {
        ref={doc,count:0,element:row.id,hits:[]};
        item.documents.set(doc.id,ref);
      }
      ref.count++;
      ref.hits.push({row,layer:key});
    }
    byDocument.push({doc,counts,firstMissing,structure:data.structure,distinct:distinct.size});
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
