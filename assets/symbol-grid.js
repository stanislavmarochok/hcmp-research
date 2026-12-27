import {DrawingPreview,useDrawingCounts} from "./symbol-drawings.js?rev=ae35c367c30d";
import {r as React, S as Link, y as DOM, z as useTooltip} from "./index-CWRCWwTA.js?rev=ae35c367c30d";

export function sampleRoute(sample) {
  return "#/library/documents/"+sample.sourceKey+
    (sample.elementId ? "?element="+encodeURIComponent(sample.elementId) : "");
}

export function sampleLabel(sample) {
  if (!sample.elementId) return sample.sourceKey.replace("-"," ").toUpperCase();
  const [page,number] = sample.elementId.split("_refined_element_");
  return page+" #"+Number(number);
}

const documents = symbol => new Set(symbol.samples.map(s=>s.sourceKey)).size;
export function inGroup(symbol,filter) {
  return !filter || (filter==="shared" ? documents(symbol)>1 : symbol.status===filter);
}

const storageKey="hcmp.visualFamilies.v1";
function savedFamilies() {
  try {
    const data=JSON.parse(localStorage.getItem(storageKey));
    if (data && typeof data==="object" && !Array.isArray(data)) return data;
  } catch {}
  return {};
}

export function useFamilies(labels={}) {
  const [overrides,setOverrides]=React.useState(savedFamilies);
  const [filter,select]=React.useState("");
  const [temporary,setTemporary]=React.useState(false);
  React.useEffect(()=>{
    const refresh=e=>{if(e.key===storageKey) setOverrides(savedFamilies())};
    window.addEventListener("storage",refresh);
    return ()=>window.removeEventListener("storage",refresh);
  },[]);
  function get(symbol) {
    const ids=overrides[symbol.id];
    return Array.isArray(ids)?ids.filter(key=>Object.hasOwn(labels,key)):symbol.families||[];
  }
  function update(symbol,ids) {
    const next={...overrides};
    if (ids===null) delete next[symbol.id];
    else next[symbol.id]=ids;
    setOverrides(next);
    try {localStorage.setItem(storageKey,JSON.stringify(next));setTemporary(false)}
    catch {setTemporary(true)}
  }
  const matches=(symbol,key=filter)=>!key || (key==="none"?!get(symbol).length:get(symbol).includes(key));
  return {labels,filter,select,get,update,matches,temporary,overrides};
}

export function ShapeFilters({symbols,language,value,change,families}) {
  const el=React.createElement, sk=language==="sk";
  const visible=symbols.filter(s=>families.matches(s));
  return el("div",{className:"shape-filters",role:"group","aria-label":sk?"Typ záznamu":"Record type"},
    [["",sk?"Všetky":"All"],["provisional",sk?"Predbežné":"Provisional"],
      ["shared",sk?"Na viacerých stranách":"On multiple pages"],
      ["unidentified",sk?"Neurčené":"Unidentified"]].map(([key,title])=>
      el("button",{key,type:"button","aria-pressed":key===value,onClick:()=>change(key)},title,
        key && el("span",null,visible.filter(s=>inGroup(s,key)).length))),
    el("label",{className:"family-select"},sk?"Vizuálna skupina":"Visual family",
      el("select",{value:families.filter,onChange:e=>{families.select(e.target.value);change(value)}},
        el("option",{value:""},sk?"Všetky skupiny":"All families"),
        ...[...Object.keys(families.labels),"none"].map(key=>el("option",{key,value:key},
          key==="none"?(sk?"Bez skupiny":"No family"):families.labels[key][language],
          " · ",symbols.filter(s=>inGroup(s,value)&&families.matches(s,key)).length)))));
}

export function VisualReview({symbol,symbols,language,families}) {
  const el=React.createElement, t=(en,sk)=>language==="sk"?sk:en;
  const active=families.get(symbol);
  const byId=new Map(symbols.map(s=>[s.id,s]));
  const candidates=(symbol.similar||[]).map(id=>byId.get(id)).filter(Boolean);
  if (!candidates.length) return null;
  const common=s=>families.get(s).filter(k=>active.includes(k)).length;
  const results=candidates.map((s,i)=>({s,at:symbol.similarSamples?.[i],rank:i-Math.min(2,common(s))*1.5}))
    .sort((a,b)=>a.rank-b.rank).slice(0,5);
  const figure=(s,at=0)=>[
    el("img",{key:"image",src:(s.samples[at]||s.samples[0]).image,alt:s.title[language]}),
    el("b",{key:"code"},s.code)
  ];
  return el("section",{className:"family-review"},
    el("fieldset",null,
      el("legend",null,t("Visual families","Vizuálne skupiny")),
      el("div",{className:"family-options"},
        ...Object.entries(families.labels).map(([key,title])=>
          el("label",{key},el("input",{type:"checkbox",checked:active.includes(key),
            onChange:e=>families.update(symbol,e.target.checked?[...active,key]:active.filter(k=>k!==key))}),
          title[language])),
        Object.hasOwn(families.overrides,symbol.id)&&el("button",{type:"button",className:"text-link",
          onClick:()=>families.update(symbol,null)},t("Reset to library","Obnoviť podľa knižnice"))),
      el("small",{role:"status"},families.temporary?t("Storage unavailable. Changes are temporary.","Úložisko nie je dostupné. Zmeny sú dočasné."):
        t("Choose any number of families. Your changes are saved in this browser.",
          "Vyberte ľubovoľný počet skupín. Zmeny sa ukladajú v tomto prehliadači."))),
    el("h2",null,t("Similar shapes","Podobné tvary")),
    el("p",null,t("Compare the handwriting and open a candidate to inspect its samples. Suggestions never merge classes.",
      "Porovnajte rukopis a otvorte vzorky jednotlivých znakov. Návrhy nikdy nezlučujú triedy.")),
    el("div",{className:"family-candidates"},
      el("div",{className:"family-original"},...figure(symbol),el("small",null,t("Selected","Vybraný znak"))),
      results.map(({s,at})=>el(Link,{key:s.id,href:"#/library/symbols/"+s.id},
        ...figure(s,at),el("small",null,s.title[language])))));
}

function Preview({symbol,anchor,language,hover,signedIn}) {
  const el=React.createElement, sk=language==="sk";
  const ref=React.useRef(null);
  React.useLayoutEffect(()=>{
    const node=ref.current, rect=anchor.getBoundingClientRect();
    const {innerWidth:w,innerHeight:h}=window;
    const above=rect.top>node.offsetHeight+95;
    const below=h-rect.bottom>node.offsetHeight+20;
    const right=w-rect.right>node.offsetWidth+20;
    const side=right ? rect.right+9 : rect.left-node.offsetWidth-9;
    const left=above||below||side<8 ? rect.left+(rect.width-node.offsetWidth)/2 : side;
    const top=above ? rect.top-node.offsetHeight-9 : below ? rect.bottom+9 : rect.top-12;
    node.style.left=Math.max(8,Math.min(w-node.offsetWidth-8,left))+"px";
    node.style.top=Math.max(8,Math.min(h-node.offsetHeight-8,top))+"px";
    function dismiss(event) {
      if (!node.contains(event.target) && (event.type!=="keydown" || event.key==="Escape")) hover.close();
    }
    window.addEventListener("scroll",dismiss,true);
    window.addEventListener("resize",dismiss);
    window.addEventListener("keydown",dismiss);
    return ()=>{
      window.removeEventListener("scroll",dismiss,true);
      window.removeEventListener("resize",dismiss);
      window.removeEventListener("keydown",dismiss);
    };
  },[anchor]);
  return DOM.createPortal(el("aside",{className:"shape-preview",ref,...hover.region,
    "aria-label":symbol.title[language],onKeyDown:e=>{if(e.key==="Escape"){anchor.focus();hover.close();}}},
    el("strong",null,symbol.title[language]),
    el("p",null,symbol.description[language]),
    el("small",null,sk?"Vzorky":"Samples"," · ",symbol.samples.length,"　",sk?"Strany":"Pages"," · ",documents(symbol)),
    el("div",null,symbol.samples.map(s=>el(Link,{key:s.id,href:sampleRoute(s)},
      el("img",{src:s.image,alt:""}),sampleLabel(s)))),
    signedIn && el(DrawingPreview,{symbol,language})),document.body);
}

export function SymbolGrid({rows,language,contribution,signedIn}) {
  const el=React.createElement, hover=useTooltip();
  const counts=useDrawingCounts(signedIn);
  const active=hover.preview;
  return el("div",{className:"library-grid shape-grid"},
    rows.map(({entry:s,contributed,score})=>{
      if (contributed) return contribution(s);
      const show=e=>{
        if (window.matchMedia("(hover: hover)").matches || e.currentTarget.matches(":focus-visible"))
          hover.show({symbol:s,anchor:e.currentTarget});
      };
      return el(Link,{className:"library-card symbol-card shape",key:s.id,href:"#/library/symbols/"+s.id,
        "data-status":s.status,onMouseEnter:show,onMouseLeave:hover.release,onFocus:show,onBlur:hover.release},
        el("span",{className:"shape-ref"},s.code,
          el("span",{"aria-label":(language==="sk"?"Vzorky ":"Samples ")+s.samples.length},"×",s.samples.length,
            signedIn && counts?.get(s.id)>0 && el("b",{className:"ink-tally",title:language==="sk"?"Moje kresby":"My drawings"}," +",counts.get(s.id)))),
        el("img",{src:s.samples[0].image,alt:"",loading:"lazy"}),
        score!=null&&el("small",{className:"graph-score"},Math.round(score*100),language==="sk"?"% podobnosť":"% similar"),
        el("span",{className:"shape-name"},s.title[language]));
    }),
    active && rows.some(r=>r.entry===active.symbol) && el(Preview,{...active,language,hover,signedIn,key:active.symbol.id}));
}
