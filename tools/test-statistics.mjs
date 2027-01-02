import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {documentTags,editTags,setTags,tagsOf,uniqueTags} from "../assets/document-tags.js";
import {mean,forms,sectionKeys,documentRows,readDocument,summarize,selectDocuments,toCSV} from "../assets/statistics-data.js";
import {storedCrop} from "../assets/statistics-crops.js";

const a={id:"a",tags:["tranchedino"]},b={id:"b",tags:[]};
let tags=editTags([a,b],{},"  Twin   Leaves   ",false);
assert.deepEqual(tagsOf(a,tags),["tranchedino","twin leaves"]);
assert.deepEqual(tagsOf(b,tags),["twin leaves"]);
tags=editTags([a],tags,"TRANCHEDINO",true);
assert.deepEqual(tagsOf({...a,tags:["tranchedino","new"]},tags),["new","twin leaves"]);
assert.deepEqual(tagsOf(a,editTags([a],tags,"Tranchedino",false)),["tranchedino","twin leaves"]);
assert.deepEqual(a.tags,["tranchedino"]);
assert.deepEqual(uniqueTags(["  #Leaf  One","LEAF one",null,"","A\u0301","á"]),["leaf one","á"]);
const changedTags=setTags(a,tags,["working"]);
assert.deepEqual(tagsOf(a,changedTags),["working"]);
assert.deepEqual(tagsOf({...a,tags:["tranchedino","shared"]},changedTags),["shared","working"]);
assert.deepEqual(setTags(a,changedTags,a.tags),{b:tags.b});
const directory=documentTags({documents:[a,b]},"tester",changedTags);
assert.deepEqual(directory.options,["twin leaves","working"]);
assert.deepEqual(directory.get({id:"a"}),["working"]);
assert.deepEqual(directory.get({id:"b",tags:["new"]}),["new","twin leaves"]);
assert.deepEqual(directory.get({id:"unlisted",tags:["#Archive"]}),["archive"]);
assert.deepEqual(selectDocuments([a,b],{ids:new Set(["b"])}),[b]);
assert.deepEqual(selectDocuments([a,b],{ids:new Set()}),[]);

// Preserve punctuation and multiword phrases. Keep repeats on the same scan.
const fixture=(doc,readings)=>({doc,data:documentRows({annotations:readings.map((transcription,i)=>({
  id:doc.id+i,type:"element",role:i===1?"ciphertext":"plaintext",transcription
}))})});
const set=[fixture(a,["Dux, II","DUX, II","a","aa","New New York"]),fixture(b,["Dux, II","abc","42"])];
const combinedText=summarize(set);
const dux=combinedText.frequencies.get("dux, ii");
assert.equal(combinedText.totals.elements,8);
assert.equal(dux.count,3);
assert.equal(dux.documents.size,2);
assert.deepEqual(dux.documents.get("a").hits.map(h=>h.row.id),["a0","a1"]);
assert.deepEqual(dux.documents.get("a").hits.map(h=>h.layer),["plain","signs"]);
assert.equal(summarize(set,{exact:true}).frequencies.get("Dux, II").count,2);
assert.equal(summarize(set,{roles:["signs"]}).frequencies.get("dux, ii").count,1);
for (const value of ["a","aa","abc","42","new new york"])assert.equal(combinedText.frequencies.get(value).count,1);

// A phrase, number or n-gram is an indivisible annotation in every view.
const full=[fixture(a,["rex da vinci","bla","123","Rex Teador","012","abcd","a\u0304\u0301","Pᵃ","3¹","&"]),
  fixture(b,["bla","123","b","1","á","a\u0301","Rex  Teador"])];
const values=options=>[...summarize(full,options).frequencies.keys()];
const allElements=summarize(full);
assert.equal(allElements.totals.elements,17);
assert.equal(allElements.frequencies.get("rex da vinci").count,1);
assert.equal(allElements.frequencies.get("bla").count,2);
assert.equal(allElements.frequencies.get("123").count,2);
assert.equal(allElements.frequencies.get("á").count,2);
for(const part of ["rex","da","vinci","teador","l","a","bl","la","2","3","12","23"])assert(!allElements.frequencies.has(part));
for(const single of ["b","1"])assert.equal(allElements.frequencies.get(single).count,1);
assert.deepEqual(values({selected:["letters"]}),["ā\u0301","b","á"]);
assert.deepEqual(values({selected:["phrases"]}),["rex da vinci","rex teador","rex  teador"]);
assert.deepEqual(values({selected:["numbers"]}),["123","012","1"]);
assert.deepEqual(values({selected:["numbers"],digitLength:1}),["1"]);
assert.deepEqual(values({selected:["grams"],gramLength:2}),["pᵃ"]);
assert.deepEqual(values({selected:["grams"],gramLength:3}),["bla"]);
assert.deepEqual(values({selected:["grams"],gramLength:4}),["abcd"]);
assert.deepEqual(values({roles:["signs"],selected:["grams","numbers"]}),["bla","123"]);
assert.deepEqual(values({roles:["plain","signs"],selected:["grams","numbers"],gramLength:3,digitLength:1}),["bla","1"]);
assert.deepEqual(values({selected:["mixed","symbols"]}),["3¹","&"]);
assert.equal(summarize(full,{roles:["plain"]}).frequencies.get("bla").count,1);
assert.equal(summarize(full,{selected:["grams","numbers"]}).byDocument[0].distinct,5);
assert.deepEqual(values({selected:forms}),values());

const records=[{doc:a,data:documentRows({annotations:[
  {type:"element",role:"plaintext",transcription:"Anna, á a\u0301 a\u0304\u0301 127"},
  {type:"element",role:"plaintext",transcription:"ANNA!"},
  {type:"element",role:"ciphertext",transcription:"Pᵃ",elementType:"symbol",symbol:"SYM_1656"},
  {type:"element",role:"plaintext",transcription:"Dubio?"},
  {type:"element",variants:["either","or"]},
  {type:"section",transcription:"do not count"}
]})},{doc:b,data:documentRows({kind:"ciphertext",transcription:{lines:[["K79-X3","SYM_1656"]],plaintext:["anna","two words"]},
  scanAnnotations:[{kind:"element",cipherToken:"K79-X3",reading:"123"},{kind:"element",cipherToken:"012"},{kind:"element",cipherToken:0}]})}];
const sample=summarize(records,{omit:true});
assert.equal(sample.flagged,1);
assert.equal(sample.messages.tokens,2);
assert.equal(sample.totals.elements,7);
assert.equal(sample.layers.plain.elements,2);
assert.equal(sample.layers.signs.elements,4);
assert.equal(sample.frequencies.get("pᵃ").count,1);
assert(!sample.frequencies.has("dubio?"));
assert(!sample.frequencies.has("two words"));
assert(!sample.frequencies.has("anna"));
assert.deepEqual([...summarize(records,{selected:["numbers"]}).frequencies.keys()],["123","012","0"]);
const signs=summarize(records,{selected:["symbols"]});
assert.equal(signs.totals.elements,1);
assert.equal([...signs.frequencies.values()][0].value,"SYM_1656");
const union=summarize(records,{selected:["symbols","grams"]});
assert.equal(union.totals.elements,1);
assert.equal(union.frequencies.get("pᵃ").count,1);
assert.equal(summarize(records,{selected:["symbols","grams"],gramLength:3}).totals.symbols,1);
assert.match(toCSV([["x,y",'"a"',"=SUM()"]]),/"x,y","""a""","'=SUM\(\)"/u);
assert.equal(summarize([]).totals.elements,0);
assert.equal(mean(0,0),null);
assert.equal(mean(5,2),2.5);
const workspace=documentRows({kind:"key",transcription:{pairs:[
  {plaintext:{},ciphertext:[{},{}]},{plaintext:{},ciphertext:[]}
]},annotations:[{type:"section"},{type:"pair"},{type:"pair"},
  {type:"element",role:"plaintext",variants:["A"]},{type:"element",role:"ciphertext",symbol:"HCMP-S1"},
  {type:"element",tokenKind:"null",variants:["0"]}]});
assert.deepEqual(workspace.structure,{elements:3,sections:1,entries:2,pairs:1});
assert.equal(summarize([{doc:a,data:workspace}],{roles:["signs"],sections:["nulls"]}).totals.numbers,1);
const custom=documentRows({kind:"key",annotations:[
  {id:"letters",type:"section",caption:"Alphabet"},
  {id:"nulls",type:"section",caption:"Nulls"},
  {id:"pair",type:"pair",parent:"letters"},
  {id:"first",type:"element",parent:"pair",role:"plaintext",variants:["A"]},
  {id:"second",type:"element",sectionParent:"nulls",tokenKind:"null",variants:["123"],x:.1,y:.3,w:.1,h:.2},
  {id:"third",type:"element",parent:"nulls",tokenKind:"null",variants:["bla"]},
  {id:"fourth",type:"element",role:"ciphertext",parent:"fourth",variants:["abc"]}
]});
assert.deepEqual(custom.rows.map(row=>row.section),["alphabet","nulls","nulls","other"]);
assert.deepEqual(custom.rows[1].box,[.1,.3,.1,.2]);
assert.deepEqual([...summarize([{doc:a,data:custom}],{roles:["signs"],sections:["nulls"]}).frequencies.keys()],["123","bla"]);

globalThis.fetch=async url=>new Response(await readFile(url));
const root=new URL("../library/",import.meta.url);
const {documents}=JSON.parse(await readFile(new URL("catalog.json",root)));
const all=documents.map(d=>({...d,labels:tagsOf(d,{})}));
const sources=selectDocuments(all,{tag:"tranchedino"});
assert.equal(sources.length,76);
assert.equal(selectDocuments(all,{tag:"examples"}).length,18);
assert.equal(selectDocuments(all,{kind:"keys"}).length,76);
assert.equal(selectDocuments(all,{kind:"letters"}).length,18);
assert.equal(selectDocuments(all,{tags:["examples","tranchedino"]}).length,94);
assert.equal(selectDocuments(all,{kind:"keys",tags:["examples"]}).length,0);
assert.equal(selectDocuments([{...a,kind:"key",labels:["a","b"]}],{tags:["a","b"],ids:new Set(["a"])}).length,1);
const input=await Promise.all(sources.map(async doc=>({doc,data:await readDocument(doc)})));
const corpus=summarize(input);
const nulls=summarize(input,{roles:["signs"],sections:["nulls"]});
assert.deepEqual(nulls.totals,{elements:362,letters:33,grams:71,phrases:0,numbers:14,symbols:237,mixed:7,missing:0,flagged:34});
assert.equal(nulls.byDocument.filter(doc=>doc.hits.length).length,48);
assert.equal(summarize(input,{sections:["nulls"]}).totals.elements,425);
assert.equal(summarize(input,{sections:["alphabet","ngrams"]}).totals.elements,4484+753);
assert.equal(sectionKeys.reduce((n,section)=>n+summarize(input,{sections:[section]}).totals.elements,0),9318);
const repeated=corpus.byDocument.find(d=>d.doc.pageId==="s097_R");
assert.equal(repeated.hits.length,124);
assert.equal(repeated.unique.length,113);
assert.equal(repeated.unique.find(x=>x.hit.id==="b").count,3);
assert.equal(repeated.unique.reduce((sum,x)=>sum+x.count,0),repeated.counts.elements);
assert(repeated.hits.every(hit=>hit.row.box&&hit.row.crop));
const additions=input.filter(({doc})=>["s140_R","s160_R","s166_R","s167_R"].includes(doc.pageId));
const columns=summarize(additions);
assert.deepEqual(columns.keys,{documents:4,sections:9,entries:84,elements:163,pairs:79});
assert.equal(columns.layers.plain.elements,79);
assert.equal(columns.layers.signs.elements,79);
assert.equal(columns.layers.other.elements,5);
assert.equal(columns.layers.other.symbols,1);
assert.equal(columns.totals.missing,0);
assert.equal(columns.totals.flagged,33);
assert.equal(columns.totals.elements,163);
const columnSigns=summarize(additions,{selected:["symbols"]});
assert.equal(columnSigns.totals.symbols,15);
assert.equal(summarize(additions,{omit:true}).totals.elements,130);
assert.equal(mean(columns.keys.pairs,columns.keys.documents),19.75);
assert.equal(columns.frequencies.get("xᵒₒ").count,1);
assert.equal([...columnSigns.frequencies.values()].find(item=>item.value==="SYM_1802").count,1);
assert.equal(corpus.totals.elements,9318);
assert.equal(corpus.frequencies.get("re ferrando").count,15);
assert.equal(corpus.frequencies.get("sunt").documents.size,1);
assert.equal(corpus.totals.missing,69);
const symbols=summarize(input,{selected:["symbols"]});
const classes=[...symbols.frequencies.values()].filter(item=>item.type==="symbol");
assert.equal(classes.length,1457);
assert.equal(classes.reduce((n,item)=>n+item.count,0),3157);
assert.equal(symbols.frequencies.get("&").count,21);
assert.equal(symbols.totals.symbols,3179);
const leaf=sources.find(d=>d.pageId==="s125_R");
const id="s125_R_refined_element_0154";
const original=await readDocument(leaf);
const changed=await readDocument({...leaf,review:{[id]:{transcription:"updated reading"}}});
assert.equal(original.rows.find(r=>r.id===id).text,"Dᵒ");
assert.equal(changed.rows.find(r=>r.id===id).text,"updated reading");
const example=selectDocuments(all,{tag:"examples"}).map(doc=>({doc,data:documentRows(doc)}));
const combined=summarize([...input,...example]);
assert.equal(combined.totals.elements,11644);
const locations=new Set();
for(const item of combined.frequencies.values()){
  for(const {doc,count,hits} of item.documents.values()){
    assert.equal(hits.length,count);
    for(const {row} of hits){
      assert(row.id);
      if (doc.kind==="ciphertext")assert.equal(doc.scanAnnotations[Number(row.id.slice(5))].kind,"element");
      locations.add(doc.id+"/"+row.id);
    }
  }
}
assert.equal(locations.size,combined.totals.elements);
for(const selection of [combined,symbols,summarize(input,{roles:["plain","signs"],selected:["grams","symbols","phrases"],gramLength:2,omit:true})]){
  const {totals,frequencies,layers,byDocument}=selection;
  assert.equal(totals.elements,forms.reduce((sum,key)=>sum+totals[key],0));
  for (const key of forms) {
    const matches=[...frequencies.values()].filter(item=>item.form===key);
    assert.equal(totals[key],matches.reduce((s,item)=>s+item.count,0));
    assert.equal(totals[key],byDocument.reduce((s,item)=>s+item.counts[key],0));
    assert.equal(totals[key],Object.values(layers).reduce((s,counts)=>s+counts[key],0));
  }
}
assert.deepEqual(corpus.keys,{documents:76,sections:381,entries:4390,elements:9318,pairs:3388});
assert.deepEqual(combined.messages,{documents:18,lines:156,tokens:2326,elements:2326});
assert.equal(corpus.layers.plain.elements,3402);
assert.equal(corpus.layers.signs.elements,5290);
assert.equal(summarize([...input,...example],{sections:["nulls"],roles:["signs"]}).totals.elements,362+2326);
for(const d of combined.byDocument){
  for(const key of forms)assert.equal(d.counts[key],d.hits.filter(hit=>hit.form===key).length);
  assert.equal(d.counts.flagged,d.hits.filter(hit=>hit.row.flagged).length);
  assert.equal(d.unique.length,d.distinct);
  assert.equal(d.hits.length,d.counts.elements);
  assert(d.hits.every(hit=>hit.row.box));
}
assert.equal(combined.totals.elements,combined.keys.elements+combined.messages.elements);
for(const [role,counts] of Object.entries(combined.layers)){
  const filtered=summarize([...input,...example],{roles:[role]});
  assert.deepEqual(filtered.totals,counts);
  assert.deepEqual(filtered.keys,corpus.keys);
  assert.deepEqual(filtered.messages,combined.messages);
}
// Emulate Pages byte ranges. Check the first and last PNG in each archive
// against its annotation, without fetching a complete scan.
let archive;
globalThis.fetch=async (url,{headers})=>{
  if(archive?.url!==url.href) archive={url:url.href,bytes:await readFile(url)};
  const [first,last]=headers.Range.slice(6).split("-");
  const bytes=first?archive.bytes.subarray(+first,+last+1):archive.bytes.subarray(-last);
  return new Response(bytes,{status:206});
};
for (const {data} of input) {
  for (const row of [data.rows[0],data.rows.at(-1)]) {
    const png=Buffer.from(await (await storedCrop(row.crop)).arrayBuffer());
    assert.equal(png.toString("ascii",1,4),"PNG");
    assert.equal(png.readUInt32BE(16),row.crop.width);
    assert.equal(png.readUInt32BE(20),row.crop.height);
  }
}
console.log("Passed document and key section filters, whole entries, crops, layers, structures, averages and tags",combined.keys,combined.messages);
