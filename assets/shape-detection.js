import {compose} from "./symbol-geometry.js?rev=43ed0fc20752";

const distance=([x,y],[u,v])=>Math.hypot(x-u,y-v);
const compact=path=>path.filter((p,i)=>!i||distance(p,path[i-1])>.01);
function box(path){
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const [u,v] of path){x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u);b=Math.max(b,v)}
  return {x,y,w:r-x,h:b-y,size:Math.max(r-x,b-y)};
}
// Even spacing keeps pen speed, touch sampling and screen resolution out of the features.
function resample(path,step){
  const output=[path[0]];
  let left=step;
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i],d=distance(p,q);
    for(;left<d;left+=step)output.push(p.map((v,k)=>v+(q[k]-v)*left/d));
    left-=d;
  }
  output.push(path.at(-1));
  return compact(output);
}
function visiblePaths(strokes){
  const lastClear=strokes.findLastIndex(s=>s.tool==="clear");
  let paths=[];
  for(const {points,width,tool} of strokes.slice(lastClear+1)){
    if(!points?.length)continue;
    const line=points.map(({x,y})=>[x,y]);
    if(tool!=="eraser"){paths.push({line,width});continue}
    const erase=resample(line,Math.max(3,width/4));
    paths=paths.flatMap(({line,width:pen})=>{
      const pieces=[];
      let part=[];
      function end(){
        if(part.length)pieces.push({line:part,width:pen});
        part=[];
      }
      for(const p of resample(line,3)){
        if(erase.some(q=>distance(p,q)<width/2))end();
        else part.push(p);
      }
      end();
      return pieces;
    });
  }
  return paths;
}
const product=([x,y],[u,v])=>x*u+y*v;
const turn=([x,y],[u,v])=>x*v-y*u;
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export function parts(path,width,depth=0){
  const {x,y,w,h,size}=box(path),first=path[0],last=path.at(-1);
  if(size<Math.max(width*.95,7))return [{type:"DOT",points:[[x+w/2,y+h/2]]}];
  const length=path.slice(1).reduce((sum,q,i)=>sum+distance(path[i],q),0);
  const p=resample(path,Math.max(size/40,length/240));
  const chord=distance(first,last),vec=sub(last,first);
  const round=chord<size*.28&&Math.min(w,h)>size*.12&&p.length>55;
  // A return on a longer stroke identifies a loop with an extending arm.
  if(!round && depth<3){
    for(let i=0;i<p.length-34;i+=2){
      for(let j=p.length-1;j>=i+34;j-=2){
        if(distance(p[i],p[j])>size*.065)continue;
        const cut=p.slice(i,j+1),mid=box(cut);
        if(Math.min(mid.w,mid.h)<size*.16)continue;
        const result=[{type:"LOOP",points:[[mid.x+mid.w/2,mid.y+mid.h/2],[mid.w/2,mid.h/2]]}];
        for(const tail of [p.slice(0,i+1),p.slice(j)])
          if(box(tail).size>size*.13)result.push(...parts(tail,width,depth+1));
        return result;
      }
    }
  }
  let sharp=1,index=0;
  const span=Math.max(3,Math.floor(p.length*.055));
  for(let i=span;i<p.length-span;i++){
    const a=sub(p[i],p[i-span]),b=sub(p[i+span],p[i]);
    const cosine=product(a,b)/(Math.hypot(...a)*Math.hypot(...b)||1);
    if(cosine<sharp && distance(p[i],first)>size*.15 && distance(p[i],last)>size*.15){
      sharp=cosine;index=i;
    }
  }
  if(depth<4&&sharp<.42&&!round)
    return [...parts(p.slice(0,index+1),width,depth+1),...parts(p.slice(index),width,depth+1)];
  if(round){
    const type=Math.min(w,h)<.6*size||sharp<.22?"LOOP":"RING";
    return [{type,points:[[x+w/2,y+h/2],[w/2,h/2]]}];
  }
  const bends=p.map(q=>turn(sub(q,first),vec)/(chord||1));
  const pos=Math.max(...bends),neg=-Math.min(...bends);
  if(Math.max(pos,neg)<Math.max(.085*size,width*.4))
    return [{type:"LINE",points:[first,last]}];
  if(Math.min(pos,neg)<.04*size){
    const m=p[Math.floor(p.length/2)];
    return [{type:"ARC",points:[first,m.map((v,i)=>2*v-(first[i]+last[i])/2),last]}];
  }
  const a=p[Math.floor(p.length/3)],b=p[Math.floor(p.length*2/3)];
  const control=(p,q,u,v)=>p.map((x,i)=>(18*x-9*q[i]-5*u[i]+2*v[i])/6);
  return [{type:"CURVE",points:[first,control(a,b,first,last),control(b,a,last,first),last]}];
}

export function detect(strokes) {
  const paths=visiblePaths(strokes);
  const {x,y,size}=box(paths.flatMap(p=>p.line)),scale=8/Math.max(1,size);
  const specs=[];
  for(const p of paths){
    specs.push(...parts(p.line,p.width));
    if(specs.length>40)break;
  }
  for(const spec of specs)spec.points=spec.points.map((p,i)=>p.map((v,k)=>{
    const radius=i===1&&["LOOP","RING"].includes(spec.type);
    return Math.round((radius?v*scale:.5+(v-(k?y:x))*scale)*100)/100;
  }));
  return specs.length>40?{...compose(specs.slice(0,40)),truncated:true}:compose(specs);
}
