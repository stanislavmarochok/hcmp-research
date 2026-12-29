import {r as React,y as DOM,w as languages,ImageSearch,DrawSearch} from "./index-CWRCWwTA.js?rev=5e60f69fb51f";
import {compose,elevate,maxCurvePoints,kinds,trace,ranked,character,validValue,matchesStructure,importedGraph} from "./symbol-geometry.js?rev=5e60f69fb51f";
import {parts as recognize} from "./shape-detection.js?rev=5e60f69fb51f";
import {glyph,label,diagram,comparisonRows,characterMark,StructureFilters} from "./symbol-composition.js?rev=5e60f69fb51f";
import {isAdmin,unlink,saveParts} from "./library-review.js?rev=5e60f69fb51f";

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

const defaults={LINE:[[1,5],[8,5]],DOT:[[4.5,4.5]],RING:[[4.5,4.5],[3,3]],
  ARC:[[1,7],[4.5,-1],[8,7]],CURVE:[[1,7],[2,0],[7,9],[8,2]]};
const oval=part=>character(part.type)||part.type==="RING";
const snap=v=>Math.max(-1000,Math.min(1000,Math.round(v*100)/100));
const add=(a,b)=>a.map((v,i)=>snap(v+b[i]));
const offset=(a,b)=>a.map((v,i)=>snap(v-b[i]));
const scales=[.25,.5,.75,1,1.25,1.5,2,3,4,5,6];
export function Board({parts,change,language,selectedIndex,selectIndex}){
  const t=tr(language),drag=React.useRef(null),svg=React.useRef(null);
  const [internal,pick]=React.useState(-1),[atom,begin]=React.useState(""),[value,write]=React.useState(""),
    active=selectedIndex??internal,select=selectIndex||pick,[ink,draw]=React.useState([]);
  const [history,remember]=React.useState([]);
  const selected=parts[active];
  const [view,setView]=React.useState({x:4.5,y:4.5,level:3});
  const [pan,setPan]=React.useState(false);
  const zoom=scales[view.level],size=11/zoom;
  function scale(step,at){
    if(drag.current)return;
    setView(prev=>{
      const level=Math.max(0,Math.min(scales.length-1,prev.level+step));
      const k=scales[prev.level]/scales[level];
      return at?{level,x:at.x+(prev.x-at.x)*k,y:at.y+(prev.y-at.y)*k}:{...prev,level};
    });
  }
  React.useEffect(()=>{
    const paper=svg.current;
    function wheel(e){
      if(!(e.ctrlKey||e.metaKey)||!e.deltaY)return;
      e.preventDefault();
      scale(e.deltaY<0?1:-1,new DOMPoint(e.clientX,e.clientY).matrixTransform(paper.getScreenCTM().inverse()));
    }
    paper.addEventListener("wheel",wheel,{passive:false});
    return ()=>paper.removeEventListener("wheel",wheel);
  },[]);
  function undo(){
    if(!history.length)return;
    const previous=history.at(-1);
    change(previous.parts);remember(history.slice(0,-1));select(previous.active);
    svg.current.focus({preventScroll:true});
  }
  function remove(){
    if(!selected)return;
    checkpoint();change(parts.filter((_,i)=>i!==active));select(-1);
    svg.current.focus({preventScroll:true});
  }
  function keys(e){
    if(e.target.closest("input,textarea,select,[contenteditable]")||drag.current)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!e.shiftKey)undo();
    else if(e.key==="Delete"&&!e.repeat)remove();
    else if(e.key==="Escape"){setPan(false);select(-1)}
    else return;
    e.preventDefault();e.stopPropagation();
  }
  function point(){
    checkpoint();
    change(parts.map((p,i)=>i===active?{...p,points:elevate(p.points)}:p));
    svg.current.focus({preventScroll:true});
  }
  function checkpoint(){remember(h=>[...h.slice(-19),{parts,active}])}
  function append(items){
    if(!items.length||parts.length>=40)return;
    setPan(false);
    svg.current.focus({preventScroll:true});
    checkpoint();select(parts.length);change([...parts,...items].slice(0,40));
  }
  // Place toolbar shapes inside the current viewport, including while zoomed.
  function place(points,ellipse=false){
    const scale=Math.max(1,zoom);
    return points.map(([x,y],i)=>i&&ellipse?[x/scale,y/scale]:
      [snap(view.x+(x-4.5)/scale),snap(view.y+(y-4.5)/scale)]);
  }
  function insert(){
    if(!validValue(atom,value))return;
    const i=parts.filter(p=>character(p.type)).length;
    append([{type:atom,value,points:place([[1+(i%5)*1.75,7.5-Math.floor(i/5)%3*3],[.72,1]],true)}]);
    write("");
  }
  function position(e){
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    return [snap(p.x),snap(p.y)];
  }
  function start(e){
    if(drag.current||![0,1].includes(e.button))return;
    e.preventDefault();
    svg.current.focus({preventScroll:true});
    if(pan||e.button===1||e.shiftKey){
      drag.current={id:e.pointerId,pan:view,x:e.clientX,y:e.clientY,unit:svg.current.getScreenCTM().a};
      svg.current.setPointerCapture(e.pointerId);
      return;
    }
    begin("");
    const index=Number(e.target.dataset.part??-1),point=Number(e.target.dataset.point??-1);
    const origin=position(e);
    drag.current={index,point,origin,id:e.pointerId,initial:parts[index],path:[origin]};
    svg.current.setPointerCapture(e.pointerId);
    select(index);
  }
  function move(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    if(d.pan){
      setView({...d.pan,x:snap(d.pan.x+(d.x-e.clientX)/d.unit),y:snap(d.pan.y+(d.y-e.clientY)/d.unit)});
      return;
    }
    const p=position(e);
    if(!d.initial){if(String(p)!==String(d.path.at(-1))){d.path.push(p);draw([...d.path])}return}
    if(!d.moved){checkpoint();d.moved=true}
    const delta=offset(p,d.origin);
    const points=d.initial.points.map((a,i)=>{
      if(oval(d.initial)&&i===1)return d.point===1?add(a,delta).map(v=>Math.max(.2,v)):a;
      return d.point===-1||i===d.point?add(a,delta):a;
    });
    change(parts.map((part,i)=>i===d.index?{...part,points}:part));
  }
  function end(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    drag.current=null;
    draw([]);
    if(!d.pan&&!d.initial&&e.type==="pointerup"){
      d.path.push(position(e));
      const detected=recognize(d.path.map(p=>p.map(v=>v*40)),8);
      append(detected.map(({type,points})=>({type,points:points.map((p,i)=>p.map(v=>i===1&&type==="RING"?Math.max(.2,snap(v/40)):snap(v/40)))})));
    }
  }
  const handles=selected&&selected.type!=="DOT"?selected.points.map((p,i)=>oval(selected)&&i?add(p,selected.points[0]):p):[];
  return el("div",{className:"geo-board",onKeyDown:keys},
    el("div",{className:"geo-tools"},kinds.map(type=>button(el(React.Fragment,null,glyph(type),label(type,language)),
      ()=>{begin(character(type)?type:"");write("");if(!character(type))append([{type,points:place(defaults[type],type==="RING")}])},
      parts.length>=40,{key:type,"aria-pressed":atom===type}))),
    atom&&el("div",{className:"geo-actions char-add"},
      el("label",null,label(atom,language),el("input",{autoFocus:true,key:atom,type:"text",inputMode:atom==="DIGIT"?"numeric":"text",
        autoCapitalize:"off",autoComplete:"off",value,placeholder:atom==="LETTER"?"a":"0",onChange:e=>write(e.target.value),
        onKeyDown:e=>{if(e.key==="Enter"){e.preventDefault();insert()}}})),
      button(t("Add","Pridať"),insert,!validValue(atom,value)||parts.length>=40),
      button("×",()=>begin(""),false,{"aria-label":t("Close input","Zatvoriť vstup")}),
      value&&!validValue(atom,value)&&el("small",{role:"alert"},atom==="LETTER"?t("Enter one letter.","Zadajte jedno písmeno."):t("Enter one digit 0–9.","Zadajte jednu číslicu 0–9."))),
    el("div",{className:"geo-actions geo-zoom"},
      button("−",()=>scale(-1),!view.level,{"aria-label":t("Zoom out","Oddialiť")}),
      button(Math.round(100*zoom)+"%",()=>{setView({x:4.5,y:4.5,level:3});setPan(false)},false,{title:t("Reset view","Obnoviť pohľad")}),
      button("+",()=>scale(1),view.level===scales.length-1,{"aria-label":t("Zoom in","Priblížiť")}),
      button(t("Pan","Posúvať"),()=>setPan(!pan),false,{"aria-pressed":pan,title:t("Shift + drag","Shift + ťahanie")})),
    el("svg",{ref:svg,tabIndex:0,viewBox:[view.x-size/2,view.y-size/2,size,size].join(" "),className:"geo-paper","data-pan":pan,"aria-label":t("Draw shapes","Kreslenie tvarov"),
      onPointerDown:start,onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end},
      parts.map((part,i)=>{
        const attrs={key:i,"data-part":i,"data-primitive":part.type,opacity:selected&&i!==active ? .55 : 1};
        if(character(part.type))return characterMark(part,attrs);
        if(part.type==="DOT")return el("circle",{...attrs,cx:part.points[0][0],cy:part.points[0][1],r:.38,fill:"currentColor"});
        return el("g",{key:i},[.62,.19].map(w=>el("polyline",{...attrs,key:w,points:trace(part).join(" "),
          fill:"none",stroke:w>.2?"transparent":"currentColor",strokeWidth:w,strokeLinecap:"round",strokeLinejoin:"round"})));
      }),
      handles.length>1&&!character(selected.type)&&el("polyline",{points:handles.join(" "),stroke:"currentColor",strokeWidth:.035,strokeDasharray:".14 .1",fill:"none",pointerEvents:"none"}),
      handles.map(([cx,cy],i)=>character(selected.type)&&i===0?null:el("circle",{key:i,cx,cy,r:.23/Math.sqrt(zoom),fill:"var(--surface)",stroke:"currentColor",strokeWidth:.09/Math.sqrt(zoom),"data-part":active,"data-point":i})),
      ink.length>0&&el("polyline",{points:ink.join(" "),fill:"none",stroke:"currentColor",strokeWidth:.18,pointerEvents:"none"})),
    el("small",null,t("Draw on empty space or add a shape above. Drag a stroke to move it, or a handle to reshape it.",
      "Kreslite na voľnom mieste alebo pridajte tvar hore. Ťahaním presuňte ťah alebo upravte jeho body.")),
    el("div",{className:"geo-actions"},
      selected&&character(selected.type)&&!atom&&el("label",{className:"char-edit"},label(selected.type,language),
        el("input",{value:selected.value,onFocus:e=>e.target.select(),onChange:e=>{
          const value=e.target.value;
          if(validValue(selected.type,value)){checkpoint();change(parts.map((p,i)=>i===active?{...p,value}:p))}
        }})),
      selected?.type==="CURVE"&&button(t("+ Add point","+ Pridať bod")+" · "+selected.points.length,point,selected.points.length>=maxCurvePoints),
      button(t("Undo","Späť"),undo,!history.length,{title:"Ctrl+Z"}),
      button(t("Remove","Odobrať")+(selected?" P"+(active+1):""),remove,!selected,{title:"Delete"}),
      button(t("Clear","Vymazať"),()=>{checkpoint();change([]);select(-1)},!parts.length)));
}

// Only document editors open a dialog. Library selectors expand in place.
export function SearchPanel({symbols,language,value,crop,clear,choose,documentMode=false,children}){
  const t=tr(language),copy=languages[language];
  const [mode,switchMode]=React.useState(documentMode?"geometry":"description");
  const [text,search]=React.useState(""),[parts,change]=React.useState([]),[limit,more]=React.useState(36);
  const [criteria,set]=React.useState({});
  const delayed=React.useDeferredValue(parts),geometry=mode==="geometry";
  const list=React.useMemo(()=>{
    const query=text.trim().toLowerCase();
    const filtered=symbols.filter(s=>(s.code+" "+title(s,language)+" "+(s.description?.[language]||s.description||"")).toLowerCase().includes(query)&&
      (!geometry||!Object.keys(criteria).length||matchesStructure(s.composition,criteria.counts,criteria.characters,criteria.queries)));
    return geometry&&delayed.length?ranked(filtered,compose(delayed)):filtered.map(symbol=>({symbol}));
  },[symbols,text,language,delayed,criteria,geometry]);
  const pickCode=code=>choose(symbols.find(s=>s.code===code)||{code});
  const actions=el("div",{className:"geo-actions"},crop,
    (geometry||mode==="description")&&el("input",{type:"search",value:text,autoFocus:!documentMode,
      placeholder:t("Search by name or code","Hľadať názov alebo kód"),onChange:e=>{search(e.target.value);more(36)}}),
    clear&&button(clear,()=>choose(null)));
  return el("div",{className:"geo-search"},
    documentMode&&el("div",{className:"graph-switch mode-switch"},
      [["description",copy.searchByDescription],["image",copy.searchByImage],["geometry",t("Geometry","Geometria")],["drawing",copy.searchByDrawing]]
        .map(([id,name])=>el("button",{key:id,type:"button","aria-pressed":mode===id,onClick:()=>switchMode(id)},name))),
    mode==="drawing"||mode==="image"?el(React.Fragment,null,actions,
      el(mode==="image"?ImageSearch:DrawSearch,{symbols,language,copy,onPick:pickCode})):
    el("div",{className:geometry?"geo-layout":""},geometry&&el(Board,{parts,change,language}),
      el("section",{className:"geo-matches"},actions,
        geometry&&el("details",{className:"geo-criteria"},
          el("summary",null,t("Counts, characters and relationships","Počty, znaky a vzťahy"),Object.keys(criteria).length?" •":""),
          el(StructureFilters,{criteria,language,update:next=>{set(next);more(36)}}),button(t("Reset filters","Zrušiť filtre"),()=>set({}))),
        mode==="description"&&!text&&children,
        el("strong",{"aria-live":"polite"},geometry&&parts.length?parts.map(p=>p.value||label(p.type,language)).join(" · "):t("Library","Knižnica")," · ",list.length),
        el("div",{className:"geo-list",key:text+"-"+parts.length+"-"+mode+"-"+JSON.stringify(criteria)},
          list.slice(0,limit).map(({symbol:s,score})=>el("button",{key:s.id,type:"button","aria-pressed":s.code===value,onClick:()=>choose(s)},
            el(Thumb,{symbol:s,language}),el("strong",null,s.code),el("small",null,title(s,language)),
            score!=null&&el("small",null,Math.round(score*100),"% ",t("similar","podobnosť")))),
          list.length>limit&&button(t("Show more","Zobraziť viac"),()=>more(limit+36))))));
}

export function SymbolPicker({symbols,language,value,onPick,disabled,crop,empty,required=false,documentMode=false}){
  const t=tr(language),[open,show]=React.useState(false);
  const selected=symbols.find(s=>s.code===value);
  const close=()=>show(false);
  const heading=documentMode?t("Browse or draw shapes","Prehliadať alebo kresliť tvary"):t("Choose a symbol","Vyberte znak");
  const panel=open&&el(SearchPanel,{symbols:documentMode?symbols.filter(s=>s.status!=="unidentified"):symbols,
    documentMode,language,value,crop,clear:!required&&(empty||t("Unassign","Odpojiť")),choose:s=>{onPick(s);close()}});
  return el(React.Fragment,null,
    button(el(React.Fragment,null,selected&&el(Thumb,{symbol:selected,language}),
      el("span",null,value||empty||heading),documentMode?glyph("CURVE"):open?"⌃":"⌄"),
      ()=>show(!open),disabled,{className:"geo-picker","aria-expanded":open,"aria-haspopup":documentMode?"dialog":undefined,title:heading}),
    open&&(documentMode?el(Modal,{heading,close},panel):el("div",{className:"inline-picker"},panel)));
}

function exportParts(symbol,graph){
  const link=document.createElement("a");
  link.download=symbol.code+".composition.json";
  link.href=URL.createObjectURL(new Blob([JSON.stringify({symbol_id:symbol.code,composition:{version:1,...graph}},null,2)],{type:"application/json"}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
export function EditParts({account,symbol,language,children,reference}){
  const t=tr(language),original=symbol.composition.primitives;
  const [parts,change]=React.useState(original),[busy,wait]=React.useState(false),[error,fail]=React.useState("");
  const [selected,select]=React.useState(-1),[key,reset]=React.useState(0),editor=React.useRef(null);
  const canEdit=isAdmin(account)&&symbol.id.startsWith("tranchedino-");
  const graph=React.useMemo(()=>compose(parts),[parts]);
  const download=button(t("Export JSON","Exportovať JSON"),()=>exportParts(symbol,graph),!parts.length,{className:"text-link"});
  if(!canEdit)return el(React.Fragment,null,children,download);
  async function save(){
    wait(true);
    try{await saveParts(account,symbol,parts)}catch(e){fail(e.message);wait(false)}
  }
  function load(next){fail("");select(-1);change(next);reset(n=>n+1)}
  async function read(file){
    if(!file)return;
    try{
      if(file.size>16*1024*1024)throw Error();
      const input=JSON.parse(await file.text());
      load(importedGraph(input,symbol.code).primitives);
    }catch{fail(t("Choose a valid composition JSON for this symbol.","Vyberte platný JSON zloženia tohto znaku."))}
  }
  return el("div",{className:"inline-composition",ref:editor},
    el("div",{className:"edit-actions"},el("span",null,parts!==original?t("Unsaved changes","Neuložené zmeny"):t("Editing original","Úprava originálu")),
      download,el("label",{className:"text-link"},t("Import JSON","Importovať JSON"),
        el("input",{type:"file",className:"sr-only",accept:".json",onChange:e=>{read(e.target.files[0]);e.target.value=""}})),
      button(t("Reset","Obnoviť"),()=>load(original),busy||parts===original),
      button(busy?t("Saving…","Ukladá sa…"):t("Publish changes","Zverejniť zmeny"),save,busy||!parts.length||parts===original,{className:"button button-primary"})),
    error&&el("p",{role:"alert"},error),
    el("div",{className:"geo-layout"},
      el(Board,{key,parts,change,language,selectedIndex:selected,selectIndex:select}),
      el("section",{className:"geo-review"},
        el("div",{className:"part-overview"},reference?el("a",{className:"editor-reference",href:reference.image,target:"_blank",rel:"noreferrer"},
          el("img",{src:reference.image,alt:symbol.code}),el("small",null,reference.elementId?.split("_refined_")[0]," ↗")):el(Thumb,{symbol,language}),
          el("div",null,el("strong",null,t("Components","Prvky")," · ",parts.length),
            el("div",{className:"part-buttons"},graph.primitives.map((p,i)=>button(p.id+" · "+label(p.type,language)+(p.value?" "+p.value:""),
              ()=>{select(i);editor.current.querySelector(".geo-paper")?.focus({preventScroll:true})},false,{key:i,"aria-pressed":i===selected,"data-primitive":p.type}))))),
        el("div",{className:"graph-counts"},kinds.map(k=>el("div",{key:k,"data-off":!graph.counts[k],title:label(k,language)},glyph(k),el("b",null,graph.counts[k])))),
        el("strong",null,t("Relationships","Vzťahy")," · ",graph.relations.length),
        graph.relations.length>0&&comparisonRows(graph,language,null,pair=>select(Number(pair.split("-")[0].slice(1))-1)))));
}
export function Bin({label,onClick,disabled}){
  return el("button",{type:"button",className:"sample-bin","aria-label":label,title:label,onClick,disabled},
    el("svg",{width:17,height:17,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},
      el("path",{d:"M3 6h18M9 6V3h6v3m-10 0 1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"})));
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
  return el("div",null,el(Bin,{label:t("Remove sample","Odobrať vzorku"),onClick:remove,disabled:busy}),error&&el("small",{role:"alert"},error));
}
