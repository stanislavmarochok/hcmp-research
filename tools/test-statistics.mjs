import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {documentTags,editTags,setTags,tagsOf,uniqueTags} from "../assets/document-tags.js";
import {mean,documentRows,readDocument,summarize,selectDocuments,toCSV} from "../assets/statistics-data.js";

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
const dux=combinedText.frequencies.elements.get("dux, ii");
assert.equal(combinedText.indexed,8);
assert.equal(dux.count,3);
assert.equal(dux.documents.size,2);
assert.deepEqual(dux.documents.get("a").hits.map(h=>h.row.id),["a0","a1"]);
assert.deepEqual(dux.documents.get("a").hits.map(h=>h.layer),["plain","signs"]);
assert.equal(combinedText.frequencies.words.get("new").documents.get("a").hits[0].count,2);
assert.equal(summarize(set,{exact:true}).frequencies.elements.get("Dux, II").count,2);
assert.equal(summarize(set,{role:"signs"}).frequencies.elements.get("dux, ii").count,1);
for (const value of ["a","aa","abc","42","new new york"])assert.equal(combinedText.frequencies.elements.get(value).count,1);
const records=[{doc:a,data:documentRows({annotations:[
  {type:"element",role:"plaintext",transcription:"Anna, á a\u0301 a\u0304\u0301 127"},
  {type:"element",role:"plaintext",transcription:"ANNA!"},
  {type:"element",role:"ciphertext",transcription:"Pᵃ",elementType:"symbol",symbol:"SYM_1656"},
  {type:"element",role:"plaintext",transcription:"Dubio?"},
  {type:"element",variants:["either","or"]},
  {type:"section",transcription:"do not count"}
]})},{doc:b,data:documentRows({kind:"ciphertext",transcription:{lines:[["K79-X3","SYM_1656"]],plaintext:["anna","two words"]}})}];
const sample=summarize(records,{omit:true}),{words,letters,grams,symbols}=sample.frequencies;
assert.equal(sample.totals.words,9);
assert.equal(sample.totals.letters,25);
assert.equal(sample.totals.digits,3);
assert.equal(sample.totals.flagged,1);
assert.equal(sample.messages.tokens,2);
assert.equal(words.get("anna").count,3);
assert.equal(words.get("anna").documents.size,2);
assert.equal(letters.get("á").count,2);
assert.equal(letters.get("ā\u0301").count,1);
assert.equal(symbols.get("SYM_1656").count,1);
assert.equal(grams.get("nn").count,3);
assert.equal(grams.get("pᵃ").count,1);
assert(!grams.has("at"));
assert(!words.has("dubio"));
assert.equal(summarize(records,{role:"signs"}).totals.words,1);
assert.equal(summarize(records,{exact:true}).frequencies.words.get("ANNA").count,1);
const pairs=summarize(records,{unit:"words"}).frequencies.grams;
assert.equal(pairs.get("two words").count,1);
assert(!pairs.has("anna two")&&!pairs.has("dubio anna")&&!pairs.has("anna pᵃ"));
assert.equal(summarize(records,{size:3}).frequencies.grams.get("ann").count,3);
assert.match(toCSV([["x,y",'"a"',"=SUM()"]]),/"x,y","""a""","'=SUM\(\)"/u);
assert.equal(summarize([]).totals.letters,0);
assert.equal(mean(0,0),null);
assert.equal(mean(5,2),2.5);
assert.equal(sample.layers.plain.elements,3);
assert.equal(sample.layers.plain.readings,4);
assert.equal(sample.layers.signs.elements,1);
assert.deepEqual(sample.layers.all,sample.totals);
const workspace=documentRows({kind:"key",transcription:{pairs:[
  {plaintext:{},ciphertext:[{},{}]},{plaintext:{},ciphertext:[]}
]},annotations:[{type:"section"},{type:"pair"},{type:"pair"},
  {type:"element",role:"plaintext",variants:["A"]},{type:"element",role:"ciphertext",symbol:"HCMP-S1"},
  {type:"element",tokenKind:"null",variants:["0"]}]});
assert.deepEqual(workspace.structure,{elements:3,sections:1,entries:2,pairs:1});
assert.equal(summarize([{doc:a,data:workspace}]).layers.nulls.elements,1);

globalThis.fetch=async url=>new Response(await readFile(url));
const root=new URL("../library/",import.meta.url);
const {documents}=JSON.parse(await readFile(new URL("catalog.json",root)));
const all=documents.map(d=>({...d,labels:tagsOf(d,{})}));
const sources=selectDocuments(all,{tag:"tranchedino"});
assert.equal(sources.length,68);
assert.equal(selectDocuments(all,{tag:"examples"}).length,18);
const input=await Promise.all(sources.map(async doc=>({doc,data:await readDocument(doc)})));
const corpus=summarize(input);
const additions=input.filter(({doc})=>["s140_R","s160_R","s166_R","s167_R"].includes(doc.pageId));
const columns=summarize(additions);
assert.deepEqual(columns.keys,{documents:4,sections:9,entries:84,elements:163,pairs:79});
assert.equal(columns.layers.plain.elements,79);
assert.equal(columns.layers.signs.elements,79);
assert.equal(columns.layers.other.elements,5);
assert.equal(columns.layers.other.symbols,1);
assert.equal(columns.totals.missing,0);
assert.equal(columns.totals.flagged,32);
assert.equal(columns.totals.readings,154);
assert.equal(columns.totals.symbols,15);
assert.equal(summarize(additions,{omit:true}).totals.readings,122);
assert.equal(mean(columns.keys.pairs,columns.keys.documents),19.75);
assert.equal(columns.frequencies.words.get("xᵒₒ").count,1);
assert.equal(columns.frequencies.symbols.get("SYM_1802").count,1);
assert.equal(corpus.indexed,8840);
assert.equal(corpus.frequencies.elements.get("re ferrando").count,15);
assert.equal(corpus.frequencies.elements.get("sunt").documents.size,1);
assert.equal(corpus.totals.readings,6005);
assert.equal(corpus.totals.missing,70);
assert.equal(corpus.totals.symbols,3068);
assert.equal(corpus.totals.unclassified,1);
assert.equal(corpus.frequencies.symbols.size,1410);
const leaf=sources.find(d=>d.pageId==="s125_R");
const id="s125_R_refined_element_0154";
const original=await readDocument(leaf);
const changed=await readDocument({...leaf,review:{[id]:{transcription:"updated reading"}}});
assert.equal(original.rows.find(r=>r.id===id).text,"Dᵒ");
assert.equal(changed.rows.find(r=>r.id===id).text,"updated reading");
const example=selectDocuments(all,{tag:"examples"}).map(doc=>({doc,data:documentRows(doc)}));
const combined=summarize([...input,...example]);
assert.equal(combined.indexed,11166);
const locations=new Set();
for(const item of combined.frequencies.elements.values()){
  for(const {doc,count,hits} of item.documents.values()){
    assert.equal(hits.length,count);
    for(const {row} of hits){
      assert(row.id);
      if (doc.kind==="ciphertext")assert.equal(doc.scanAnnotations[Number(row.id.slice(5))].kind,"element");
      locations.add(doc.id+"/"+row.id);
    }
  }
}
assert.equal(locations.size,combined.indexed);
assert.equal(combined.totals.words,corpus.totals.words+summarize(example).totals.words);
for(const [key,map] of Object.entries(combined.frequencies)){
  assert.equal(combined.totals[key],[...map.values()].reduce((s,item)=>s+item.count,0));
  assert.equal(combined.totals[key],combined.byDocument.reduce((s,item)=>s+item.counts[key],0));
}
assert.deepEqual(corpus.keys,{documents:68,sections:358,entries:4150,elements:8840,pairs:3177});
assert.deepEqual(combined.messages,{documents:18,lines:156,tokens:2326,elements:2326});
assert.equal(corpus.layers.plain.elements,3191);
assert.equal(corpus.layers.signs.elements,4690);
assert.equal(corpus.layers.nulls.elements,355);
assert.equal(combined.layers.all.elements,combined.keys.elements+combined.messages.elements);
for(const [role,counts] of Object.entries(combined.layers)){
  const filtered=summarize([...input,...example],{role});
  assert.deepEqual(filtered.totals,counts);
  assert.deepEqual(filtered.keys,corpus.keys);
  assert.deepEqual(filtered.messages,combined.messages);
}
console.log("Passed live statistics, layers, structures, averages and tags",combined.keys,combined.messages);
