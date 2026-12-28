import {r as React,y as DOM} from "./index-CWRCWwTA.js?rev=43ed0fc20752";
import {compose,kinds,trace,ranked} from "./symbol-geometry.js?rev=43ed0fc20752";
import {parts as recognize} from "./shape-detection.js?rev=43ed0fc20752";
import {glyph,label,diagram,comparisonRows} from "./symbol-composition.js?rev=43ed0fc20752";
import {isAdmin,unlink,saveParts} from "./library-review.js?rev=43ed0fc20752";

const el=(...args)=>React.createElement(...args);
const tr=language=>(en,sk)=>language==="sk"?sk:en;
const button=(text,onClick,disabled=false,extra={})=>el("button",{type:"button",className:"button button-secondary",onClick,disabled,...extra},text);
const title=(s,lang)=>typeof s.title==="string"?s.title:s.title?.[lang]||"";
export function Thumb({symbol:s,language}){
  const first=s.samples?.[0],src=first?.image||s.preview||(typeof first==="string"?first:null);
  return src?el("img",{src,alt:"",loading:"lazy"}):s.composition?diagram(s.composition,null,language):null;
}
function Modal({heading,close,children}){
  const ref=React.useRef(null);
  React.useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return DOM.createPortal(el("dialog",{ref,className:"shape-modal","aria-label":heading,
    onCancel:e=>{e.preventDefault();close()},onKeyDown:e=>{e.stopPropagation();if(e.key==="Enter"&&e.target.type==="search")e.preventDefault()}},
    el("header",null,el("h2",null,heading),button("×",close,false,{"aria-label":"Close"})),children),document.body);
}

const defaults={LINE:[[1,5],[8,5]],DOT:[[4.5,4.5]],RING:[[4.5,4.5],[3,3]],LOOP:[[4.5,4.5],[2,3.5]],
  ARC:[[1,7],[4.5,-1],[8,7]],CURVE:[[1,7],[2,-3],[7,12],[8,2]]};
const oval=part=>part.type==="RING"||part.type==="LOOP";
const snap=v=>Math.round(v*10)/10;
const add=(a,b)=>a.map((v,i)=>snap(v+b[i]));
const offset=(a,b)=>a.map((v,i)=>snap(v-b[i]));
function Board({parts,change,language}){
  const t=tr(language),drag=React.useRef(null),svg=React.useRef(null);
  const [active,select]=React.useState(-1),[ink,draw]=React.useState([]);
  const [history,remember]=React.useState([]);
  const selected=parts[active];
  function checkpoint(){remember(h=>[...h.slice(-19),parts])}
  function append(items){
    if(!items.length||parts.length>=40)return;
    checkpoint();select(parts.length);change([...parts,...items].slice(0,40));
  }
  function position(e){
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    return [snap(p.x),snap(p.y)];
  }
  function start(e){
    if(e.button!==0||drag.current)return;
    const index=Number(e.target.dataset.part??-1),point=Number(e.target.dataset.point??-1);
    const origin=position(e);
    drag.current={index,point,origin,id:e.pointerId,initial:parts[index],path:[origin]};
    svg.current.setPointerCapture(e.pointerId);
    select(index);
  }
  function move(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    const p=position(e);
    if(!d.initial){if(String(p)!==String(d.path.at(-1))){d.path.push(p);draw([...d.path])}return}
    if(!d.moved){checkpoint();d.moved=true}
    const delta=offset(p,d.origin);
    const points=d.initial.points.map((a,i)=>{
      if(oval(d.initial)&&i===1)return d.point===1?add(a,delta).map(v=>Math.max(.2,v)):a;
      return d.point===-1||i===d.point?add(a,delta):a;
    });
    change(parts.map((part,i)=>i===d.index?{type:part.type,points}:part));
  }
  function end(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    drag.current=null;
    draw([]);
    if(!d.initial&&e.type==="pointerup"){
      d.path.push(position(e));
      const detected=recognize(d.path.map(p=>p.map(v=>v*40)),8);
      append(detected.map(({type,points})=>({type,points:points.map(p=>p.map(v=>snap(v/40)))})));
    }
  }
  const handles=selected&&selected.type!=="DOT"?selected.points.map((p,i)=>oval(selected)&&i?add(p,selected.points[0]):p):[];
  return el("div",{className:"geo-board"},
    el("div",{className:"geo-tools"},kinds.map(type=>button(el(React.Fragment,null,glyph(type),label(type,language)),
      ()=>append([{type,points:defaults[type]}]),parts.length>=40,{key:type}))),
    el("svg",{ref:svg,viewBox:"-1 -1 11 11",className:"geo-paper","aria-label":t("Draw shapes","Kreslenie tvarov"),
      onPointerDown:start,onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end},
      parts.map((part,i)=>{
        const attrs={key:i,"data-part":i,"data-primitive":part.type,opacity:selected&&i!==active ? .55 : 1};
        if(part.type==="DOT")return el("circle",{...attrs,cx:part.points[0][0],cy:part.points[0][1],r:.38,fill:"currentColor"});
        return el("g",{key:i},[.62,.19].map(w=>el("polyline",{...attrs,key:w,points:trace(part).join(" "),
          fill:"none",stroke:w>.2?"transparent":"currentColor",strokeWidth:w,strokeLinecap:"round",strokeLinejoin:"round"})));
      }),
      handles.length>1&&el("polyline",{points:handles.join(" "),stroke:"currentColor",strokeWidth:.035,strokeDasharray:".14 .1",fill:"none",pointerEvents:"none"}),
      handles.map(([cx,cy],i)=>el("circle",{key:i,cx,cy,r:.23,fill:"var(--surface)",stroke:"currentColor",strokeWidth:.09,"data-part":active,"data-point":i})),
      ink.length>0&&el("polyline",{points:ink.join(" "),fill:"none",stroke:"currentColor",strokeWidth:.18,pointerEvents:"none"})),
    el("small",null,t("Draw on empty space or add a shape above. Drag a stroke to move it, or a handle to reshape it.",
      "Kreslite na voľnom mieste alebo pridajte tvar hore. Ťahaním presuňte ťah alebo upravte jeho body.")),
    el("div",{className:"geo-actions"},
      button(t("Undo","Späť"),()=>{change(history.at(-1));remember(history.slice(0,-1));select(-1)},!history.length),
      button(t("Remove","Odobrať")+(selected?" P"+(active+1):""),()=>{checkpoint();change(parts.filter((_,i)=>i!==active));select(-1)},!selected),
      button(t("Clear","Vymazať"),()=>{checkpoint();change([]);select(-1)},!parts.length)));
}

function SearchDialog({symbols,language,value,crop,clear,close,choose}){
  const t=tr(language);
  const [text,search]=React.useState(""),[parts,change]=React.useState([]),[limit,more]=React.useState(36);
  const delayed=React.useDeferredValue(parts);
  const list=React.useMemo(()=>{
    const query=text.trim().toLowerCase();
    const filtered=symbols.filter(s=>(s.code+" "+title(s,language)).toLowerCase().includes(query));
    return delayed.length?ranked(filtered,compose(delayed)):filtered.map(symbol=>({symbol}));
  },[symbols,text,language,delayed]);
  return el(Modal,{heading:t("Choose a symbol","Vyberte znak"),close},
    el("div",{className:"geo-layout"},el(Board,{parts,change,language}),
      el("section",{className:"geo-matches"},
        el("div",{className:"geo-actions"},crop,el("input",{type:"search",value:text,autoFocus:true,
          placeholder:t("Search by name or code","Hľadať názov alebo kód"),onChange:e=>{search(e.target.value);more(36)}}),
          clear&&button(clear,()=>choose(null))),
        el("strong",{"aria-live":"polite"},parts.length?parts.map(p=>label(p.type,language)).join(" · "):t("Library","Knižnica")," · ",list.length),
        el("div",{className:"geo-list",key:text+"-"+parts.length},
          list.slice(0,limit).map(({symbol:s,score})=>el("button",{key:s.id,type:"button","aria-pressed":s.code===value,onClick:()=>choose(s)},
            el(Thumb,{symbol:s,language}),el("strong",null,s.code),el("small",null,title(s,language)),
            score!=null&&el("small",null,Math.round(score*100),"% ",t("similar","podobnosť")))),
          list.length>limit&&button(t("Show more","Zobraziť viac"),()=>more(limit+36))))));
}

export function SymbolPicker({symbols,language,value,onPick,disabled,crop,empty,required=false,trigger}){
  const t=tr(language),[open,show]=React.useState(false);
  const selected=symbols.find(s=>s.code===value);
  const close=()=>show(false);
  return el(React.Fragment,null,
    button(trigger||el(React.Fragment,null,selected&&el(Thumb,{symbol:selected,language}),
      el("span",null,value||empty||t("Browse or draw","Vybrať alebo kresliť")),glyph("CURVE")),
      ()=>show(true),disabled,{className:"geo-picker","aria-haspopup":"dialog",title:t("Browse or draw shapes","Prehliadať alebo kresliť tvary"),"aria-label":[value,trigger||t("Browse or draw shapes","Prehliadať alebo kresliť tvary")].filter(Boolean).join(" · ")}),
    open&&el(SearchDialog,{symbols:symbols.filter(s=>empty||required||s.status!=="unidentified"),language,value,crop,close,
      clear:!required&&(empty||t("Unassign","Odpojiť")),choose:s=>{onPick(s);close()}}));
}

export function EditParts({account,symbol,language}){
  const t=tr(language),[parts,change]=React.useState(null),[busy,wait]=React.useState(false),[error,fail]=React.useState("");
  if(!isAdmin(account)||!symbol.id?.startsWith("tranchedino-"))return null;
  if(!parts)return button(t("Edit shapes","Upraviť tvary"),()=>change(symbol.composition.primitives));
  const graph=compose(parts);
  const close=()=>{if(!busy){change(null);fail("")}};
  async function save(){
    wait(true);
    try{await saveParts(account,symbol,parts)}catch(e){fail(e.message);wait(false)}
  }
  return el(Modal,{heading:symbol.code+" · "+t("Edit shapes","Upraviť tvary"),close},
    el("div",{className:"geo-layout"},el(Board,{parts,change,language}),
      el("section",{className:"geo-review"},el(Thumb,{symbol,language}),
        el("p",null,parts.map((p,i)=>"P"+(i+1)+" "+label(p.type,language)).join(" · ")),
        el("strong",null,t("Relationships","Vzťahy")," · ",graph.relations.length),
        graph.relations.length>0&&comparisonRows(graph,language,null,()=>{}),
        error&&el("p",{role:"alert"},error),
        button(busy?t("Saving…","Ukladá sa…"):t("Publish shapes","Zverejniť tvary"),save,busy||!parts.length,{className:"button button-primary"}))));
}
export function RemoveSample({account,sample,language}){
  const t=tr(language),[busy,wait]=React.useState(false),[error,fail]=React.useState("");
  if(!isAdmin(account)||!sample.elementId||!sample.sourceKey?.startsWith("tranchedino-"))return null;
  async function remove(){
    if(!confirm(t("Remove this sample and clear the symbol assignment on the document? The annotation and scan will remain.",
      "Odobrať vzorku a priradenie znaku v dokumente? Anotácia a snímka zostanú zachované.")))return;
    wait(true);
    try{await unlink(account,sample)}catch(e){fail(e.message);wait(false)}
  }
  return el("div",null,button(busy?"…":t("Remove sample","Odobrať vzorku"),remove,busy),error&&el("small",{role:"alert"},error));
}
