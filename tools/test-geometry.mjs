import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compose,elevate,trace,importedGraph,matchesStructure,kinds,pairMatches,ranked,relations,similarity} from "../assets/symbol-geometry.js";
import {detect} from "../assets/shape-detection.js";

const read=async file=>JSON.parse(await readFile(new URL("../library/"+file+".json",import.meta.url)));
const {symbols}=await read("catalog");
const archived=(await read("legacy-references")).symbols;
const all=[...symbols,...archived];
assert.equal(symbols.length,1458);
for (const [id,characters] of [[1815,{P:1,s:1}],[1828,{r:1,p:1}],[1836,{r:1,q:1}],[1832,{3:1,2:1}],[1833,{x:1,2:1}]]) {
  const shape=symbols.find(s=>s.code==="SYM_"+id);
  assert.deepEqual(shape.composition.characters,characters);
}
for (const [i,vowel] of [..."aoaeio"].entries()) {
  const {composition}=symbols.find(s=>s.code==="SYM_"+(1805+i));
  assert.deepEqual(composition.characters,{[i<2?"f":"q"]:1,[vowel]:1});
  assert.equal(composition.counts.RING,0);
  if(i>=2)assert.equal(composition.counts.LINE,0);
}
for (const [id,letter] of [[1589,"V"],[1732,"q"],[1811,"3"],[1812,"V"],[1813,"L"]])
  assert.equal(symbols.find(s=>s.code==="SYM_"+id).composition.characters[letter],1);
for (const [i,vowel] of [..."aeiou"].entries()) {
  for (const [start,base] of [[847,null],[1651,"D"],[1656,"P"]]) {
    const {composition}=symbols.find(s=>s.code==="SYM_"+String(start+i).padStart(4,"0"));
    assert.deepEqual(composition.characters,base?{[base]:1,[vowel]:1}:{[vowel]:1});
  }
}
for(const id of [1699,1799,1800,1801,1802]){
  const {composition}=symbols.find(s=>s.code==="SYM_"+id);
  assert.deepEqual(composition.characters,{x:1,o:id===1802?2:1});
}
for (const s of symbols) {
  for (const [,letter] of s.title.en.matchAll(/“([a-zA-Z0-9])”/gu)) {
    assert(s.composition.characters?.[letter],s.code+" "+s.title.en);
  }
}
assert.equal(archived.length,78);
for(const code of ["SYM_0742","SYM_0743"]) {
  const graph=symbols.find(s=>s.code===code).composition;
  assert.equal(graph.counts.ARC,1);
  assert(!graph.characters?.d);
}
for(const [code,value] of [["0315","b"],["0538","q"],["0526","3"],["0814","f"]]){
  const symbol=symbols.find(s=>s.code==="SYM_"+code);
  assert(symbol);
  assert.equal(symbol.composition.characters[value],1);
}
for(const s of all){
  const graph=s.composition;
  assert.equal(graph.sampleId,s.samples[0].id);
  assert.equal(graph.status,"provisional");
  assert(graph.primitives.length);
  assert.equal(graph.relations.length,graph.primitives.length*(graph.primitives.length-1)/2);
  assert.deepEqual(Object.keys(graph.counts),kinds);
  const recomputed=compose(graph.primitives);
  for(const key of Object.keys(recomputed))assert.deepEqual(graph[key],recomputed[key],s.code);
  for(const p of graph.primitives){
    assert(p.size>0 && Number.isFinite(p.size));
    assert(kinds.includes(p.type));
  }
  for(const edge of graph.relations){
    for(const k of Object.keys(relations)){
      if(k!=="angle"||edge.angle)assert(relations[k].includes(edge[k]),s.code);
    }
    assert(!edge.angle||edge.degrees>=0&&edge.degrees<=90);
  }
  assert(Math.abs(similarity(graph,graph)-1)<1e-8);
}
const line=(x,y,u,v)=>({type:"LINE",points:[[x,y],[u,v]]});
const dot=(x,y)=>({type:"DOT",points:[[x,y]]});
const ring={type:"RING",points:[[5,6],[2,2]]};
const example=compose([line(5,0,5,4),ring,dot(5,6)]);
function has(graph,from,relation,to){
  assert(pairMatches(graph,{from,to,relation}),[from,relation,to]);
}
for(const label of ["touches","above"])has(example,"LINE",label,"RING");
for(const label of ["inside","centered","smaller_than"])has(example,"DOT",label,"RING");
has(example,"RING","contains","DOT");
has(example,"RING","below","LINE");
has(example,"RING","larger_than","DOT");
const bar=line(1,5,9,5);
for(const [other,topology,angle] of [
  [line(5,0,5,9),"intersects","perpendicular"],
  [line(5,0,5,5),"touches","perpendicular"],
  [line(1,5,5,8),"connected","oblique"],
  [line(1,1,9,1),"disjoint","parallel"],
  [line(3,5,10,5),"overlaps","parallel"]
]){
 const [pair]=compose([bar,other]).relations;
 assert.equal(pair.topology,topology);assert.equal(pair.angle,angle);
}
assert.equal(compose([line(0,6,9,6),ring]).relations[0].topology,"intersects");
for(const [i,[x,y]] of [[5,1],[5,9],[1,5],[9,5],[1,1],[9,1],[1,9],[9,9],[5,5]].entries()){
  const [pair]=compose([dot(x,y),dot(5,5)]).relations;
  assert.equal(pair.position,relations.position[i]);
}
const pen=(...points)=>({points:points.map(([x,y])=>({x,y})),width:10,tool:"pen"});
const circle=(rx=100,ry=100)=>pen(...Array.from({length:65},(_,i)=>
  [200+rx*Math.cos(i*Math.PI/32),200+ry*Math.sin(i*Math.PI/32)]));
const horiz=pen([30,200],[370,200]),vert=pen([200,30],[200,370]);
const cross=detect([horiz,vert]);
assert.equal(cross.counts.LINE,2);
assert.equal(cross.relations[0].degrees,90);
assert.equal(ranked(symbols,cross)[0].symbol.code,"SYM_0301");
assert.equal(ranked(symbols,detect([circle(),pen([200,200])]))[0].symbol.code,"SYM_0229");
assert.equal(ranked(symbols,detect([pen([370,190],[20,190]),pen([20,280],[370,280])]))[0].symbol.code,"SYM_0302");
assert.equal(detect([circle(40,100)]).counts.RING,1);
assert.equal(detect([pen([20,20],[100,130],[200,20])]).counts.LINE,2);
const arc=pen(...Array.from({length:41},(_,i)=>[i*5,Math.sin(i*Math.PI/40)*85]));
const wave=pen(...Array.from({length:41},(_,i)=>[i*5,Math.sin(i*Math.PI/20)*35]));
assert.equal(detect([arc]).counts.ARC,1);
assert.equal(detect([wave]).counts.CURVE,1);
assert.deepEqual(detect([vert,{tool:"clear"},horiz]),detect([horiz]));
assert.equal(detect([horiz,{...horiz,tool:"eraser",width:36}]).primitives.length,0);
assert.equal(detect([horiz,{...vert,tool:"eraser",width:36}]).counts.LINE,2);
assert(!kinds.includes("LOOP"));
assert.deepEqual(compose([{...ring,type:"LOOP"}]),compose([ring]));
const cubic={type:"CURVE",points:[[0,1],[2,4],[5,6],[9,1]]};
let extended=cubic;
for(let n=5;n<=16;n++){
  extended={...cubic,points:elevate(extended.points)};
  assert.equal(extended.points.length,n);
  const pts=trace(extended);
  trace(cubic).forEach(([x,y],i)=>assert(Math.hypot(x-pts[i][0],y-pts[i][1])<1e-10));
  assert.deepEqual(importedGraph({primitives:[extended]}),compose([extended]));
}
for(const count of [3,17])assert.throws(()=>compose([{...cubic,points:Array(count).fill([0,1])}]));
const letter=(value,x,y)=>({type:"LETTER",value,points:[[x,y],[.75,1]]});
const digit=(value,x,y)=>({...letter(value,x,y),type:"DIGIT"});
const mixed=compose([letter("f",1,3),line(1.75,3,7,3),{type:"RING",points:[[8,3],[1,1]]},
  letter("a",3,6),letter("b",5,6),letter("A",7,6),digit("7",3,8),digit("7",5,8)]);
assert.deepEqual(mixed.counts,{LINE:1,DOT:0,ARC:0,CURVE:0,RING:1,LETTER:4,DIGIT:2});
assert.equal(mixed.characters["7"],2);
assert.equal(new Set(mixed.primitives.map(p=>p.id)).size,8);
assert.deepEqual(importedGraph(JSON.parse(JSON.stringify({composition:mixed}))),mixed);
assert.deepEqual(importedGraph({classes:[{symbol_id:"sample",composition:mixed}]},"sample"),mixed);
assert.throws(()=>importedGraph({symbol_id:"wrong",composition:mixed},"sample"));
assert.equal(importedGraph({version:1,primitives:[bar]}).counts.LETTER,0);
for(const [from,to,label] of [["P1","P2","connected"],["P2","P3","connected"],
  ["P2","P4","above"],["P2","P5","above"],["P3","P4","above"],["P3","P5","above"],["P4","P5","left_of"]]){
  assert(mixed.relations.find(e=>e.source===from&&e.target===to).labels.includes(label),from+" "+label+" "+to);
}
assert(matchesStructure(mixed,{DIGIT:"2",LINE:"1"},"Aab77",[
  {from:"LETTER",fromValue:"a",relation:"below",to:"RING"},
  {from:"LETTER",fromValue:"b",relation:"right_of",to:"LETTER",toValue:"a"},
  {from:"DIGIT",fromValue:"7",relation:"below",to:"LETTER",toValue:"a"}]));
assert(!matchesStructure(mixed,{},"aa"));
assert(!matchesStructure(mixed,{},"777"));
assert(!matchesStructure(mixed,{DIGIT:"1"}));
assert(similarity(compose([letter("a",2,3)]),compose([letter("A",2,3)]))<1);
for(const v of ["aa","0"," ",null,""])assert.throws(()=>compose([letter(v,0,0)]));
for(const v of ["A","10","-1",7,""])assert.throws(()=>compose([digit(v,0,0)]));
assert.equal(compose([letter("Ž",1,1)]).characters.Ž,1);
assert.throws(()=>importedGraph({primitives:[{...bar,id:"P2"}]}));
console.log("Mixed components, repeated values, case, IDs, multiple relations and JSON round trips passed.");
console.log("Passed",all.length,"catalog graphs, relation directions, all five drawn shapes, search ranking and erasing.");
