import {Verification} from "./verification.js?rev=4bdd95643ca4";
import {diagram} from "./symbol-composition.js?rev=4bdd95643ca4";
import {Thumb} from "./shape-editor.js?rev=4bdd95643ca4";
import {DrawingPreview,useDrawingCounts} from "./symbol-drawings.js?rev=4bdd95643ca4";
import {r as React, S as Link, y as DOM, z as useTooltip} from "./index-CWRCWwTA.js?rev=4bdd95643ca4";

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

// Encrypted letters reference a symbol on a normalized scan rectangle.
// Keep those occurrences separate from the key crops used as editing references.
function letterSamples(documents,symbol,language){
  const samples=[];
  for(const doc of documents){
    if(!["ciphertext","message"].includes(doc.kind))continue;
    const [width,height]=doc.metadata?.sourceSize||[];
    if(!width||!height)continue;
    for(const [index,mark] of (doc.scanAnnotations||[]).entries()){
      if(mark.kind!=="element"||!mark.box||(mark.symbolId??mark.cipherToken?.symbolId)!==symbol.id)continue;
      const [x,y,w,h]=mark.box;
      const caption=doc.title[language]+" · "+(mark.row+1)+"."+(mark.index+1);
      samples.push({id:doc.id+"-"+index,sourceKey:doc.id,caption,scan:doc.image,width,height,
        box:[x*width,y*height,w*width,h*height]});
    }
  }
  return samples;
}
function LetterCrop({sample}){
  const el=React.createElement,{caption,width,height,scan,box:[x,y,w,h]}=sample;
  return el("figure",null,el(Link,{href:sampleRoute(sample)},
    el("svg",{viewBox:[0,0,w,h].join(" "),role:"img","aria-label":caption,className:"letter-crop"},
      el("svg",{width:w,height:h,overflow:"hidden"},el("image",{href:scan,x:-x,y:-y,width,height})))),
    el("figcaption",null,el(Link,{className:"text-link",href:sampleRoute(sample)},caption)));
}

export function SampleGroups({heading,symbol,samples,documents=[],language,render}){
  const el=React.createElement, sk=language==="sk";
  const kinds=new Map(documents.map(d=>[d.id,d.kind]));
  const keys=[],messages=[],other=[];
  for(const sample of samples){
    const kind=kinds.get(sample.sourceKey)||sample.sourceKind;
    (kind==="key"?keys:["ciphertext","message"].includes(kind)?messages:other).push(sample);
  }
  if(symbol)messages.push(...letterSamples(documents,symbol,language));
  function group(items,title){
    return el("section",{className:"sample-group"},
      el("h3",null,title,el("span",{className:"symbol-code"},items.length)),
      items.length?el("div",{className:"symbol-samples symbol-samples-large"},items.map((sample,i)=>sample.scan?el(LetterCrop,{key:sample.id,sample}):render(sample,i))):
        el("p",null,sk?"Zatiaľ bez vzoriek.":"No samples yet."));
  }
  return el(React.Fragment,null,
    el("h2",null,heading," ",el("span",{className:"symbol-code"},keys.length+messages.length+other.length)),
    group(keys,sk?"Šifrovacie kľúče":"Cipher keys"),
    group(messages,sk?"Šifrované dokumenty":"Encrypted documents"),
    other.length>0&&group(other,symbol?(sk?"Ďalšie vzorky":"Other samples"):(sk?"Nahrané vzorky":"Uploaded samples")));
}

// Uploaded samples are full-size data URLs. Only fetch them for the open preview.
function useUploadedSamples(id) {
  const [images,setImages]=React.useState(null);
  React.useEffect(()=>{
    if (!id) return;
    const controller=new AbortController();
    const {signal}=controller;
    async function load() {
      const {publicWorkspaceClient,workspaceRequest}=await import("./workspace-client-D0rs_O04.js?rev=4bdd95643ca4");
      if (signal.aborted) return;
      const row=await workspaceRequest(publicWorkspaceClient.from("hcmp_symbols")
        .select("samples").eq("id",id).maybeSingle().abortSignal(signal));
      if (!signal.aborted) setImages(row?.samples??[]);
    }
    load().catch(()=>{if (!signal.aborted) setImages([]);});
    return ()=>controller.abort();
  },[id]);
  return images;
}

function Preview({symbol,anchor,language,hover,signedIn,contributed}) {
  const el=React.createElement, sk=language==="sk";
  const ref=React.useRef(null);
  const uploads=useUploadedSamples(contributed ? symbol.id : null);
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
  },[anchor,uploads]);
  return DOM.createPortal(el("aside",{className:"shape-preview",ref,...hover.region,
    "aria-label":symbol.title[language]??symbol.title,onKeyDown:e=>{if(e.key==="Escape"){anchor.focus();hover.close();}}},
    el("strong",null,symbol.title[language]??symbol.title),
    el("p",null,symbol.description?.[language]??symbol.description),
    contributed ? el("small",null,sk?"Vzorky":"Samples"," · ",uploads===null?"…":uploads.length||(sk?"Nedostupné":"Unavailable")) :
      el("small",null,sk?"Vzorky":"Samples"," · ",symbol.samples.length,"　",sk?"Strany":"Pages"," · ",documents(symbol)),
    el("div",null,
      symbol.composition?.primitives.length>0&&el(Link,{href:"#/library/symbols/"+symbol.id},
        diagram(symbol.composition,null,language),sk?"Geometria":"Geometry"),
      contributed ? (uploads?.length ? uploads : [symbol.preview]).map((src,i)=>
        el(Link,{key:i,href:"#/library/symbols/"+symbol.id},el("img",{src,alt:""}),symbol.code," #",i+1)) :
        symbol.samples.map(s=>el(Link,{key:s.id,href:sampleRoute(s)},
          el("img",{src:s.image,alt:""}),sampleLabel(s)))),
    signedIn && !contributed && el(DrawingPreview,{symbol,language,owner:signedIn})),document.body);
}

export function SymbolGrid({rows,language,contribution,signedIn}) {
  const el=React.createElement, hover=useTooltip();
  const counts=useDrawingCounts(signedIn);
  const active=hover.preview;
  return el("div",{className:"library-grid shape-grid"},
    rows.map(({entry:s,contributed,score})=>{
      if (contributed && contribution) return contribution(s);
      const show=e=>{
        if (window.matchMedia("(hover: hover)").matches || e.currentTarget.matches(":focus-visible"))
          hover.show({symbol:s,anchor:e.currentTarget,contributed});
      };
      return el(Link,{className:"library-card symbol-card shape",key:s.id,href:"#/library/symbols/"+s.id,
        "data-status":s.status,onMouseEnter:show,onMouseLeave:hover.release,onFocus:show,onBlur:hover.release},
        el("span",{className:"shape-ref"},s.code,
          !contributed && el("span",{"aria-label":(language==="sk"?"Vzorky ":"Samples ")+s.samples.length},"×",s.samples.length,
            signedIn && counts?.get(s.id)>0 && el("b",{className:"ink-tally",title:language==="sk"?"Moje kresby":"My drawings"}," +",counts.get(s.id)))),
        el(Thumb,{symbol:s,language}),
        score!=null&&el("small",{className:"graph-score"},Math.round(score*100),language==="sk"?"% podobnosť":"% similar"),
        el("span",{className:"shape-name"},s.title[language]??s.title,
          el(Verification,{id:s.id,record:contributed?undefined:s,kind:"symbol",language,user:signedIn,card:true})));
    }),
    active && rows.some(r=>r.entry===active.symbol) && el(Preview,{...active,language,hover,signedIn,key:active.symbol.id}));
}
