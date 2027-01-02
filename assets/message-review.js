import {TagField} from "./document-tag-controls.js?rev=3625c64de96a";
import {r as React} from "./index-CWRCWwTA.js?rev=3625c64de96a";
import {publishMessage} from "./library-review.js?rev=3625c64de96a";
const el=(...args)=>React.createElement(...args);

// Retain the originally recorded row and ordering when a box has no explicit parent.
function messageFields(record,boxes,symbols){
  const codes=new Map(symbols.map(s=>[s.code,s.id]));
  const source=record.scanAnnotations;
  const original=new Map(source.map((item,i)=>[item.editorId||"scan-"+i,item]));
  const old=box=>original.get(box.id);
  const lines=boxes.filter(b=>b.type==="line").sort((a,b)=>a.y-b.y);
  const rows=new Map(lines.map((line,i)=>[line.id,old(line)?.row??i]));
  const bounds=b=>[b.x,b.y,b.w,b.h];
  const scanAnnotations=lines.map(b=>({...old(b),kind:"line",editorId:b.id,row:rows.get(b.id),box:bounds(b)}));
  const tokens=record.transcription.lines.map(()=>[]);
  const start=new Map(record.reviewBoxes?.map(b=>[b.id,b])||[]);
  const elements=boxes.filter(b=>b.type==="element").map(b=>{
    const previous=old(b);
    const row=rows.get(b.parent)??previous?.row;
    if(row==null)throw Error("Choose a parent line for each new element.");
    const symbol=b.symbol&&codes.get(b.symbol);
    if(b.symbol&&!symbol)throw Error("Choose a catalog symbol for this example.");
    const value=b.tokenKind==="untranscribed"?null:b.variants?.[0];
    const unchanged=start.get(b.id);
    const keep=previous&&unchanged&&unchanged.symbol===b.symbol&&String(unchanged.variants)===String(b.variants)&&b.tokenKind===unchanged.tokenKind;
    const token=keep
      ?record.transcription.lines[previous.row]?.[previous.index] :symbol?{symbolId:symbol}:value||"";
    return {row,b,previous,token,keep};
  }).sort((a,b)=>a.row-b.row||a.b.x-b.b.x);
  for(const {row,b,previous,token,keep} of elements){
    const line=tokens[row]??=[];
    scanAnnotations.push({...previous,kind:"element",editorId:b.id,row,index:line.length,box:bounds(b),
      ...(keep?{}:{field:b.tokenKind==="literal"?"plaintext":"ciphertext",
        cipherToken:token,symbolId:token?.symbolId,reading:undefined,unidentifiedSymbol:!token})});
    line.push(token);
  }
  return {scanAnnotations,transcription:{...record.transcription,lines:tokens},reviewBoxes:boxes};
}

export function MessageReview({message:record,initial,account,language,symbols,Editor,copy,close,catalog=[]}){
  const [baseline]=React.useState(()=>record.reviewBoxes||initial());
  const [boxes,set]=React.useState(baseline);
  const [tags,update]=React.useState(record.tags||[]);
  const [busy,wait]=React.useState(false),[error,fail]=React.useState("");
  const sk=language==="sk";
  async function save(){
    wait(true);
    try{await publishMessage(account,record.id,messageFields({...record,reviewBoxes:baseline},boxes,symbols),tags)}
    catch(e){fail(e.message);wait(false)}
  }
  return el("section",{className:"document-surface contribution"},
    el("h1",null,record.title[language]),
    el(TagField,{language,value:tags,onChange:update,disabled:busy,suggestions:catalog.flatMap(doc=>doc.tags||[]),
      hint:sk?"Štítky sa zverejnia s dokumentom.":"These tags will be published with the document."}),
    el(Editor,{document:{kind:"message",title:record.title[language],image:record.image,annotations:boxes},
      copy,language,symbols,busy,onChange:set}),
    error&&el("p",{role:"alert"},error),
    el("div",{className:"contribution-actions"},
      el("button",{type:"button",className:"button button-secondary",onClick:close,disabled:busy},sk?"Zrušiť":"Cancel"),
      el("button",{type:"button",className:"button button-primary",onClick:save,disabled:busy},busy?"…":sk?"Zverejniť zmeny":"Publish changes")));
}
