import {Thumb} from "./shape-editor.js?rev=7ea6c01999ab";
import {DrawingPreview,useDrawingCounts} from "./symbol-drawings.js?rev=7ea6c01999ab";
import {r as React, S as Link, y as DOM, z as useTooltip} from "./index-CWRCWwTA.js?rev=7ea6c01999ab";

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

export function ShapeFilters({symbols,language,value,change}) {
  const el=React.createElement, sk=language==="sk";
  return el("div",{className:"shape-filters",role:"group","aria-label":sk?"Typ záznamu":"Record type"},
    [["",sk?"Všetky":"All"],["provisional",sk?"Predbežné":"Provisional"],
      ["shared",sk?"Na viacerých stranách":"On multiple pages"],
      ["unidentified",sk?"Neurčené":"Unidentified"]].map(([key,title])=>
      el("button",{key,type:"button","aria-pressed":key===value,onClick:()=>change(key)},title,
        key && el("span",null,symbols.filter(s=>inGroup(s,key)).length))));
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
    signedIn && el(DrawingPreview,{symbol,language,owner:signedIn})),document.body);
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
        el(Thumb,{symbol:s,language}),
        score!=null&&el("small",{className:"graph-score"},Math.round(score*100),language==="sk"?"% podobnosť":"% similar"),
        el("span",{className:"shape-name"},s.title[language]));
    }),
    active && rows.some(r=>r.entry===active.symbol) && el(Preview,{...active,language,hover,signedIn,key:active.symbol.id}));
}
