import {r as React,S as Link} from "./index-CWRCWwTA.js?rev=5e60f69fb51f";
import {GridOptions,Pages} from "./library-pages.js?rev=5e60f69fb51f";
import {kinds,relations,ranked,matchesStructure,character,validValue,relationLabels,trace,compose} from "./symbol-geometry.js?rev=5e60f69fb51f";
import {Board,EditParts,SymbolPicker,Thumb} from "./shape-editor.js?rev=5e60f69fb51f";
export {label,glyph,diagram,comparisonRows};
import {detect} from "./shape-detection.js?rev=5e60f69fb51f";

const el=(...args)=>React.createElement(...args);
const tr=language=>(en,sk)=>language==="sk"?sk:en;
const skLabels={LETTER:"Písmeno",DIGIT:"Číslica",LINE:"Čiara",DOT:"Bodka",ARC:"Oblúk",CURVE:"Krivka",RING:"Krúžok",
  topology:"Kontakt",angle:"Uhol",position:"Poloha",size:"Veľkosť",intersects:"pretína",touches:"dotýka sa",
  connected:"spojené koncami",disjoint:"oddelené",inside:"vnútri",contains:"obsahuje",overlaps:"prekrýva",
  above:"nad",below:"pod",left_of:"vľavo",right_of:"vpravo",above_left:"vľavo hore",above_right:"vpravo hore",
  below_left:"vľavo dole",below_right:"vpravo dole",centered:"sústredné",parallel:"rovnobežné",perpendicular:"kolmé",
  oblique:"šikmé",larger_than:"väčšie",smaller_than:"menšie",equal_size:"podobná veľkosť"};
const label=(key,lang)=>lang==="sk"?skLabels[key]:kinds.includes(key)?
  key[0]+key.slice(1).toLowerCase():key.replaceAll("_"," ");
const icons={LINE:"M4 20 20 4",DOT:"M12 12h.01",ARC:"M3 18Q12 -7 21 18",CURVE:"M3 17C6 -7 18 31 21 7",
  RING:"M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0"};
export function characterMark(p,attrs){
  const [[x,y],[w,h]]=p.points;
  return el("text",{...attrs,x,y,fill:"currentColor",fontFamily:"Georgia,serif",fontSize:h*2.35,
    fontStyle:p.type==="LETTER"?"italic":"normal",textAnchor:"middle",dominantBaseline:"central",
    textLength:w*1.7,lengthAdjust:"spacingAndGlyphs"},p.value);
}
function glyph(type){
  if(character(type))return el("span",{"data-primitive":type,className:"atom-icon","aria-hidden":true},type==="LETTER"?"Aa":"7");
  return el("svg",{viewBox:"0 0 24 24",width:23,height:23,fill:"none","aria-hidden":true,"data-primitive":type},
    el("path",{d:icons[type],stroke:"currentColor",strokeWidth:type==="DOT"?7:2.1,strokeLinecap:"round",strokeLinejoin:"round"}));
}
export function SignInToDraw({account,language}){
  const t=tr(language);
  function open(){
    if(account?.google)return account.signIn();
    const button=document.querySelector('[aria-controls="hcmp-account-panel"]');
    if(button?.getAttribute("aria-expanded")!=="true")button?.click();
    button?.focus();
  }
  return el("div",{className:"graph-login"},
    el("button",{type:"button",className:"button button-secondary",disabled:!!(account?.loading||account?.pending),onClick:open},
      glyph("CURVE"),t("Sign in to draw samples","Prihlásiť sa a kresliť vzorky")),
    el("span",null,account?.failed?t("Sign-in failed. Try again.","Prihlásenie zlyhalo. Skúste znova."):
      t("Anyone can search by drawing. Sign in to save your own samples.","Kreslením môže vyhľadávať každý. Ak chcete ukladať vlastné vzorky, prihláste sa.")));
}
function diagram(graph,highlight,language,onPick){
  const paths=graph.primitives.map(trace);
  const pts=paths.flat();
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
  const width=Math.max(9,r-l+2.6),height=Math.max(9,b-t+2.6);
  return el("svg",{role:"img","aria-label":tr(language)("Stroke diagram","Nákres ťahov"),
      viewBox:[(l+r-width)/2,(b+t-height)/2,width,height].join(" "),className:"graph-diagram"},
    ...graph.primitives.map((p,i)=>{
      const attrs={key:p.id,"data-primitive":p.type,onClick:onPick?()=>onPick(p.id):undefined,opacity:!highlight||highlight.includes(p.id)?1:.15};
      const name=el("title",null,p.id+" · "+label(p.type,language));
      if(character(p.type))return characterMark(p,attrs);
      if(p.type==="DOT")return el("circle",{...attrs,cx:p.center[0],cy:p.center[1],r:.42,fill:"currentColor"},name);
      return el("polyline",{...attrs,points:paths[i].map(v=>v.join(",")).join(" "),fill:"none",
        stroke:"currentColor",strokeWidth:.33,strokeLinecap:"round",strokeLinejoin:"round"},name);
    }));
}
function counts(graph,language){
  return el("div",{className:"graph-counts"},...kinds.map(k=>el("div",{key:k,"data-off":!graph.counts[k]},
    glyph(k),label(k,language),el("b",null,graph.counts[k]??0))));
}
function ResultLinks({list,language,limit=6,compact=false,onPick}){
  const t=tr(language);
  return el("div",{className:"graph-results"+(compact?" graph-small":"")},
    ...list.slice(0,limit).map(({symbol:s,score})=>el(onPick?"button":Link,{key:s.id,...(onPick?{type:"button",onClick:()=>onPick(s.code)}:{href:"#/library/symbols/"+s.id}),title:s.title[language]},
      el(Thumb,{symbol:s,language}),
      el("strong",null,s.code),score!=null&&el("small",null,Math.round(score*100),"% ",t("similar","podobnosť")),
      el("span",null,s.title[language]))));
}
function kindHint(p,language){
  const t=tr(language);
  if(character(p.type))return label(p.type,language)+" · "+p.value;
  if(p.orientation==null)return label(p.type,language);
  const deg=Math.round(p.orientation)%180;
  const dir=deg<=12||deg>=168?t("horizontal","vodorovná"):Math.abs(90-deg)<=12?t("vertical","zvislá"):t("diagonal","šikmá");
  return label(p.type,language)+" · "+(p.type==="LINE"?dir+" · ":"")+deg+"°";
}
function ModelExample({language}){
  const t=tr(language);
  const example=compose([
    {type:"LINE",points:[[5,0],[5,4]]},
    {type:"RING",points:[[5,6],[2,2]]},
    {type:"DOT",points:[[5,6]]}
  ]);
  return el("div",{className:"graph-template"},diagram(example,null,language),
    el("p",null,t("Example — the vertical line touches the ring from above. The dot is inside the ring and shares its centre.",
      "Príklad — zvislá čiara sa dotýka krúžku zhora. Bodka leží vnútri krúžku v jeho strede.")));
}
function comparisonRows(graph,language,selected,select){
  const t=tr(language);
  const byId=id=>graph.primitives[Number(id.slice(1))-1];
  const chip=id=>el("span",{className:"graph-id","data-primitive":byId(id).type,title:kindHint(byId(id),language)},id,byId(id).value?" · "+byId(id).value:"");
  if(!graph.relations.length)return el("p",null,t("This symbol has a single part.","Tento znak má jeden prvok."));
  return el("div",{className:"graph-pairs"},
    ...graph.relations.map(edge=>{
      const key=edge.source+"-"+edge.target;
      return el("button",{key,type:"button","aria-pressed":selected===key,
        onClick:()=>select(selected===key?"":key)},
        chip(edge.source),el("div",null,...relationLabels(edge,byId(edge.source),byId(edge.target)).map(k=>
          el("span",{key:k},label(k,language),k===edge.angle?" "+edge.degrees+"°":""))),chip(edge.target));
    }));
}

export function Composition({symbol,symbols,language,account,reference}) {
  const t=tr(language),graph=symbol.composition;
  const [picked,pick]=React.useState("");
  const [view,setView]=React.useState("compare");
  const [tab,change]=React.useState("parts");
  const matches=React.useMemo(()=>graph?ranked(symbols,graph,symbol.id).slice(0,6):[],[graph,symbols,symbol.id]);
  if(!graph)return null;
  const sample=symbol.samples.find(s=>s.id===graph.sampleId)||symbol.samples[0];
  const total=graph.primitives.length;
  const tabs=(items,value,update,name)=>el("div",{role:"group","aria-label":name,className:"graph-switch"},
    ...items.map(([id,text])=>el("button",{type:"button",key:id,"aria-pressed":value===id,onClick:()=>update(id)},text)));
  const partList=el("div",{className:"graph-parts"},
    ...graph.primitives.map(p=>el("button",{type:"button",key:p.id,"aria-pressed":picked===p.id,
      onClick:()=>pick(picked===p.id?"":p.id)},
      el("span",{className:"graph-id","data-primitive":p.type},p.id),glyph(p.type),kindHint(p,language),
      el("small",null,t("Size","Veľkosť")," ",p.size))));
  return el("section",{className:"graph-card","aria-labelledby":"graph-heading"},
    el("header",null,el("h2",{id:"graph-heading"},t("Symbol composition","Zloženie znaku")),
      el("span",null,graph.status==="edited"?t("Edited trace","Upravený nákres"):t("Provisional trace","Predbežný nákres"))),
    el(EditParts,{account,symbol,language,reference},el(React.Fragment,null,
    counts(graph,language),
    el("div",{className:"graph-inspector"},
      el("div",{className:"graph-visual"},
        el("div",{className:"graph-images","data-view":view},
          sample&&view==="compare"&&el("figure",null,el("img",{src:sample.image,alt:symbol.title[language]}),
            el("figcaption",null,t("Original sample","Pôvodná vzorka"))),
          el("figure",null,diagram(graph,picked?picked.split("-"):null,language,id=>{change("parts");pick(picked===id?"":id)}),
            el("figcaption",null,t("Geometric model","Geometrický model")))),
        el("button",{type:"button",className:"text-link",onClick:()=>setView(view==="compare"?"diagram":"compare")},
          view==="compare"?t("Enlarge diagram","Zväčšiť nákres"):t("Compare with sample","Porovnať so vzorkou"))),
      el("div",{className:"graph-explore"},
        tabs([["parts",t("Parts","Prvky")+" · "+total],["links",t("Relationships","Vzťahy")+" · "+graph.relations.length]],
          tab,id=>{change(id);pick("")},t("Explore composition","Preskúmať zloženie")),
        el("p",null,tab==="parts"?t("Select a part to highlight it in the diagram.","Vyberte prvok na zvýraznenie v nákrese."):
          t("Read left to right. Select a pair to highlight both parts.","Čítajte zľava doprava. Vyberte dvojicu na zvýraznenie oboch prvkov.")),
        tab==="parts"?partList:comparisonRows(graph,language,picked,pick),
        picked&&el("button",{type:"button",className:"text-link",onClick:()=>pick("")},t("Show all parts","Zobraziť všetky prvky")))))),
    el("details",{className:"graph-notes"},
      el("summary",null,t("How to read this model","Ako čítať tento model")),
      el("p",null,t("Each letter or digit represents one visible character. Case and position are preserved. These components describe appearance only and leave the document transcription unchanged.",
        "Každé písmeno alebo číslica predstavuje jeden viditeľný znak. Veľkosť písmen a poloha sa zachovajú. Prvky opisujú iba vzhľad a nemenia prepis dokumentu.")),
      el("p",null,t("A ring is a closed oval. An arc bends one way and a curve can change direction. The diagram simplifies the handwriting in the reference sample. A different hand may join or separate strokes.",
        "Krúžok je uzavretý ovál. Oblúk sa ohýba na jednu stranu a krivka môže meniť smer. Nákres zjednodušuje rukopis vzorky. Iný pisár môže ťahy spájať alebo oddeľovať.")),
      el("p",null,t("Size is the span in diagram units. Angles run clockwise from the horizontal. Lines can intersect, meet at their ends, or touch along a stroke. The relationship view also compares position and size.",
        "Veľkosť je rozpätie v jednotkách nákresu. Uhly sa merajú od vodorovnej osi v smere hodinových ručičiek. Čiary sa môžu pretínať, spájať koncami alebo dotýkať na ťahu. Prehľad vzťahov porovnáva aj polohu a veľkosť.")),
      el(ModelExample,{language}),
      el("a",{className:"text-link",href:"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify({symbol:symbol.code,...graph},null,2)),
        download:symbol.id+"-composition.json"},t("Download composition JSON","Stiahnuť JSON zloženia"))),
    matches.length>0&&el("details",{className:"graph-notes"},el("summary",null,t("Similar compositions","Podobné zloženia")),
      el("p",null,t("Similarity compares counts, angles and pair relationships. Scores are for review.","Podobnosť porovnáva počty, uhly a vzťahy dvojíc. Skóre slúži na kontrolu.")),
      el(ResultLinks,{list:matches,language})));
}

export function StructureFilters({language,criteria,update,children}){
  const t=tr(language);
  const {counts={},characters="",queries=[{}]}=criteria;
  const patch=fields=>update({...criteria,...fields});
  function condition(q,index){
    const set=fields=>patch({queries:queries.map((row,i)=>i===index?{...row,...fields}:row)});
    const option=k=>el("option",{value:k,key:k},label(k,language));
    function field(key,title){
      const type=q[key],valueKey=key+"Value";
      return el("div",null,el("label",null,title,
        el("select",{value:type||"",onChange:e=>set({[key]:e.target.value,[valueKey]:""})},
          el("option",{value:""},t("Any component","Ľubovoľný prvok")),kinds.map(option))),
        character(type)&&el("input",{"aria-label":title+" · "+label(type,language),placeholder:t("Any value","Ľubovoľná hodnota"),
          value:q[valueKey]||"",onChange:e=>{
            const v=e.target.value;if(!v||validValue(type,v))set({[valueKey]:v});
          }}));
    }
    return el("div",{key:index,className:"graph-conditions"},
      field("from",t("First component","Prvý prvok")),
      el("label",null,t("Relationship","Vzťah"),
        el("select",{value:q.relation||"",onChange:e=>set({relation:e.target.value})},
          el("option",{value:""},t("Any relationship","Ľubovoľný vzťah")),
          Object.entries(relations).map(([group,names])=>el("optgroup",{label:label(group,language),key:group},names.map(option))))),
      field("to",t("Second component","Druhý prvok")),
      queries.length>1&&el("button",{type:"button",className:"text-link",onClick:()=>patch({queries:queries.filter((_,i)=>i!==index)})},t("Remove","Odobrať")));
  }
  return el("div",{className:"structure-filters"},
    el("div",{className:"graph-inputs"},...kinds.map(k=>el("label",{key:k},
      el("span",null,glyph(k),label(k,language)),el("input",{type:"number",inputMode:"numeric",min:0,max:40,
        placeholder:t("Any","Ľubovoľný"),value:counts[k]??"",onChange:e=>{
          const v=e.target.value;if(/^\d{0,2}$/.test(v)&&Number(v)<=40)patch({counts:{...counts,[k]:v}});
        }})))),
    el("div",{className:"character-filter"},
      el("label",null,t("Contains characters","Obsahuje znaky"),
        el("input",{type:"text",placeholder:"aA77",value:characters,onChange:e=>{
          const v=e.target.value;if(/^[\p{L}0-9]{0,40}$/u.test(v))patch({characters:v});
        }})),children),
    el("small",null,t("Case matters. Repeat a character to require it more than once. Order is unrestricted.",
      "Rozlišujú sa malé a veľké písmená. Pre viac výskytov znak zopakujte. Na poradí nezáleží.")),
    queries.map(condition),el("button",{type:"button",className:"text-link",onClick:()=>patch({queries:[...queries,{}]})},
      t("+ Add relationship","+ Pridať vzťah")));
}

export function GeometrySearch({symbols,language,filter,inGroup,filters,grid,state,layout}){
  const t=tr(language);
  const [criteria,set]=React.useState(state.current.criteria||{});
  const [target,select]=React.useState(state.current.target||"");
  const [page,go]=React.useState(state.current.page||0);
  const [parts,change]=React.useState(state.current.parts||[]);
  const [drawing,show]=React.useState(state.current.drawing||false);
  const [generation,resetBoard]=React.useState(0);
  const deferred=React.useDeferredValue(parts);
  const query=React.useMemo(()=>drawing&&deferred.length?compose(deferred):null,[drawing,deferred]);
  const previousFilter=React.useRef(filter);
  React.useEffect(()=>{if(previousFilter.current!==filter){go(0);previousFilter.current=filter}},[filter]);
  React.useEffect(()=>{state.current={criteria,target,page,parts,drawing}},[state,criteria,target,page,parts,drawing]);
  const active=!drawing&&symbols.find(s=>s.id===target);
  const results=React.useMemo(()=>symbols.filter(s=>matchesStructure(s.composition,criteria.counts,criteria.characters,criteria.queries)),[criteria,symbols]);
  const rows=React.useMemo(()=>{
    const filtered=results.filter(s=>inGroup(s,filter));
    if(query)return ranked(filtered,query);
    if(active)return ranked(filtered,active.composition,active.id);
    return filtered.map(symbol=>({symbol}));
  },[results,filter,inGroup,query,active]);
  const current=Math.max(0,Math.min(page,Math.ceil(rows.length/layout.size)-1));
  function reset(){set({});select("");change([]);resetBoard(n=>n+1);go(0)}
  return el("div",{className:"graph-search"},
    el("header",null,el("div",{className:"graph-switch"},
      [t("Library reference","Predloha z knižnice"),t("Draw with shapes","Kresliť pomocou tvarov")].map((name,i)=>
        el("button",{key:name,type:"button","aria-pressed":drawing===!!i,onClick:()=>{show(!!i);go(0)}},name))),
      el("button",{type:"button",className:"text-link",onClick:reset},t("Reset geometry","Obnoviť geometriu"))),
    el("div",{className:drawing?"geo-layout geometry-query":"geometry-query"},
    drawing&&el(Board,{key:generation,parts,language,change:next=>{change(next);go(0)}}),
    el("div",null,el("h3",null,t("Component counts","Počty prvkov")),
    el("p",null,t("Enter an exact count. Leave a field blank for any number or use 0 to exclude a component.",
      "Zadajte presný počet. Prázdne pole povoľuje ľubovoľný počet a nula prvok vylúči.")),
    el(StructureFilters,{language,criteria,update:v=>{set(v);go(0)}},
      !drawing&&el("div",null,t("Rank by structure","Zoradiť podľa štruktúry"),
        el(SymbolPicker,{value:active?.code,language,symbols:symbols.filter(s=>s.composition),
          empty:t("Library order","Poradie v knižnici"),onPick:s=>{select(s?.id||"");go(0)}}))),
    active&&el("div",{className:"graph-template"},diagram(active.composition,null,language),
      el("p",null,active.code," · ",active.title[language])),
    query&&el("div",{className:"graph-reading"},diagram(query,null,language),counts(query,language)),
    drawing&&el("p",null,t("Results below update as you draw. Use counts to narrow the results.","Výsledky nižšie sa menia pri kreslení. Spresnite ich počtom prvkov.")))),
    filters(results),
    el("h3",{role:"status"},t("Matching symbols","Zodpovedajúce znaky")," · ",rows.length),
    rows.length?grid(rows.slice(current*layout.size,(current+1)*layout.size).map(({symbol,score})=>({entry:symbol,score}))):
      el("p",null,t("Try removing a count or changing a relationship.","Skúste odstrániť počet alebo zmeniť vzťah.")),
    el(GridOptions,{layout,language,reset:()=>go(0)}),
    rows.length>0&&el(Pages,{page:current,size:layout.size,total:rows.length,language,turn:go}));
}
export function DrawingResults({language,symbols,strokes,submitted,visual,onPick}) {
  const t=tr(language);
  const [imageMode,compare]=React.useState(false);
  const graph=React.useMemo(()=>detect(strokes),[strokes]);
  const list=React.useMemo(()=>submitted?ranked(symbols,graph):[],[submitted,graph,symbols]);
  React.useEffect(()=>compare(false),[strokes]);
  if(!graph.primitives.length)return el("p",{className:"symbol-drawing-tip"},
    t("Draw one part per stroke. Tap for a dot, close a ring in one motion, then select Search.",
      "Každý prvok nakreslite jedným ťahom. Ťuknutím vytvoríte bodku. Krúžok uzavrite jedným pohybom a spustite vyhľadávanie."));
  return el("div",{className:"graph-detected"},
    el("h3",null,t("Detected shapes","Rozpoznané tvary")),
    el("div",{className:"graph-reading"},diagram(graph,null,language),counts(graph,language)),
    graph.truncated&&el("p",{role:"alert"},t("Showing the first 40 parts. Clear extra strokes for a closer match.","Zobrazuje sa prvých 40 prvkov. Odstráňte nadbytočné ťahy pre presnejšiu zhodu.")),
    el("p",{role:"status"},submitted?t("Ranked by shape counts and relationships. Review the samples before assigning an ID.",
      "Zoradené podľa počtu tvarov a vzťahov. Pred priradením ID skontrolujte vzorky."):
      t("Use one stroke per part. Undo a stroke to correct the estimate.","Na každý prvok použite jeden ťah. Odhad upravíte vrátením ťahu.")),
    submitted&&el(React.Fragment,null,
      el("div",{className:"graph-switch"},
        ...[[false,t("Structure","Štruktúra")],[true,t("Image similarity","Podobnosť obrázkov")]].map(([flag,title])=>
          el("button",{key:title,type:"button","aria-pressed":flag===imageMode,onClick:()=>compare(flag)},title))),
      imageMode?visual:el(ResultLinks,{list,language,limit:12,compact:true,onPick})));
}
