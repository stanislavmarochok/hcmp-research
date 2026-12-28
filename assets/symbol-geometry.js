// Normalized coordinates, positive y down. Angles are undirected in degrees.
export const kinds=["LINE","DOT","ARC","CURVE","RING","LETTER","DIGIT"];
export const character=type=>type==="LETTER"||type==="DIGIT";
export const validValue=(type,value)=>typeof value==="string"&&
  (type==="LETTER"?/^\p{L}$/u.test(value):type==="DIGIT"?/^[0-9]$/.test(value):false);

export function components(parts){
  if(!Array.isArray(parts)||parts.length>40)throw Error("Expected up to 40 components");
  return parts.map(({type,points,value},i)=>{
    // Older catalog revisions used a separate name for narrow closed strokes.
    if(type==="LOOP")type="RING";
    const count={DOT:1,LINE:2,ARC:3}[type]||2;
    if(!kinds.includes(type)||!Array.isArray(points)||(type==="CURVE"?points.length<4||points.length>maxCurvePoints:points.length!==count)||
      !points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))||
      ((closed(type)||character(type))&&points[1].some(v=>v<=0))||
      (character(type)?!validValue(type,value):value!==undefined))
      throw Error("Invalid component P"+(i+1));
    return {type,points,...(character(type)?{value}:{})};
  });
}
export function importedGraph(input,code){
  const row=Array.isArray(input?.classes)?input.classes.find(s=>s.symbol_id===code):
    Array.isArray(input?.symbols)?input.symbols.find(s=>s.code===code):input;
  if(code&&row?.symbol_id&&row.symbol_id!==code)throw Error("Wrong symbol");
  const graph=row?.composition??row;
  if(!graph?.primitives?.length||![1,2].includes(graph.version??1))throw Error("Invalid composition");
  if(graph.primitives.some((p,i)=>p.id!==undefined&&p.id!=="P"+(i+1)))throw Error("Invalid component IDs");
  return compose(graph.primitives);
}
export const relations={
  topology:["intersects","touches","connected","inside","contains","overlaps","disjoint"],
  position:["above","below","left_of","right_of","above_left","above_right","below_left","below_right","centered"],
  angle:["parallel","perpendicular","oblique"],
  size:["larger_than","smaller_than","equal_size"]
};
const inverse={above:"below",left_of:"right_of",above_left:"below_right",above_right:"below_left",
  inside:"contains",larger_than:"smaller_than"};
for(const [a,b] of Object.entries(inverse))inverse[b]=a;
const rad=Math.PI/180, round=n=>Math.round(n*100)/100||0;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const direction=(a,b)=>(Math.atan2(b[1]-a[1],b[0]-a[0])/rad+180)%180;
const angleDiff=(a,b)=>Math.min(Math.abs(a-b),180-Math.abs(a-b));
const closed=type=>type==="RING";
export const maxCurvePoints=16;
// Bézier degree elevation adds a draggable handle without changing the trace.
export function elevate(points){
  const n=points.length;
  if(n>=maxCurvePoints)return points;
  return [points[0],...points.slice(1).map((p,i)=>p.map((x,j)=>
    ((i+1)*points[i][j]+(n-i-1)*x)/n)),points[n-1]];
}
function curve(points,t) {
  while(points.length>1)points=points.slice(1).map(([x,y],i)=>
    [(1-t)*points[i][0]+t*x,(1-t)*points[i][1]+t*y]);
  return points[0];
}
export function trace({type,points}) {
  if(type==="DOT"||type==="LINE")return points;
  if(character(type)){
    const [[x,y],[w,h]]=points;
    return [[x-w,y-h],[x+w,y-h],[x+w,y+h],[x-w,y+h],[x-w,y-h]];
  }
  if(closed(type)){
    const [[x,y],[rx,ry]]=points;
    return Array.from({length:41},(_,i)=>{
      const a=i*Math.PI/20;
      return [x+rx*Math.cos(a),y+ry*Math.sin(a)];
    });
  }
  return Array.from({length:25},(_,i)=>curve(points,i/24));
}
function bounds(points) {
  const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
  const l=Math.min(...x),t=Math.min(...y),w=Math.max(...x)-l,h=Math.max(...y)-t;
  return {l,t,w,h,c:[l+w/2,t+h/2]};
}
function attributes(spec,i) {
  const {type,points}=spec, path=trace(spec),{w,h,c}=bounds(path);
  const chord=dist(path[0],path.at(-1)), size=type==="DOT"?.55:Math.max(w,h,chord);
  const length=path.slice(1).reduce((n,p,j)=>n+dist(path[j],p),0);
  return {id:"P"+(i+1),type,points,...(character(type)?{value:spec.value}:{}),center:c.map(round),size:round(size),
    orientation:type==="DOT"||character(type)||closed(type)?null:round(direction(path[0],path.at(-1))),
    curvature:type==="DOT"||character(type)?null:round(1-chord/Math.max(.001,length))};
}
function segmentDistance(p,a,b) {
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function distance(p,line) {
  if(line.length===1)return dist(p,line[0]);
  let best=Infinity;
  for(let i=1;i<line.length;i++)best=Math.min(best,segmentDistance(p,line[i-1],line[i]));
  return best;
}
function inside([x,y],path){
  let ok=false;
  for(let i=1;i<path.length;i++){
    const [u,v]=path[i-1],[a,b]=path[i];
    if((y<v)!==(y<b)&&x<(a-u)*(y-v)/(b-v)+u)ok=!ok;
  }
  return ok;
}
const cross=(p,a,b)=>(p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]);
function topology(a,b,A,B,angle) {
  const tol=.48;
  const ends=(n,path)=>closed(n.type)||character(n.type)?[]:n.type==="DOT"?[path[0]]:[path[0],path.at(-1)];
  const ea=ends(a,A),eb=ends(b,B);
  if(angle!=null && angle<=10){
    const [[x,y],[u,v]]=A, dx=(u-x)/a.size,dy=(v-y)/a.size;
    const proj=B.map(([i,j])=>(i-x)*dx+(j-y)*dy);
    if(Math.min(a.size,Math.max(...proj))-Math.max(0,Math.min(...proj))>tol &&
      B.every(p=>Math.abs(cross(p,A[0],A[1]))/a.size<tol))return "overlaps";
  }
  const touched=ea.some(p=>distance(p,B)<=tol)||eb.some(p=>distance(p,A)<=tol);
  for(let i=1;i<A.length;i++)for(let j=1;j<B.length;j++){
    const u=A[i-1],v=A[i],w=B[j-1],z=B[j];
    if(cross(u,w,z)*cross(v,w,z)<0 && cross(w,u,v)*cross(z,u,v)<0){
      if(!touched||(!ea.some(p=>dist(p,u)<tol||dist(p,v)<tol)&&
        !eb.some(p=>dist(p,w)<tol||dist(p,z)<tol)))return "intersects";
    }
  }
  if(ea.some(p=>eb.some(q=>dist(p,q)<=tol)))return "connected";
  for(const [aPath,bPath,n] of [[A,B,b],[B,A,a]])if(closed(n.type)){
    // A diameter may cross exactly at two sampled vertices of the outline.
    const probes=aPath.length===2?Array.from({length:25},(_,i)=>curve(aPath,i/24)):aPath;
    let within=false,outside=false,border=false;
    for(const p of probes){
      if(distance(p,bPath)<=tol)border=true;
      else if(inside(p,bPath))within=true;
      else outside=true;
      if(within&&outside)return "intersects";
    }
    if(within&&!border)return n===a?"contains":"inside";
  }
  if(touched&&((character(a.type)&&eb.length)||(character(b.type)&&ea.length)))return "connected";
  if(touched)return "touches";
  return A.some(p=>distance(p,B)<=tol)||B.some(p=>distance(p,A)<=tol)?"touches":"disjoint";
}
function relate(a,b) {
  const dx=a.center[0]-b.center[0],dy=a.center[1]-b.center[1];
  const side=Math.abs(dx)<Math.max(.65,Math.abs(dy)*.34)?"":dx<0?"left":"right";
  const height=Math.abs(dy)<Math.max(.65,Math.abs(dx)*.34)?"":dy<0?"above":"below";
  const position=side?(height?height+"_"+side:side+"_of"):height||"centered";
  const deg=a.type==="LINE"&&b.type==="LINE"?Math.round(angleDiff(a.orientation,b.orientation)):null;
  return {source:a.id,target:b.id,topology:topology(a,b,trace(a),trace(b),deg),position,
    ...(deg===null?{}:{angle:deg<=12?"parallel":deg>=78?"perpendicular":"oblique",degrees:deg}),
    size:a.size>b.size*1.22?"larger_than":b.size>a.size*1.22?"smaller_than":"equal_size"};
}
export function compose(specs) {
  const primitives=components(specs).map(attributes);
  const counts=Object.fromEntries(kinds.map(k=>[k,primitives.filter(p=>p.type===k).length]));
  const relations=[];
  primitives.forEach((a,i)=>primitives.slice(i+1).forEach(b=>relations.push(relate(a,b))));
  const values=primitives.filter(p=>character(p.type)).map(p=>p.value);
  if(values.length)for(const edge of relations)
    edge.labels=relationLabels(edge,primitives[+edge.source.slice(1)-1],primitives[+edge.target.slice(1)-1]);
  return {counts,primitives,relations,...(values.length?{version:2,characters:Object.fromEntries(
    [...new Set(values)].map(v=>[v,values.filter(c=>c===v).length]))}:{})};
}
// A diagonal also satisfies each of its axis directions. Keep the original label intact.
export function relationLabels(edge,a,b){
  const labels=[edge.topology,edge.position,edge.angle,edge.size].filter(Boolean);
  if(edge.topology==="touches"&&[a.type,b.type].some(closed)&&[a.type,b.type].includes("LINE"))
    labels.push("connected");
  if(character(a.type)||character(b.type)){
    const [dx,dy]=a.center.map((v,i)=>v-b.center[i]);
    if(Math.abs(dx)>=.65)labels.push(dx<0?"left_of":"right_of");
    if(Math.abs(dy)>=.65)labels.push(dy<0?"above":"below");
  }
  return [...new Set(labels)];
}
export function matchesStructure(graph,counts={},values="",queries=[]){
  if(!graph||!kinds.every(k=>counts[k]==null||counts[k]===""||(graph.counts[k]??0)===Number(counts[k])))return false;
  const chars=Array.from(values);
  for(const c of new Set(chars)){
    if(graph.primitives.filter(p=>p.value===c).length<chars.filter(x=>x===c).length)return false;
  }
  return queries.every(q=>pairMatches(graph,q));
}
export function pairMatches(graph,{from,to,relation,fromValue,toValue}) {
  const fits=(p,type,value)=>(!type||p.type===type)&&(!value||p.value===value);
  if(!relation&&!to&&!toValue)return !from&&!fromValue||graph.primitives.some(p=>fits(p,from,fromValue));
  if(!relation&&!from&&!fromValue)return graph.primitives.some(p=>fits(p,to,toValue));
  return graph.relations.some(edge=>{
    const a=graph.primitives[Number(edge.source.slice(1))-1];
    const b=graph.primitives[Number(edge.target.slice(1))-1];
    const labels=relationLabels(edge,a,b);
    return (fits(a,from,fromValue)&&fits(b,to,toValue)&&(!relation||labels.includes(relation)))||
      (fits(b,from,fromValue)&&fits(a,to,toValue)&&(!relation||labels.includes(inverse[relation]||relation)));
  });
}
function features(graph){
  const bag=new Map();
  const add=(key,w=1)=>bag.set(key,(bag.get(key)||0)+w);
  const type=id=>{const p=graph.primitives[Number(id.slice(1))-1];return p.type+(p.value??"")};
  for(const p of graph.primitives){
    add(p.type,2);
    if(p.value)add(p.type+p.value,3);
    if(p.orientation!==null)add(p.type+Math.round(p.orientation/30)%6);
    if(p.type==="ARC"||p.type==="CURVE")add(p.type+Math.round(p.curvature*4),.4);
  }
  for(const edge of graph.relations){
    const a=type(edge.source),b=type(edge.target);
    for(const k of Object.keys(relations)){
      const label=edge[k];
      if(!label)continue;
      const key=[a+label+b,b+(inverse[label]||label)+a].sort()[0];
      add(key,k==="size"?.4:k==="topology"?1.5:1);
    }
  }
  return bag;
}
const cache=new WeakMap();
function signature(graph){
  if(!cache.has(graph))cache.set(graph,features(graph));
  return cache.get(graph);
}
export function similarity(a,b){
  const sizes=kinds.map(k=>[a.counts[k]??0,b.counts[k]??0]);
  const countScore=2*sizes.reduce((n,[x,y])=>n+Math.min(x,y),0)/(a.primitives.length+b.primitives.length||1);
  const A=signature(a),B=signature(b);
  let total=0,common=0;
  for(const [k,v] of A){total+=v;common+=Math.min(v,B.get(k)||0)}
  for(const v of B.values())total+=v;
  return .47*countScore+.53*(2*common/(total||1));
}
export function ranked(symbols,graph,exclude) {
  return symbols.filter(s=>s.id!==exclude && s.composition)
    .map(symbol=>({symbol,score:similarity(graph,symbol.composition)}))
    .sort((a,b)=>b.score-a.score);
}
