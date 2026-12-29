// The same geometry implementation runs in the browser and the catalog builder.
import {readFile} from "node:fs/promises";
import {compose} from "../assets/symbol-geometry.js";

function parse(token) {
  const atom=/^([\p{L}0-9]):(\d)(\d)([1-9])([1-9])$/u.exec(token);
  if(atom){
    const [,value,x,y,w,h]=atom;
    return [{type:/[0-9]/.test(value)?"DIGIT":"LETTER",value,points:[[+x,+y],[+w,+h]]}];
  }
  const shape=token[0];
  const type={r:"RING",l:"RING",d:"DOT",a:"ARC",c:"CURVE"}[shape];
  if(!/^(?:[0-9]{4}|p(?:[0-9]{2}){2,}|[rl][0-9]{2}[1-9]{2}|d[0-9]{2}|a[0-9]{6}|c(?:[0-9]{2}){4,16})$/.test(token))
    throw Error("Bad trace "+token);
  const points=token.match(/\d\d/g).map(pair=>[+pair[0],+pair[1]]);
  if(type)return [{type,points}];
  return points.slice(1).map((p,i)=>({type:"LINE",points:[points[i],p]}));
}
const rows=(await readFile(new URL("symbol-traces.txt",import.meta.url),"utf8")).trim().split(/\r?\n/);
const shapes={};
for(const line of rows){
  const [id,...tokens]=line.split(/\s+/);
  if(!tokens.length||Object.hasOwn(shapes,id))throw Error(id);
  // Reviewed editor shapes retain fractional coordinates and the original control points.
  const graph=compose(tokens[0].startsWith("[")?JSON.parse(tokens.join(" ")):tokens.flatMap(parse));
  if(graph.primitives.some(p=>!p.size))throw Error("Empty part on "+id);
  shapes[id]=graph;
}
process.stdout.write(JSON.stringify(shapes));
