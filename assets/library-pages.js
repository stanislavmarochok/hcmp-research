import {r as React} from "./index-CWRCWwTA.js?rev=2a8b0bfdb09e";
const el=(...args)=>React.createElement(...args);
const tr=language=>(en,sk)=>language==="sk"?sk:en;
const clamp=(v,max)=>Math.max(1,Math.min(max,v));

export function useGrid(section){
  const symbols=section==="symbols",key="hcmp.grid."+section;
  const [prefs,set]=React.useState(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(key));
      if(Number.isInteger(data?.columns)&&Number.isInteger(data?.rows))
        return {columns:clamp(data.columns,10),rows:clamp(data.rows,20)};
    }catch{}
    return symbols?{columns:7,rows:10}:{columns:4,rows:3};
  });
  const capacity=()=>Math.min(symbols?10:7,Math.max(1,Math.floor((window.innerWidth-32)/(symbols?133:210))));
  const [max,resize]=React.useState(capacity);
  React.useEffect(()=>{
    const sync=()=>resize(capacity());
    window.addEventListener("resize",sync);
    return ()=>window.removeEventListener("resize",sync);
  },[symbols]);
  const columns=Math.min(max,prefs.columns);
  return {columns,max,rows:prefs.rows,size:columns*prefs.rows,update(name,value){
    const data={...prefs,[name]:value};
    set(data);
    try{localStorage.setItem(key,JSON.stringify(data))}catch{}
  }};
}
export function GridOptions({layout,language,reset}){
  const t=tr(language);
  function field(key,title,max){
    return el("label",null,title,el("select",{value:layout[key],onChange:e=>{layout.update(key,Number(e.target.value));reset()}},
      Array.from({length:max},(_,i)=>el("option",{key:i,value:i+1},i+1))));
  }
  return el("div",{className:"grid-options"},
    el("svg",{width:18,height:18,viewBox:"0 0 18 18",fill:"none",stroke:"currentColor","aria-hidden":true},
      [1,10].flatMap(x=>[1,10].map(y=>el("rect",{x,y,width:6,height:6,rx:1,key:x+"-"+y})))),
    field("columns",t("Columns","Stĺpce"),layout.max),field("rows",t("Rows","Riadky"),20),
    el("small",null,layout.size,t(" per page"," na stranu")));
}
export function Pages({page,size,total,language,turn,complete=true}){
  const t=tr(language),last=Math.max(1,Math.ceil(total/size));
  const [draft,set]=React.useState("");
  const go=p=>{
    if(!Number.isInteger(p)||p<1||complete&&p>last)return;
    set("");turn(p-1);
    requestAnimationFrame(()=>document.querySelector(".library-grid")?.scrollIntoView({block:"start"}));
  };
  const n=page+1;
  const nums=Array.from(new Set([1,n-1,n,n+1,n+2,last])).filter(i=>i>0&&i<=last).sort((a,b)=>a-b);
  const jump=()=>go(Number(draft));
  return el("nav",{className:"library-pagination page-nav","aria-label":t("Pages","Strany")},
    el("span",{"aria-live":"polite"},page*size+1,"–",Math.min(total,n*size),complete?" / "+total:""),
    el("div",null,el("button",{type:"button",disabled:n===1,onClick:()=>go(n-1),"aria-label":t("Previous page","Predchádzajúca strana")},"‹"),
      nums.map((i,j)=>el(React.Fragment,{key:i},i-nums[j-1]>1&&el("span",null,"…"),
        el("button",{type:"button","aria-current":i===n?"page":undefined,onClick:()=>go(i)},i))),
      el("button",{type:"button",disabled:complete&&n===last,onClick:()=>go(n+1),"aria-label":t("Next page","Ďalšia strana")},"›")),
    el("label",null,t("Go to page","Prejsť na stranu"),el("input",{type:"number",inputMode:"numeric",min:1,max:complete?last:undefined,
      value:draft,placeholder:String(n),onChange:e=>set(e.target.value),onKeyDown:e=>{if(e.key==="Enter"){e.preventDefault();jump()}}})),
    el("button",{type:"button",onClick:jump,disabled:!Number.isInteger(+draft)||+draft<1||complete&&+draft>last},t("Go","Prejsť")));
}
