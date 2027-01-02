import {r as React,S as Link,Z as useDocuments,n as navigate,workspaceReadings} from "./index-CWRCWwTA.js?rev=3625c64de96a";
import {uniqueTags,tagsOf,loadTags,tagKey,watchTags} from "./document-tags.js?rev=3625c64de96a";
import {selectDocuments,readDocument,summarize,layerKeys,sectionKeys,forms,mean,toCSV} from "./statistics-data.js?rev=3625c64de96a";
import {observeCrop} from "./statistics-crops.js?rev=3625c64de96a";

const {createElement:el,useState,useMemo,useEffect,useRef,Fragment}=React;
const paths={
  list:"M4 5h.1M4 12h.1M4 19h.1M9 5h11M9 12h11M9 19h11",
  check:"m5 12 4 4L19 6",
  docs:"M6 4V2h10l4 4v12h-2M3 6h9l4 4v12H3z M6 13h7m-7 4h7",
  export:"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  jump:"M6 18 18 6M6 6h12v12",
  info:"M12 21a9 9 0 1 1 0-18 9 9 0 1 1 0 18M12 11v5m0-9v.1",
  close:"M6 6l12 12M6 18 18 6",search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  next:"m9 6 6 6-6 6",prev:"m15 6-6 6 6 6",down:"m6 9 6 6 6-6",
  chart:"M4 3v17h17M9 15v-5m5 5V4m5 11V8"
};
const icon=(name,size=18)=>el("svg",{width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.9,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},el("path",{d:paths[name]}));
const button=(text,onClick,symbol,props={})=>el("button",{type:"button",className:"button button-secondary",onClick,...props},symbol&&icon(symbol),text);
const option=(value,label)=>el("option",{value,key:value},label);
const toggle=(label,checked,change,disabled=false)=>el("label",{className:"st-check"},el("input",{type:"checkbox",disabled,checked,onChange:e=>change(e.target.checked)}),label);
const searchBox=(value,set,label)=>el("label",{className:"st-search"},icon("search",16),el("input",{type:"search",value,placeholder:label,"aria-label":label,onChange:e=>set(e.target.value)}));
const linkTo=(doc,element)=>"#/library/documents/"+doc.id+(element!=null?"?element="+encodeURIComponent(element):"");
const keyOf=doc=>doc.id+"@"+(doc.updated_at||doc.annotationV1||"");
const stable=[];
function ReadingProgress({done=0,total=0,t,format}) {
  const ratio=total?done/total:0;
  const label=total?t("Reading documents","Načítavanie dokumentov"):t("Opening the library","Otváranie knižnice");
  return el("div",{className:"st-panel st-loading",role:"status"},
    el("div",{className:"st-activity","aria-hidden":true},[1,2,3,4,5].map(i=>el("i",{key:i}))),
    el("div",{className:"st-progress"},
      el("div",null,el("strong",null,label),!!total&&el("span",null,format(done)+" / "+format(total))),
      el("div",{className:"st-track",role:"progressbar","aria-label":label,"aria-valuemin":0,
        "aria-valuemax":total||100,"aria-valuenow":total?done:undefined},
        el("i",{style:total?{width:ratio*100+"%"}:undefined}))));
}

function useReadings(docs,revision) {
  const cache=useRef(new Map());
  const [results,set]=useState(null);
  // A change to a label or display language must not cancel an in-flight page.
  const key=JSON.stringify([revision,...docs.map(keyOf)]);
  useEffect(()=>{
    const controller=new AbortController(), {signal}=controller;
    const queue=docs.filter(doc=>!cache.current.has(keyOf(doc)));
    const failed=new Set();
    let finished=docs.length-queue.length;
    function report(){
      if (!signal.aborted) set({key,failed:new Set(failed),done:finished});
    }
    async function worker(){
      while (queue.length&&!signal.aborted) {
        const doc=queue.shift();
        try {
          const data=await readDocument(doc,AbortSignal.any([signal,AbortSignal.timeout(30000)]),workspaceReadings);
          if (!signal.aborted) cache.current.set(keyOf(doc),data);
        } catch { if (!signal.aborted) failed.add(doc.id); }
        finished++;
        report();
      }
    }
    report();
    for (let n=0,limit=Math.min(6,queue.length);n<limit;n++) worker();
    return ()=>controller.abort();
  },[key]);
  const done=results?.key===key?results.done:0;
  const inputs=useMemo(()=>docs.length&&done===docs.length?
    docs.filter(doc=>!results.failed.has(doc.id)).map(doc=>({doc,data:cache.current.get(keyOf(doc))})):stable,[docs,done,results]);
  return {inputs,done,failed:done===docs.length&&docs.length?docs.filter(d=>results.failed.has(d.id)):[]};
}

function Dialog({t,title,close,children}) {
  const ref=useRef();
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{dialog.close();document.body.style.overflow=previous};
  },[]);
  return el("dialog",{className:"st-dialog",ref,"aria-labelledby":"st-dialog-title",onCancel:e=>{e.preventDefault();close()},onClick:e=>{if(e.target===ref.current)close()}},
    el("div",null,el("header",null,el("h2",{id:"st-dialog-title"},title),
      button(null,close,"close",{className:"st-square","aria-label":t("Close","Zavrieť")})),children));
}

function Method({t,close}) {
  const sections=[
    [t("One box, one occurrence","Jeden rámček, jeden výskyt"),t("Each annotated element contributes its full reading, including spaces, accents and punctuation. For example, “Rex Teador” is one phrase, “bla” is one 3-gram and “123” is one number. Unboxed lines, notes and catalog descriptions are excluded.","Každý označený prvok prispieva celým prepisom vrátane medzier, diakritiky a interpunkcie. „Rex Teador“ je jedna fráza, „bla“ je jeden 3-gram a „123“ je jedno číslo. Riadky bez rámčeka, poznámky a katalógové opisy sa nezapočítavajú.")],
    [t("Document filters","Filtre dokumentov"),t("A document can match any selected tag. Document type and individual selection narrow that set. Key sections follow the annotated section, regardless of how the element is written. When both document types are selected, the section filter applies only to keys.","Stačí, aby dokument mal jeden z vybraných štítkov. Typ dokumentu a vlastný výber zúžia túto množinu. Sekcia vychádza z anotácie bez ohľadu na zápis prvku. Pri oboch typoch dokumentov sa filter sekcií vzťahuje iba na kľúče.")],
    [t("Layers and types","Vrstvy a typy"),t("Ciphertext includes nulls, which can be letters, numbers or symbols. To see the nulls in a key, choose the Nulls section and the Ciphertext layer. Other includes headings, metadata and elements without an assigned role.","Šifrovaný text zahŕňa aj nulové prvky, ktorými môžu byť písmená, čísla alebo symboly. V kľúči vyberte sekciu Nulové prvky a vrstvu Šifrovaný text. Ostatné zahŕňajú nadpisy, metadáta a prvky bez priradenej roly.")],
    [t("Elements and distinct values","Prvky a rôzne hodnoty"),t("The Elements column counts every matching box. The Distinct column counts each value once per document. Three boxes reading “b” give three elements and one distinct value. Select a count to see the boxes. Flagged boxes also belong to a type.","Stĺpec Prvky počíta každý zodpovedajúci rámček. Stĺpec Rôzne počíta každú hodnotu raz v dokumente. Tri rámčeky s prepisom „b“ sú tri prvky a jedna hodnota. Výberom počtu zobrazíte rámčeky. Aj neisté prvky majú svoj typ.")],
    [t("Length and spelling","Dĺžka a pravopis"),t("Letters stand alone. An n-gram contains exactly n letters, including raised letters. Accents stay with their letter. Numbers keep leading zeros. Readings with internal spaces are phrases. Mixed includes combinations of text and punctuation, alternatives and other tokens. Unless case sensitivity is on, we group case variants and show the first spelling.","Písmeno je samostatný prvok. N-gram obsahuje presne n písmen vrátane horných indexov. Diakritika patrí k písmenu. Čísla si zachovávajú úvodné nuly. Prepisy s vnútornými medzerami sú frázy. Zmiešané prvky zahŕňajú kombinácie textu a interpunkcie, varianty a iné tokeny. Ak nerozlišujete veľkosť písmen, zoskupíme varianty a zobrazíme prvý zápis.")],
    [t("Symbols","Symboly"),t("Choose Symbols to group marks by their assigned class and include standalone signs. When a box also has a reading that matches your selected types, the reading takes priority. Each box counts once, even with All selected.","Výberom možnosti Symboly zoskupíte znaky podľa priradenej triedy a zahrniete aj samostatné znaky. Ak má rámček aj prepis zodpovedajúci vybraným typom, prednosť má prepis. Každý rámček sa počíta iba raz aj pri výbere Všetky.")],
    [t("Results and exports","Výsledky a export"),t("Flagged elements have uncertain readings. Shares use all occurrences after filtering, before searching. Search narrows the rows and CSV exports include every matching row across pages. Expand a row to see original spellings and open individual locations.","Označené prvky majú neistý prepis. Podiel sa počíta zo všetkých výskytov po filtrovaní pred vyhľadaním. Vyhľadávanie zúži výber riadkov a oba exporty CSV zahŕňajú všetky zodpovedajúce riadky zo všetkých strán. Rozbalením riadka zobrazíte pôvodné zápisy a odkazy na jednotlivé miesta.")],
    [t("Documents","Dokumenty"),t("Each selected document counts once. #tranchedino contains manuscript pages and #examples contains generated letters. Structure totals cover complete documents regardless of element filters. A mapped pair counts once even with alternatives. A dash means the average is undefined.","Každý vybraný dokument počítame raz. #tranchedino obsahuje rukopisy a #examples generované listy. Štruktúra zahŕňa celé dokumenty bez ohľadu na filtre prvkov. Priradený pár sa počíta raz aj pri viacerých alternatívach. Pomlčka označuje nedefinovaný priemer.")]
  ];
  return el(Dialog,{title:t("How counts work","Ako počítame"),t,close},el("div",{className:"st-method"},sections.map(([title,text])=>el("section",{key:title},el("h3",null,title),el("p",null,text)))));
}

function Picker({docs,selected,apply,t,close,format}) {
  const [query,find]=useState(""), [chosen,select]=useState(()=>new Set(selected.map(d=>d.id)));
  const matches=docs.filter(d=>[d.name,d.id,d.metadata?.folio,d.archive,...d.labels.map(l=>"#"+l)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function choose(items,add) {
    const next=new Set(chosen);
    for(const d of items) if(add) next.add(d.id); else next.delete(d.id);
    select(next);
  }
  return el(Dialog,{title:t("Choose documents","Vybrať dokumenty"),t,close},
    searchBox(query,find,t("Find by title, folio or tag","Hľadať podľa názvu, fólia alebo štítku")),
    el("div",{className:"st-pick-actions"},
      button(t("Select results","Vybrať výsledky")+" ("+format(matches.length)+")",()=>choose(matches,true),null,{disabled:!matches.length}),
      button(t("Only results","Len výsledky"),()=>select(new Set(matches.map(d=>d.id))),null,{disabled:!matches.length}),
      button(t("Clear all","Zrušiť výber"),()=>select(new Set()))),
    el("div",{className:"st-list"},matches.map(doc=>el("label",{key:doc.id},
      el("input",{type:"checkbox",checked:chosen.has(doc.id),onChange:e=>choose([doc],e.target.checked)}),
      el("span",null,el("strong",null,doc.name),doc.metadata?.folio&&" · "+doc.metadata.folio,
        el("small",null,[...doc.labels.map(l=>"#"+l),doc.workspace&&doc.archive].filter(Boolean).join("  "))))),
      !matches.length&&el("p",null,t("No documents match.","Žiadne zodpovedajúce dokumenty."))),
    el("footer",null,el("strong",{"aria-live":"polite"},format(chosen.size)+" / "+format(docs.length)+" "+t("selected","vybraných")),
      button(t("Apply selection","Použiť výber"),()=>apply(chosen.size===docs.length?{}:{ids:chosen}),null,{className:"button button-primary",disabled:!chosen.size})));
}

function Crop({hit}) {
  const ref=useRef(null);
  useEffect(()=>{
    if (ref.current) return observeCrop(ref.current,hit);
  },[hit.row,hit.image]);
  if (!hit.row.crop&&!(hit.row.box&&hit.image)) return null;
  return el("canvas",{className:"st-crop",ref,width:1,height:1,"aria-hidden":true});
}

function download(rows,kind) {
  const blob=new Blob([toCSV(rows)],{type:"text/csv;charset=utf-8"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download="hcmp-"+kind+".csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
// With all rows visible, expanding a source list should only redraw the two
// rows whose disclosure state changes.
const Rank=React.memo(function Rank({item,shape,active,expand,title,form,share,max,format,language,sources}) {
  return el("tr",{className:"st-frequency",onClick:()=>expand(active?null:item.id),"data-expanded":active},
    el("th",{scope:"row"},el("button",{type:"button","aria-expanded":active,"aria-label":title+" · "+sources},
      el(Crop,{hit:item.sample}),
      el("span",{"data-type":form},title,shape&&el("small",null,shape.title[language])))),
    el("td",{className:"st-form"},form),
    el("td",null,el("div",{className:"st-bar"},el("span",{"aria-hidden":true},el("i",{style:{width:(item.count/max*100)+"%"}})),el("b",null,format(item.count)))),
    el("td",null,share),el("td",null,format(item.documents.size)),el("td",null,icon(active?"down":"next",16)));
});

function Frequencies({t,format,locale,stats,classes,language,names,labels,sectionNames,settings,restore,resize}) {
  const {kind,perPage}=settings,documents=kind==="docs";
  const [query,find]=useState(restore?.query||""), [sort,order]=useState(restore?.sort||(documents?"elements":"count"));
  const [expanded,expand]=useState(restore?.expanded??null), [index,show]=useState(restore?.page||0);
  const list=useRef(null);
  const previous=useRef(stats);
  useEffect(()=>{
    if (previous.current===stats) return;
    previous.current=stats;
    show(0);
    expand(null);
  },[stats]);
  useEffect(()=>{
    if (!restore || !list.current) return;
    const node=list.current;
    const frame=requestAnimationFrame(()=>{
      const panel=node.querySelector(".st-sources ul,.st-gallery");
      if (panel) panel.scrollTop=restore.offset;
      node.querySelector('[data-expanded="true"]')?.scrollIntoView({block:"center",behavior:"instant"});
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const types={missing:t("Missing reading","Chýbajúci prepis"),unclassified:t("Unclassified sign","Nezaradený znak"),
    token:t("Token","Token"),symbol:t("Symbol","Symbol"),variants:t("Alternatives","Varianty")};
  const title=item=>item.value||types[item.type];
  const formName=item=>types[item.type]||(item.form==="grams"?item.length+"-gram":
    {letters:t("Letter","Písmeno"),phrases:t("Phrase","Fráza"),numbers:t("Number","Číslo"),symbols:types.symbol,mixed:labels.mixed}[item.form]);
  function remember() {
    const statsReturn={...settings,query,sort,expanded,page,offset:list.current?.querySelector(".st-sources ul,.st-gallery")?.scrollTop||0};
    history.replaceState({...history.state,statsReturn},"");
  }
  const total=stats.totals.elements;
  const measures=["elements","distinct",...forms,"flagged"];
  const columns=documents?[t("Document","Dokument"),...measures.map(key=>labels[key])]:
    [t("Element","Prvok"),t("Type","Typ"),t("Count","Počet"),t("Share","Podiel"),t("Documents","Dokumenty")];
  const collator=useMemo(()=>new Intl.Collator(locale,{numeric:true}),[locale]);
  const percentage=useMemo(()=>new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:2}),[locale]);
  const pct=n=>n/total<.00005?"<"+percentage.format(.0001):percentage.format(n/total);
  const shapeOf=item=>item.type==="symbol"&&classes.get(item.value);
  const measure=(item,key)=>key==="distinct"?item.distinct:item.counts[key];
  const rank=item=>sort==="name"?0:sort==="docs"?item.documents.size:documents?measure(item,sort):item.count;
  const entries=useMemo(()=>{
    const source=documents?stats.byDocument.filter(d=>d.counts.elements).map(d=>({...d,value:d.doc.name})):[...stats.frequencies.values()];
    const normalize=s=>(settings.exact?s:s.toLowerCase()).normalize("NFC");
    const q=normalize(query.trim());
    const full=item=>q&&normalize(title(item))===q?1:0;
    return source.filter(item=>!q||[title(item),types[item.type],shapeOf(item)?.title?.[language],item.doc?.id,...item.doc?.labels||[]]
      .some(value=>value&&normalize(value).includes(q)))
      .sort((a,b)=>full(b)-full(a)||rank(b)-rank(a)||collator.compare(title(a),title(b)));
  },[query,sort,stats,language,classes,settings.exact]);
  const max=documents?1:entries.reduce((n,x)=>Math.max(n,x.count),1);
  const limit=perPage||Math.max(1,entries.length), last=Math.max(0,Math.ceil(entries.length/limit)-1), page=Math.min(index,last);
  const shown=entries.slice(page*limit,(page+1)*limit);
  const structureFields={elements:t("All elements","Všetky prvky"),sections:t("Sections","Sekcie"),entries:t("Entries","Záznamy"),
    pairs:t("Mapped pairs","Priradené páry"),lines:t("Lines","Riadky"),tokens:t("Tokens","Tokeny")};
  const report=()=>download([documents?[...columns,...Object.values(structureFields),t("Tags","Štítky"),"ID"]:columns,...entries.map(item=>documents?
    [item.value,...measures.map(key=>measure(item,key)),...Object.keys(structureFields).map(k=>item.structure[k]),item.doc.labels.join(", "),item.doc.id]:
    [title(item),formName(item),item.count,Number((item.count/total*100).toFixed(6))+"%",item.documents.size])],kind);
  function exportHits(){
    const rows=[[columns[0],columns[1],t("Total","Spolu"),t("Document","Dokument"),"ID",t("Count in document","Počet v dokumente"),
      t("Text layer","Vrstva textu"),t("Key section","Sekcia kľúča"),t("Reading","Prepis"),t("Symbol","Symbol"),t("Element ID","ID prvku")]];
    for (const item of entries) for (const {doc,count,hits} of item.documents.values())
      for (const {layer,row} of hits) rows.push([title(item),formName(item),item.count,doc.name,doc.id,count,names[layer],sectionNames[row.section],row.value,row.symbol,row.id]);
    download(rows,kind+"-occurrences");
  }
  function location(doc,hit,count=1) {
    const {row,layer}=hit;
    const id=row.id?.match?.(/_refined_element_(\d+)$/)?.[1];
    const position="#"+(Number(id)||row.number);
    const text=[row.value||types[row.type],row.symbol!==row.value&&row.symbol].filter(Boolean).join(" · ");
    const detail=[position,names[layer],sectionNames[row.section]].filter(Boolean).join(" · ");
    const context=doc.name+" · "+text+" · "+detail;
    return el(Link,{key:row.id,href:linkTo(doc,row.id),className:"st-hit",onClick:remember,
      "aria-label":context,title:context},el(Crop,{hit}),el("span",null,
        el("strong",null,text,count>1&&" × "+format(count)),el("small",null,detail)),icon("jump",14));
  }
  function gallery(item,key) {
    const {doc,hits,unique,counts,distinct}=item;
    const chosen=key==="distinct"?unique:hits.filter(hit=>
      key==="elements"||hit.form===key||key==="flagged"&&hit.row.flagged).map(hit=>({hit,count:1}));
    return el("tr",{className:"st-detail",key},el("td",{colSpan:columns.length},
      el("div",{className:"st-open"},
        el("div",{className:"st-gallery-heading"},
          el("strong",null,labels[key]+" · "+format(chosen.length)),
          el("span",null,labels.elements+" "+format(counts.elements)+"  /  "+labels.distinct+" "+format(distinct)+"  /  "+
            t("Repeats","Opakovania")+" "+format(counts.elements-distinct)),
          button(null,()=>expand(null),"close",{className:"st-square","aria-label":t("Close entries","Zavrieť prvky")})),
        el("div",{className:"st-gallery"},chosen.map(({hit,count})=>location(doc,hit,count))))));
  }
  function docRow(item) {
    const {doc}=item,preview=doc.preview||item.image;
    const active=expanded?.doc===doc.id?expanded.key:null;
    return el(Fragment,{key:doc.id},
      el("tr",{className:"st-document","data-expanded":!!active},
        el("th",{scope:"row"},el(Link,{className:"st-doc-link",href:linkTo(doc),onClick:remember},
          preview&&el("img",{src:preview,alt:"",loading:"lazy",decoding:"async"}),
          el("span",null,el("span",{className:"text-link"},item.value),
            el("small",{className:"st-meta"},doc.labels.map(l=>"#"+l).join("  "))))),
        measures.map(key=>{
          const count=measure(item,key);
          return el("td",{key,"data-label":labels[key]},
            count?el("button",{type:"button",className:"st-count","aria-expanded":key===active,
              "aria-label":item.value+" · "+labels[key]+" · "+format(count),
              onClick:()=>expand(active===key?null:{doc:doc.id,key})},format(count)):el("span",null,"0"));
        })),
      active&&gallery(item,active));
  }
  function frequency(item) {
    const active=item.id===expanded;
    const shape=shapeOf(item);
    const sources=t("Source documents","Zdrojové dokumenty");
    return el(Fragment,{key:item.id},
      el(Rank,{item,shape,active,expand,title:title(item),form:formName(item),share:pct(item.count),max,format,language,sources}),
      active&&el("tr",{className:"st-sources"},el("td",{colSpan:6},
        el("div",{className:"st-open"},el("strong",null,sources+" · "+format(item.documents.size)),
          shape&&el(Link,{className:"text-link",href:"#/library/symbols/"+shape.id,onClick:remember},t("View symbol ↗","Zobraziť symbol ↗")),
          el("ul",null,[...item.documents.values()].sort((a,b)=>b.count-a.count).map(sourceRow))))));
  }
  function sourceRow({doc,count,element,hits}){
    return el("li",{key:doc.id},
      el("div",null,el(Link,{className:"text-link",href:linkTo(doc,element),onClick:remember},doc.name," ",icon("jump",13)),
        el("b",null,"× "+format(count))),
      el("div",{className:"st-locations"},hits.map(hit=>location(doc,hit))));
  }
  function go(next) {
    expand(null);
    show(next);
    list.current?.closest(".st-results")?.scrollIntoView({block:"start"});
  }
  return el(Fragment,null,
    el("div",{className:"st-filters"},
      searchBox(query,x=>{find(x);show(0);expand(null)},documents?t("Search documents","Hľadať dokumenty"):t("Search elements","Hľadať prvky")),
      el("select",{value:sort,"aria-label":t("Sort by","Zoradiť podľa"),onChange:e=>{order(e.target.value);show(0);expand(null)}},
        documents?measures.map(k=>option(k,labels[k]+" ↓")):
          [option("count",t("Most frequent","Najčastejšie")),option("docs",t("Most documents","Najviac dokumentov"))],
        option("name",t("Alphabetical","Abecedne"))),
      el("label",{className:"st-limit"},t("Rows","Riadky"),el("select",{value:perPage,"aria-label":t("Rows per page","Riadkov na stranu"),
        onChange:e=>{resize(Number(e.target.value));show(0);expand(null)}},
        [25,50,100,250,500].map(n=>option(n,format(n))),option(0,t("All","Všetky")))),
      button(t("Export CSV","Exportovať CSV"),report,"export",{disabled:!entries.length}),
      !documents&&button(t("Occurrences CSV","Výskyty CSV"),exportHits,"export",{disabled:!entries.length})),
    documents&&el("p",{className:"st-hint"},t("Select a count to see its crops. Three boxes reading “b” count as 3 elements and 1 distinct value.",
      "Výberom počtu zobrazíte výrezy. Tri rámčeky s prepisom „b“ sa počítajú ako 3 prvky a 1 rôzna hodnota.")),
    entries.length?el(Fragment,null,el("div",{className:"st-scroll"},el("table",{ref:list,className:documents?"st-docs":"st-ranks"},
      el("thead",null,el("tr",null,columns.map((col,i)=>el("th",{scope:"col",key:i},
        !documents&&i===4?el("abbr",{title:col,"aria-label":col,"data-short":t("Docs","Dok.")},col):col)),
        !documents&&el("th",{"aria-label":t("Details","Podrobnosti")}))),
      el("tbody",null,shown.map(documents?docRow:frequency)))),
      el("div",{className:"st-pagination"},el("span",null,format(page*limit+1)+"–"+format(page*limit+shown.length)+" / "+format(entries.length)),
        last>0&&el(Fragment,null,
          el("select",{"aria-label":t("Jump to page","Prejsť na stranu"),value:page,onChange:e=>go(Number(e.target.value))},
            Array.from({length:last+1},(_,i)=>option(i,t("Page ","Strana ")+format(i+1)))),
          button(t("Previous","Späť"),()=>go(page-1),"prev",{disabled:!page}),
          button(t("Next","Ďalej"),()=>go(page+1),"next",{disabled:page===last})),
        !last&&entries.length>25&&button(t("Back to top","Späť hore"),()=>go(0)))):
      el("p",{className:"st-empty"},query?t("No results for this search.","Žiadne výsledky vyhľadávania."):t("No elements match these filters.","Týmto filtrom nezodpovedajú žiadne prvky.")));
}

function Overview({stats,names,labels,roles,t,format,locale}) {
  const decimals=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
  const avg=value=>value===null?"—":decimals.format(value);
  const k=stats.keys,m=stats.messages;
  const groups=[];
  if (k.documents) groups.push([t("Nomenclator keys","Nomenklátorové kľúče"),k.documents,[
    [t("Sections","Sekcie"),k.sections],[t("Entries","Záznamy"),k.entries],
    [t("Mapped pairs","Priradené páry"),k.pairs],[t("Elements","Prvky"),k.elements],
    [t("Pairs / document","Páry na dokument"),mean(k.pairs,k.documents)]
  ]]);
  if (m.documents) groups.push([t("Encrypted letters","Šifrované listy"),m.documents,[
    [t("Lines","Riadky"),m.lines],[t("Tokens","Tokeny"),m.tokens],
    [t("Elements","Prvky"),m.elements],[t("Lines / message","Riadky na správu"),mean(m.lines,m.documents)],
    [t("Tokens / line","Tokeny na riadok"),mean(m.tokens,m.lines)]
  ]]);
  const columns=[t("Text layer","Vrstva textu"),labels.elements,...forms.map(k=>labels[k])];
  const rows=(roles.length===1?roles:[...layerKeys.filter(k=>!roles.length||roles.includes(k)),"all"]).map(key=>{
    const a=key==="all"?stats.totals:stats.layers[key];
    return [names[key],a.elements,...forms.map(k=>a[k])];
  });
  const report=()=>download([columns,...rows,[],
    [t("Document type","Typ dokumentu"),t("Measure","Ukazovateľ"),t("Value","Hodnota")],
    ...groups.flatMap(([label,count,items])=>[[label,t("Documents","Dokumenty"),count],...items.map(([name,value])=>[label,name,value])])],"overview");
  return el("details",{className:"st-overview st-panel"},
    el("summary",null,icon("chart"),el("strong",null,t("Overview","Prehľad")),
      !!k.documents&&el("span",null,t("Cipher keys","Šifrovacie kľúče")+" · "+format(k.documents)),
      !!m.documents&&el("span",null,t("Encrypted letters","Šifrované listy")+" · "+format(m.documents)),icon("down")),
    el("div",{className:"st-layers"},
      el("div",{className:"st-heading"},
        el("h2",null,t("Elements by layer","Prvky podľa vrstvy")),
        button(t("Export CSV","Exportovať CSV"),report,"export")),
      el("div",{className:"st-scroll"},el("table",null,
        el("thead",null,el("tr",null,columns.map((col,i)=>el("th",{key:i,scope:"col"},col)))),
        el("tbody",null,rows.map(([name,...values])=>el("tr",{key:name},
          el("th",{scope:"row"},name),
          values.map((value,i)=>el("td",{key:i,"data-label":columns[i+1]},format(value))))))))),
    el("section",{className:"st-structure","aria-label":t("Document structure","Štruktúra dokumentov")},
      el("p",null,t("Structure of the selected documents, before element filters","Štruktúra vybraných dokumentov pred filtrovaním prvkov")),
      groups.map(([title,count,items])=>el("div",{className:"st-panel",key:title},
        el("h3",null,title,el("span",null,format(count))),
        el("dl",null,items.map(([name,value])=>el("div",{key:name},
          el("dt",null,name),el("dd",null,avg(value)))))))));
}

// An empty selection means unrestricted. A first click isolates a category,
// subsequent clicks add or remove categories, and All clears the group.
function Choices({title,keys,labels,values,change,t,exclusive,keepAll,all}) {
  function choose(key) {
    const next=values.includes(key)?values.filter(k=>k!==key):exclusive?[key]:[...values,key];
    change(!keepAll&&next.length===keys.length?[]:next);
  }
  return el("div",{className:"st-choices",role:"group","aria-label":title},
    el("span",null,title),
    el("div",null,button(all||t("All","Všetky"),()=>change([]),null,{className:"st-chip","aria-pressed":!values.length}),
      keys.map(key=>button(labels[key],()=>choose(key),values.includes(key)?"check":null,
        {key,className:"st-chip","aria-pressed":values.includes(key)}))));
}

function Analysis({inputs,classes,t,locale,format,language,storageKey}) {
  const snapshot=useRef(history.state?.statsReturn);
  const saved=snapshot.current?.storageKey===storageKey&&snapshot.current.filters?snapshot.current:null;
  const [kind,pick]=useState(saved?.kind||"elements"),[perPage,resize]=useState(saved?.perPage??25);
  const defaults={roles:[],sections:[],selected:[],exact:false,omit:false,gramLength:0,digitLength:0};
  const [filters,setFilters]=useState({...defaults,...saved?.filters});
  const {roles,sections,selected,exact,omit,gramLength,digitLength}=filters;
  const change=patch=>setFilters({...filters,...patch});
  useEffect(()=>{if(inputs.length) snapshot.current=null},[inputs]);
  const stats=useMemo(()=>summarize(inputs,filters),[inputs,filters]);
  if (!inputs.length) return null;
  const {frequencies,totals}=stats;
  const labels={elements:t("Elements","Prvky"),distinct:t("Distinct","Rôzne"),letters:t("Letters","Písmená"),grams:t("N-grams","N-gramy"),
    phrases:t("Phrases","Frázy"),numbers:t("Numbers","Čísla"),symbols:t("Symbols","Symboly"),mixed:t("Mixed","Zmiešané"),
    missing:t("Missing","Chýbajúce"),flagged:t("Flagged","Neisté")};
  const names={all:t("Total","Spolu"),plain:t("Plaintext","Otvorený text"),signs:t("Ciphertext","Šifrovaný text"),other:t("Other","Ostatné")};
  const sectionNames={alphabet:labels.letters,ngrams:labels.grams,nulls:t("Nulls","Nulové prvky"),codebooks:t("Codebooks","Nomenklátory"),
    expressions:t("Expressions","Výrazy"),metadata:t("Metadata","Metadáta"),references:t("References","Odkazy"),other:names.other};
  const modes={elements:[t("Frequencies","Frekvencie"),"list"],docs:[t("By document","Podľa dokumentu"),"docs"]};
  function lengths(form,field,label) {
    if (!selected.includes(form)) return null;
    const sizes=new Set(stats.lengths[form]);
    if (filters[field]) sizes.add(filters[field]);
    return el("label",{className:"st-length"},label,
      el("select",{value:filters[field],onChange:e=>change({[field]:Number(e.target.value)})},
        option(0,t("Any","Ľubovoľná")),[...sizes].sort((a,b)=>a-b).map(n=>option(n,format(n)))));
  }
  const matches=stats.byDocument.filter(item=>item.counts.elements).length;
  const plural=(n,one,few,many)=>n===1?one:n>=2&&n<=4?few:many;
  const summary=[
    [totals.elements,t(totals.elements===1?"occurrence":"occurrences",plural(totals.elements,"výskyt","výskyty","výskytov"))],
    [frequencies.size,t("distinct",plural(frequencies.size,"rôzny prvok","rôzne prvky","rôznych"))],
    [matches,t(matches===1?"document":"documents",plural(matches,"dokument","dokumenty","dokumentov"))]
  ];
  return el(Fragment,null,
    el("section",{className:"st-panel st-refine","aria-label":t("Element filters","Filtre prvkov")},
      !!stats.keys.documents&&el(Choices,{title:t("Key sections","Sekcie kľúča"),keys:sectionKeys,labels:sectionNames,
        values:sections,change:sections=>change({sections}),t}),
      !!stats.keys.documents&&!!sections.length&&!!stats.messages.documents&&el("p",{className:"st-section-note"},
        t("Sections filter only the keys. Encrypted letters are still included.","Sekcie filtrujú iba kľúče. Šifrované listy sú stále zahrnuté.")),
      el(Choices,{title:t("Text layers","Vrstvy textu"),keys:layerKeys,labels:names,values:roles,change:roles=>change({roles}),t}),
      el(Choices,{title:t("Element types","Typy prvkov"),keys:forms,labels,values:selected,t,
        change:selected=>change({selected,gramLength:selected.includes("grams")?gramLength:0,digitLength:selected.includes("numbers")?digitLength:0})}),
      el("div",{className:"st-options"},
        lengths("grams","gramLength",t("N-gram length","Dĺžka n-gramu")),
        lengths("numbers","digitLength",t("Number of digits","Počet číslic")),
        toggle(t("Case sensitive","Rozlišovať veľkosť písmen"),exact,exact=>change({exact})),
        toggle(t("Exclude flagged","Vynechať neisté")+" ("+format(stats.flagged)+")",omit,omit=>change({omit})),
        (!!roles.length||!!sections.length||!!selected.length||exact||omit)&&button(t("Reset filters","Zrušiť filtre"),()=>setFilters(defaults),null,{className:"text-link"}))),
    el(Overview,{stats,names,labels,roles,t,format,locale}),
    el("section",{className:"st-panel st-results"},
      el("div",{className:"st-result-head"},
        el("div",{className:"st-modes",role:"group","aria-label":t("View","Zobrazenie")},
          Object.entries(modes).map(([id,[label,symbol]])=>button(label,()=>pick(id),symbol,
            {key:id,className:"st-mode","aria-pressed":kind===id}))),
        el("div",{className:"st-summary",role:"status"},summary.map(([n,label])=>
          el("span",{key:label},el("strong",null,format(n))," ",label)))),
        el(Frequencies,{key:kind,stats,classes,language,t,format,locale,names,labels,sectionNames,resize,restore:saved,
          settings:{storageKey,kind,filters,perPage}})));
}

function initialScope(search,storageKey) {
  const params=new URLSearchParams(search);
  const kind=["keys","letters"].includes(params.get("type"))?params.get("type"):"";
  if (params.has("selection")) {
    const saved=history.state?.librarySelection;
    if (saved?.key!==storageKey) return {kind,ids:new Set(),tags:[]};
    return {kind,tags:saved.tags||(saved.tag?[saved.tag]:[]),ids:saved.ids?new Set(saved.ids):undefined};
  }
  const ids=params.getAll("document");
  return {kind,tags:uniqueTags(params.getAll("tag")),ids:ids.length?new Set(ids):undefined};
}
export default function Statistics({catalog,account,language,search}) {
  const sk=language==="sk",locale=sk?"sk-SK":"en-GB";
  const t=(en,slovak)=>sk?slovak:en;
  const format=useMemo(()=>new Intl.NumberFormat(locale).format,[locale]);
  const storageKey=tagKey(account.user?.id);
  const [changes,update]=useState(()=>loadTags(storageKey));
  const [scope,setScope]=useState(()=>initialScope(search,storageKey));
  useEffect(()=>setScope(initialScope(search,storageKey)),[search,storageKey]);
  useEffect(()=>watchTags(storageKey,update),[storageKey]);
  const [dialog,open]=useState(null), [revision,retry]=useState(0);
  const workspace=useDocuments({enabled:!account.loading,symbols:false,userId:account.user?.id,required:Infinity,filterDocument:()=>true});
  const ready=!!catalog&&!account.loading&&workspace.complete;
  const workspaceKey=JSON.stringify(workspace.rows.map(keyOf));
  const docs=useMemo(()=>[...(catalog?.documents||[]),...workspace.rows.map(d=>({...d,workspace:true}))].map(doc=>({
    ...doc,name:doc.title?.[language]||doc.title?.en||doc.title||doc.id,labels:tagsOf(doc,changes)
  })),[catalog,language,changes,workspaceKey]);
  const classes=useMemo(()=>new Map([...(catalog?.symbols||[]).map(s=>[s.code,s]),...(catalog?.legacy?.symbols||[]).map(s=>[s.id,s])]),[catalog]);
  const tags=useMemo(()=>{
    const counts=new Map();
    for (const doc of docs) for (const tag of doc.labels) counts.set(tag,1+(counts.get(tag)||0));
    return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],locale));
  },[docs,locale]);
  const available=useMemo(()=>selectDocuments(docs,{kind:scope.kind,tags:scope.tags}),[docs,scope]);
  const selected=useMemo(()=>scope.ids?selectDocuments(available,{ids:scope.ids}):available,[available,scope]);
  const {inputs,done,failed}=useReadings(catalog?selected:stable,revision);
  const completed=ready&&done===selected.length;
  const close=()=>open(null);
  function apply(patch) {
    close();
    const next={...scope,...patch};
    // Public tags and short public selections can be shared. Private labels
    // and identifiers belong only to this browser history entry.
    const params=new URLSearchParams();
    if (next.kind) params.set("type",next.kind);
    const ids=next.ids?[...next.ids]:undefined;
    const shared=next.tags.every(tag=>catalog.documents.some(d=>d.tags?.includes(tag)))&&
      (!ids||ids.length>0&&ids.length<=8&&ids.every(id=>catalog.documents.some(d=>d.id===id)));
    let saved;
    if (shared) {
      for (const tag of next.tags) params.append("tag",tag);
      for (const id of ids||[]) params.append("document",id);
    } else {
      params.set("selection","local");
      saved={key:storageKey,tags:next.tags,ids};
    }
    history.replaceState({...history.state,librarySelection:saved,statsReturn:undefined},"");
    setScope(next);
    navigate("#/library/statistics"+(params.size?"?"+params:""),{replace:true});
  }
  const opts={t,format,language,locale,close};
  const subset=scope.ids&&selected.length===1?selected[0].name:format(selected.length)+" / "+format(docs.length)+" "+t("documents","dokumentov");
  const pending=el(ReadingProgress,{t,format,done,total:selected.length});
  return el("article",{className:"site-wrap workspace enter st-page"},
    el("header",{className:"st-banner library-feature"},
      el("div",null,el(Link,{className:"text-link",href:"#/library/documents"},t("← Documents","← Dokumenty")),
        el("h1",null,t("Statistics","Štatistiky")),
        el("p",null,t("Combine layers and types to count whole elements. Expand a row to find each occurrence on the scan.","Kombinujte vrstvy a typy celých prvkov. Rozbaľte riadok a nájdite každý výskyt na snímke."))),
      button(t("How counts work","Ako počítame"),()=>open("method"),"info")),
    catalog===null?el("div",{role:"alert",className:"st-warning"},t("Could not load the library.","Knižnicu sa nepodarilo načítať."),button(t("Reload","Obnoviť"),()=>window.location.reload())):
    !catalog?pending:
    el(Fragment,null,
      el("section",{className:"st-panel st-scope"},
        el(Choices,{title:t("Document type","Typ dokumentu"),keys:["keys","letters"],
          labels:{keys:t("Cipher keys","Šifrovacie kľúče"),letters:t("Encrypted letters","Šifrované listy")},
          values:scope.kind?[scope.kind]:[],change:values=>apply({kind:values[0]||""}),exclusive:true,all:t("Both","Oba"),t}),
        el("div",{className:"st-coverage"},
          el("span",null,subset),
          button(t("Choose documents","Vybrať dokumenty"),()=>open("pick"),"docs",{disabled:!ready||!available.length}),
          !!scope.ids&&button(t("Clear selection","Zrušiť výber"),()=>apply({ids:undefined}),"close",{className:"text-link"})),
        !!tags.length&&el(Choices,{title:t("Tags","Štítky"),keys:tags.map(([tag])=>tag),
          labels:Object.fromEntries(tags.map(([tag,count])=>[tag,"#"+tag+" · "+format(count)])),
          values:scope.tags,change:tags=>apply({tags}),keepAll:true,t})),
      workspace.failed&&el("div",{className:"st-warning",role:"alert"},t("Contributed documents could not be listed. Showing the catalog only.","Príspevky sa nepodarilo načítať. Zobrazuje sa len katalóg."),button(t("Retry","Skúsiť znova"),workspace.retry)),
      catalog.offlineReview&&el("p",{className:"st-warning",role:"alert"},t("Published corrections are unavailable. Using the archived release.","Zverejnené opravy sú nedostupné. Používame archivovanú verziu.")),
      ready&&scope.ids&&docs.filter(d=>scope.ids.has(d.id)).length<scope.ids.size&&el("p",{role:"alert",className:"st-warning"},t("Some requested documents are unavailable.","Niektoré požadované dokumenty sú nedostupné.")),
      !!failed.length&&el("div",{className:"st-warning",role:"alert"},
        el("span",null,t("Incomplete results. Unavailable documents","Neúplné výsledky. Nedostupné dokumenty")+" · "+failed.map(d=>d.name).join(", ")),
        button(t("Retry","Skúsiť znova"),()=>retry(revision+1))),
      !completed?pending:
      !selected.length?el("p",{className:"st-panel st-empty"},t("No documents match these filters. ","Týmto filtrom nezodpovedajú žiadne dokumenty. "),
        button(t("Reset selection","Obnoviť výber"),()=>apply({kind:"",tags:[],ids:undefined}),null,{className:"text-link"})):
      null,
      el(Analysis,{...opts,classes,storageKey,inputs:completed?inputs:stable})),
    dialog==="method"&&el(Method,opts),
    dialog==="pick"&&el(Picker,{...opts,docs:available,selected,apply:result=>apply({ids:result.ids})}));
}
