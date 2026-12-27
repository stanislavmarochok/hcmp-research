import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compose,kinds,pairMatches,ranked,relations,similarity} from "../assets/symbol-geometry.js";
import {detect} from "../assets/shape-detection.js";

const read=async file=>JSON.parse(await readFile(new URL("../library/"+file+".json",import.meta.url)));
const {symbols}=await read("catalog");
const archived=(await read("legacy-references")).symbols;
const all=[...symbols,...archived];
assert.equal(symbols.length,645);
assert.equal(archived.length,78);
for(const s of all){
  const graph=s.composition;
  assert.equal(graph.sampleId,s.samples[0].id);
  assert.equal(graph.status,"provisional");
  assert(graph.primitives.length);
  assert.equal(graph.relations.length,graph.primitives.length*(graph.primitives.length-1)/2);
  assert.deepEqual(Object.keys(graph.counts),kinds);
  const recomputed=compose(graph.primitives.map(({type,points})=>({type,points})));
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
assert.equal(detect([circle(40,100)]).counts.LOOP,1);
assert.equal(detect([pen([20,20],[100,130],[200,20])]).counts.LINE,2);
const arc=pen(...Array.from({length:41},(_,i)=>[i*5,Math.sin(i*Math.PI/40)*85]));
const wave=pen(...Array.from({length:41},(_,i)=>[i*5,Math.sin(i*Math.PI/20)*35]));
assert.equal(detect([arc]).counts.ARC,1);
assert.equal(detect([wave]).counts.CURVE,1);
assert.deepEqual(detect([vert,{tool:"clear"},horiz]),detect([horiz]));
assert.equal(detect([horiz,{...horiz,tool:"eraser",width:36}]).primitives.length,0);
assert.equal(detect([horiz,{...vert,tool:"eraser",width:36}]).counts.LINE,2);
console.log("Passed",all.length,"catalog graphs, relation directions, all six drawn shapes, search ranking and erasing.");
