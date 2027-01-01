import {decode,reviewBytes} from "./annotation-v1.js?rev=888972b6fb41";
import {readingIssue} from "./key-readings.js?rev=888972b6fb41";
import {objectsOf} from "./document-data.js?rev=888972b6fb41";

export function selectDocuments(docs,scope) {
  if (scope.ids) return docs.filter(d=>scope.ids.has(d.id));
  if (scope.tag) return docs.filter(d=>d.labels.includes(scope.tag));
  return docs;
}

// Keep one row per element. A mark with two labels contributes to both
// inventories, but never becomes two occurrences in the text.
export function documentRows(record) {
  const rows=[];
  const message=record.kind==="ciphertext"||record.kind==="message";
  const lines=record.transcription?.lines||[];
  const objects=record.scanAnnotations || objectsOf(record,1,1);
  const plain=record.transcription?.plaintext??record.plaintext;
  for (const [index,a] of objects.entries()) {
    if (a.kind!=="element") continue;
    const role=record.annotations?.[index]?.tokenKind==="null"?"null_symbol":
      a.semantic_role||a.field||(message?"ciphertext":"unknown");
    const symbol=a.symbol_id||a.symbolId||a.cipherToken?.symbolId||
      (a.element_type==="symbol"&&a.variants?.length===1?a.variants[0]:null);
    const text=a.transcription??a.reading;
    const issue=readingIssue(record.scanAnnotations?{...a,symbol_id:symbol,transcription:text}:a);
    rows.push({id:a.id,role,text:typeof text==="string"?text.trim():"",symbol,
      flagged:issue==="uncertain",missing:!text&&!symbol&&!a.cipherToken&&!a.variants?.length,classified:a.element_type==="symbol"||!!symbol});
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
  // Message lines are opaque token IDs. Count tokens separately and read
  // only the human transcription fields, never row IDs, notes or filenames.
  if (plain&&!rows.some(r=>r.role==="plaintext"&&r.text)) {
    for (const text of Array.isArray(plain)?plain:String(plain).split(/\r?\n/)) {
      if (text.trim()) rows.push({role:"plaintext",text:text.trim(),supplement:true});
    }
  }
  return {rows,message,structure};
}

export async function readDocument(doc,signal,workspaceReadings) {
  if (doc.workspace) {
    const {workspaceClient,workspaceRequest}=await import("./workspace-client-D0rs_O04.js?rev=888972b6fb41");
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
const windowed=(sequence,n,separator,emit)=>{
  for (let i=0;i+n<=sequence.length;i++) emit(sequence.slice(i,i+n).join(separator));
};
export function summarize(documents,{role="all",exact=false,omit=false,unit="letters",size=2}={}) {
  const types=["words","letters","grams","symbols","digits"];
  const frequencies=Object.fromEntries(types.map(k=>[k,new Map()]));
  const empty=()=>({elements:0,words:0,letters:0,grams:0,symbols:0,digits:0,readings:0,missing:0,flagged:0,unclassified:0});
  const totals=empty(),byDocument=[];
  const layers={plain:empty(),signs:empty(),nulls:empty(),other:empty(),all:empty()};
  const keys={documents:0,elements:0,sections:0,entries:0,pairs:0};
  const messages={documents:0,elements:0,lines:0,tokens:0};
  for (const {doc,data} of documents) {
    const group=data.message?messages:keys;
    group.documents++;
    for (const [k,v] of Object.entries(data.structure)) group[k]+=v;
    const counts=empty();
    const vocabulary=new Set();
    let firstMissing;
    for (const row of data.rows) {
      const key=layer(row.role),included=role==="all"||key===role;
      function increment(field) {
        layers[key][field]++;
        if (included) counts[field]++;
      }
      if (!row.supplement) increment("elements");
      if (row.missing) { increment("missing"); if(included) firstMissing??=row.id; }
      if (row.flagged&&row.text) increment("flagged");
      if (row.classified&&!row.symbol) increment("unclassified");
      function count(kind,value) {
        increment(kind);
        if (!included) return;
        const map=frequencies[kind];
        let item=map.get(value);
        if (!item) {
          item={value,count:0,documents:new Map()};
          map.set(value,item);
        }
        item.count++;
        let ref=item.documents.get(doc.id);
        if (!ref) {
          ref={doc,count:0,element:row.id,text:row.text};
          item.documents.set(doc.id,ref);
        }
        ref.count++;
      }
      if (row.symbol) count("symbols",row.symbol);
      if (!row.text||omit&&row.flagged) continue;
      increment("readings");
      const text=(exact?row.text:row.text.toLowerCase()).normalize("NFC");
      const words=text.match(/(?:\p{L}\p{M}*)+/gu)||[];
      const gram=value=>count("grams",value);
      if (unit==="words") windowed(words,size," ",gram);
      for (const word of words) {
        count("words",word);
        if (included) vocabulary.add(word);
        const letters=word.match(/\p{L}\p{M}*/gu);
        for (const letter of letters) count("letters",letter);
        if (unit==="letters") windowed(letters,size,"",gram);
      }
      for (const digit of text.match(/\p{Nd}/gu)||[]) count("digits",digit);
    }
    for (const k in totals) totals[k]+=counts[k];
    byDocument.push({doc,counts,firstMissing,structure:data.structure,distinct:vocabulary.size});
  }
  for (const key of ["plain","signs","nulls","other"])
    for (const field in totals) layers.all[field]+=layers[key][field];
  return {totals,frequencies,byDocument,layers,keys,messages};
}

export function toCSV(rows) {
  const field=value=>{
    const raw=String(value??"");
    const safe=/^\s*[=+\-@]|^[\t\r\n]/u.test(raw)?"'"+raw:raw;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  return "\uFEFF"+rows.map(row=>row.map(field).join(",")).join("\r\n")+"\r\n";
}
