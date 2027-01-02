import {r as React,S as Link,Z as useDocuments,n as navigate,workspaceReadings} from "./index-CWRCWwTA.js?rev=82e5d863ff9d";
import {isAdmin,publishTags} from "./library-review.js?rev=82e5d863ff9d";
import {tagName,tagsOf,editTags,loadTags,tagKey,saveTags,watchTags} from "./document-tags.js?rev=82e5d863ff9d";
import {selectDocuments,readDocument,summarize,mean,toCSV} from "./statistics-data.js?rev=82e5d863ff9d";

const {createElement:el,useState,useMemo,useEffect,useRef,Fragment}=React;
const paths={
  tag:"M3 3h8l10 10-8 8L3 11z M7 7h.1",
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

function Dialog({t,title,close,children,busy}) {
  const ref=useRef();
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{dialog.close();document.body.style.overflow=previous};
  },[]);
  return el("dialog",{className:"st-dialog",ref,"aria-labelledby":"st-dialog-title",onCancel:e=>{e.preventDefault();if(!busy)close()},onClick:e=>{if(e.target===ref.current&&!busy)close()}},
    el("div",null,el("header",null,el("h2",{id:"st-dialog-title"},title),
      button(null,close,"close",{className:"st-square","aria-label":t("Close","Zavrieť"),disabled:busy})),children));
}

function Method({t,close}) {
  const sections=[
    [t("Scope","Rozsah"),t("Each selected document is counted once. Choose #tranchedino for manuscript pages only. #examples contains generated letters. The document list includes contributions you can access.","Každý vybraný dokument sa započíta raz. Štítok #tranchedino vyberie len rukopisy. #examples označuje generované listy. Zoznam obsahuje aj príspevky, ku ktorým máte prístup.")],
    [t("Elements","Prvky"),t("Each box is counted once by its complete reading, including spaces, numbers and punctuation. Boxes without a reading are listed by symbol, alternatives or token when available. Missing readings have their own rows. Select a result to open any highlighted box. Words are counted separately within each reading.","Každý rámček počítame raz podľa celého prepisu vrátane medzier, čísel a interpunkcie. Pri chýbajúcom prepise uvádzame symbol, varianty alebo token, ak sú k dispozícii. Chýbajúce prepisy majú vlastné riadky. Výberom výsledku môžete otvoriť konkrétny rámček. Slová počítame samostatne v každom prepise.")],
    [t("Structure and averages","Štruktúra a priemery"),t("Structure covers the selected documents, independent of text filters. Each annotated box counts as one element, including a sign with both text and a class. A supplied plaintext line adds a reading without adding a box. Entries include standalone items. A mapped pair counts once even with several alternatives. Pairs per document uses all selected key records, including pages without pairs. Tokens per line and letters per word use the respective totals, so longer texts carry proportionate weight. A dash means the denominator is zero.","Štruktúra zahŕňa vybrané dokumenty bez ohľadu na filtre textu. Každý rámček prvku sa počíta raz, aj keď má prepis aj triedu. Dodaný riadok otvoreného textu pridá prepis bez rámčeka. Záznamy zahŕňajú aj samostatné položky. Priradený pár sa počíta raz aj pri viacerých alternatívach. Páry na dokument zahŕňajú všetky vybrané kľúče vrátane strán bez párov. Počty tokenov na riadok a písmen na slovo sú pomerom súčtov. Pomlčka znamená nulový menovateľ.")],
    [t("Readings","Prepisy"),t("We use transcribed elements and supplied plaintext lines. Null signs are separate from ciphertext. Other elements include headings, metadata and elements without an assigned role. Catalog descriptions are excluded. Flagged readings contain a question mark, a replacement character or an uncertainty flag. Excluding them filters text only. The Missing column counts elements without a reading, token or class. A linked count opens the first gap. Provisional classifications still need human review.","Používame prepísané prvky a zadané riadky otvoreného textu. Nulové symboly sú oddelené od šifrovaného textu. Ostatné prvky zahŕňajú nadpisy, metadáta a prvky bez priradenej roly. Katalógové opisy sú vylúčené. Neistý prepis má otáznik, náhradný znak alebo príznak neistoty. Jeho vylúčenie filtruje iba text. Chýbajúce prepisy sú prvky bez prepisu, tokenu alebo triedy. Odkaz otvorí prvý takýto prvok. Predbežné triedy ešte vyžadujú ľudskú kontrolu.")],
    [t("Words, letters and digits","Slová, písmená a číslice"),t("A word is a run of Unicode letters. Spaces, punctuation and digits separate words. Accents stay with their letter. Spelling and raised letters are preserved (Pᵃ has two letters). We use NFC normalization and lowercase unless case sensitivity is on. Decimal digits are counted individually.","Slovo je súvislý rad písmen Unicode. Medzery, interpunkcia a číslice oddeľujú slová. Diakritika ostáva pri písmene. Zachovávame pravopis aj horné indexy (Pᵃ má dve písmená). Používame normalizáciu NFC a štandardne malé písmená. Desiatkové číslice počítame jednotlivo.")],
    [t("N-grams","N-gramy"),t("These are overlapping sequences of n letters inside a word or n words inside one transcribed element or plaintext line. For example, anna yields an, nn and na. Sequences never cross document boundaries.","Ide o prekrývajúce sa skupiny n písmen v slove alebo n slov v rámci jedného prvku či riadka otvoreného textu. Napríklad anna dáva an, nn a na. Skupiny neprechádzajú medzi dokumentmi.")],
    [t("Symbols and shares","Symboly a podiely"),t("Symbols count assigned graphical classes. A written sign may have both a reading and a class. Its reading enters the text once. Graphical components and token IDs never add letters. Message token and line totals refer to supplied token rows. Each share uses all occurrences in the current category before searching. Bar lengths are relative to the most frequent result. A document link opens the first matching element where available.","Symboly počítajú priradené grafické triedy. Znak môže mať prepis aj triedu. Prepis sa do textu započíta raz. Grafické časti a identifikátory tokenov nepridávajú písmená. Počty tokenov a riadkov správ pochádzajú z dodaných riadkov tokenov. Podiel sa počíta zo všetkých výskytov kategórie pred vyhľadaním. Dĺžka pruhu je relatívna k najčastejšiemu výsledku. Odkaz na dokument otvorí prvý zodpovedajúci prvok, ak je dostupný.")]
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

function TagEditor({t,format,docs,tags,close,account,save,offline}) {
  const [tag,input]=useState(""), [shared,publish]=useState(false), [error,fail]=useState(""),[busy,setBusy]=useState(false);
  const label=tagName(tag);
  const available=isAdmin(account)&&docs.every(d=>!d.workspace)&&!offline;
  const used=docs.filter(d=>(shared?d.tags:d.labels).includes(label)).length;
  async function submit(remove) {
    if (!label||busy) return;
    setBusy(true);
    try {
      if (shared) await publishTags(account,docs,label,remove);
      else save(label,remove);
    } catch (e) {
      setBusy(false);
      fail(shared?e.message:t("Could not save tags. Check browser storage permissions.","Štítky sa nepodarilo uložiť. Skontrolujte povolenia úložiska prehliadača."));
    }
  }
  return el(Dialog,{t,title:t("Manage tags","Spravovať štítky"),close,busy},
    el("p",null,docs.length===1?docs[0].name:t("Apply a tag to the whole selection.","Použiť štítok na celý výber.")+" ("+format(docs.length)+")"),
    el("label",{className:"st-field"},t("Tag name","Názov štítku"),
      el("input",{type:"text",maxLength:64,value:tag,placeholder:t("e.g. correspondence","napr. korešpondencia"),onChange:e=>input(e.target.value.replace(/^\s*#+/,"")),onKeyDown:e=>{if(e.key==="Enter"&&label&&used<docs.length)submit(false)}})),
    !!tags.length&&el("div",{className:"st-tags"},tags.map(([key])=>button("#"+key,()=>input(key),null,{key,className:"st-pill","aria-pressed":key===label}))),
    label&&el("span",null,t("Already tagged","Už označené")+" · "+used+" / "+docs.length),
    available&&toggle(t("Publish this change to the public library","Zverejniť zmenu vo verejnej knižnici"),shared,publish,busy),
    el("small",null,shared?t("All visitors will see this change. Publishing reloads the library.","Zmena bude viditeľná pre všetkých. Zverejnenie obnoví knižnicu."):
      t("Your edits are private to this browser and profile. Other visitors keep their own tags.","Vaše zmeny sú súkromné pre tento prehliadač a profil. Ostatní návštevníci majú vlastné štítky.")),
    error&&el("p",{role:"alert"},error),
    el("footer",null,button(shared?t("Publish removal","Zverejniť odobratie"):t("Remove tag","Odobrať štítok"),()=>submit(true),null,{disabled:!used||busy}),
      button(shared?t("Publish tag","Zverejniť štítok"):t("Add tag","Pridať štítok"),()=>submit(false),"tag",{className:"button button-primary",disabled:!label||used===docs.length||busy})));
}

function download(rows,kind) {
  const blob=new Blob([toCSV(rows)],{type:"text/csv;charset=utf-8"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download="hcmp-"+kind+".csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function Frequencies({t,format,locale,kind,stats,classes,language,label,edit,names,settings,restore}) {
  const [query,find]=useState(restore?.query||""), [sort,order]=useState(restore?.sort||(kind==="docs"?"words":"count"));
  const [expanded,expand]=useState(restore?.expanded??null), [index,show]=useState(restore?.page||0);
  const list=useRef(null);
  useEffect(()=>{
    if (!restore || !list.current) return;
    const node=list.current;
    const frame=requestAnimationFrame(()=>{
      const panel=node.querySelector(".st-sources ul");
      if (panel) panel.scrollTop=restore.offset;
      node.querySelector('[data-expanded="true"]')?.scrollIntoView({block:"center",behavior:"instant"});
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const types={missing:t("Missing reading","Chýbajúci prepis"),unclassified:t("Unclassified sign","Nezaradený znak"),
    token:t("Token","Token"),symbol:t("Symbol","Symbol"),variants:t("Alternatives","Varianty")};
  const title=item=>item.value||types[item.type];
  function remember() {
    const statsReturn={...settings,query,sort,expanded,page,offset:list.current?.querySelector(".st-sources ul")?.scrollTop||0};
    history.replaceState({...history.state,statsReturn},"");
  }
  const documents=kind==="docs";
  const values=stats.frequencies[kind];
  const total=kind==="elements"?stats.indexed:stats.totals[kind];
  const columns=documents?[t("Document","Dokument"),t("Words","Slová"),t("Unique words","Unikátne slová"),t("Letters","Písmená"),t("Digits","Číslice"),t("Symbols","Symboly"),t("N-grams","N-gramy"),t("Flagged","Neisté"),t("Missing","Chýbajúce")]:
    [label,t("Count","Počet"),t("Share","Podiel"),t("Documents","Dokumenty")];
  const collator=useMemo(()=>new Intl.Collator(locale,{numeric:true}),[locale]);
  const percentage=useMemo(()=>new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:2}),[locale]);
  const pct=n=>n/total<.00005?"<"+percentage.format(.0001):percentage.format(n/total);
  const shapeOf=item=>(kind==="symbols"||item.type==="symbol")&&classes.get(item.value);
  const rank=item=>sort==="name"?0:sort==="docs"?item.documents.size:documents?item.counts[sort]:item.count;
  const entries=useMemo(()=>{
    const source=documents?stats.byDocument.map(d=>({...d,value:d.doc.name})):[...values.values()];
    const normalize=s=>(settings.exact?s:s.toLowerCase()).normalize("NFC");
    const q=normalize(query.trim());
    const full=item=>q&&normalize(title(item))===q?1:0;
    return source.filter(item=>!q||[title(item),types[item.type],shapeOf(item)?.title?.[language],item.doc?.id,...item.doc?.labels||[]]
      .some(value=>value&&normalize(value).includes(q)))
      .sort((a,b)=>full(b)-full(a)||rank(b)-rank(a)||collator.compare(title(a),title(b)));
  },[query,sort,stats,language,classes,settings.exact]);
  const max=documents?1:entries.reduce((n,x)=>Math.max(n,x.count),1);
  const limit=25, last=Math.max(0,Math.ceil(entries.length/limit)-1), page=Math.min(index,last);
  const shown=entries.slice(page*limit,(page+1)*limit);
  const fields=item=>[item.counts.words,item.distinct,item.counts.letters,item.counts.digits,item.counts.symbols,item.counts.grams,item.counts.flagged,item.counts.missing];
  const structureFields={elements:t("Elements","Prvky"),sections:t("Sections","Sekcie"),entries:t("Entries","Záznamy"),
    pairs:t("Mapped pairs","Priradené páry"),lines:t("Lines","Riadky"),tokens:t("Tokens","Tokeny")};
  const report=()=>download([documents?[...columns,...Object.values(structureFields),t("Tags","Štítky"),"ID"]:columns,...entries.map(item=>documents?
    [item.value,...fields(item),...Object.keys(structureFields).map(k=>item.structure[k]),item.doc.labels.join(", "),item.doc.id]:
    [title(item),item.count,Number((item.count/total*100).toFixed(6))+"%",item.documents.size])],kind);
  function exportHits(){
    const rows=[[label,t("Total","Spolu"),t("Document","Dokument"),"ID",t("Count in document","Počet v dokumente"),
      t("Text layer","Vrstva textu"),t("Reading","Prepis"),t("Element","Prvok"),t("Count in element","Počet v prvku")]];
    for (const item of entries) for (const {doc,count,hits} of item.documents.values())
      for (const hit of hits) rows.push([title(item),item.count,doc.name,doc.id,count,names[hit.layer],hit.row.text,hit.row.id,hit.count]);
    download(rows,kind+"-occurrences");
  }
  const docRow=item=>el("tr",{key:item.doc.id},el("th",{scope:"row"},
    el(Link,{className:"text-link",href:linkTo(item.doc)},item.value),el("div",{className:"st-meta"},Object.keys(structureFields)
      .filter(k=>k!=="entries"&&k in item.structure).map(k=>structureFields[k]+" "+format(item.structure[k])).join(" · ")),
    el("div",{className:"st-meta"},item.doc.labels.map(l=>"#"+l).join("  "))),
    fields(item).map((count,i)=>el("td",{key:i},i===7&&item.firstMissing?
      el(Link,{className:"text-link",href:linkTo(item.doc,item.firstMissing),title:t("First missing reading","Prvý chýbajúci prepis")},format(count)):format(count))),
    el("td",null,button(null,()=>edit([item.doc]),"tag",{className:"st-square","aria-label":t("Edit tags for ","Upraviť štítky pre ")+item.value})));
  function frequency(item) {
    const active=item.id===expanded;
    const shape=shapeOf(item);
    const open=()=>expand(active?null:item.id);
    return el(Fragment,{key:item.id},
      el("tr",{className:"st-frequency",onClick:open,"data-expanded":active},
        el("th",{scope:"row"},el("button",{type:"button","aria-expanded":active,"aria-label":title(item)+" · "+t("Source documents","Zdrojové dokumenty")},
          shape?.samples?.[0]?.image&&el("img",{src:shape.samples[0].image,alt:"",loading:"lazy"}),
          el("span",null,title(item),shape?el("small",null,shape.title[language]):item.value&&types[item.type]&&el("small",null,types[item.type])))),
        el("td",null,el("div",{className:"st-bar"},el("span",{"aria-hidden":true},el("i",{style:{width:(item.count/max*100)+"%"}})),el("b",null,format(item.count)))),
        el("td",null,pct(item.count)),el("td",null,format(item.documents.size)),el("td",null,icon(active?"down":"next",16))),
      active&&el("tr",{className:"st-sources"},el("td",{colSpan:5},
        el("div",null,el("strong",null,t("Source documents","Zdrojové dokumenty")+" · "+format(item.documents.size)),
          shape&&el(Link,{className:"text-link",href:"#/library/symbols/"+shape.id},t("View symbol ↗","Zobraziť symbol ↗")),
          el("ul",null,[...item.documents.values()].sort((a,b)=>b.count-a.count).map(sourceRow))))));
  }
  function sourceRow({doc,count,element,hits}){
    return el("li",{key:doc.id},
      el("div",null,el(Link,{className:"text-link",href:linkTo(doc,element),onClick:remember},doc.name," ",icon("jump",13)),
        el("b",null,"× "+format(count))),
      el("div",{className:"st-locations"},hits.map(({row,layer,count},i)=>{
        const text=row.text||row.symbol||row.token;
        const id=row.id?.match?.(/_refined_element_(\d+)$/)?.[1];
        const position=row.supplement?t("Text only","Len text"):"#"+(Number(id)||row.number);
        const context=[position,names[layer],text,count>1?"× "+format(count):null].filter(Boolean).join(" · ");
        return el(Link,{key:i,href:linkTo(doc,row.id),className:"st-hit",onClick:remember,
          "aria-label":doc.name+" · "+context,title:context},context,icon("next",13));
      })));
  }
  function go(next) {
    expand(null);
    show(next);
    list.current?.closest(".st-results")?.scrollIntoView({block:"start"});
  }
  return el(Fragment,null,
    el("div",{className:"st-filters"},
      searchBox(query,x=>{find(x);show(0)},t("Search results","Hľadať vo výsledkoch")),
      el("select",{value:sort,"aria-label":t("Sort by","Zoradiť podľa"),onChange:e=>{order(e.target.value);show(0)}},
        documents?["words","letters","digits","symbols","grams","flagged","missing"].map((k,i)=>option(k,columns[[1,3,4,5,6,7,8][i]]+" ↓")):
          [option("count",t("Most frequent","Najčastejšie")),option("docs",t("Most documents","Najviac dokumentov"))],
        option("name",t("Alphabetical","Abecedne"))),
      button(t("Export CSV","Exportovať CSV"),report,"export",{disabled:!entries.length}),
      !documents&&button(t("Occurrences CSV","Výskyty CSV"),exportHits,"export",{disabled:!entries.length})),
    entries.length?el(Fragment,null,el("div",{className:"st-scroll"},el("table",{ref:list,className:documents?"st-docs":"st-ranks"},
      el("thead",null,el("tr",null,columns.map((col,i)=>el("th",{scope:"col",key:i},col)),el("th",{"aria-label":t("Details","Podrobnosti")}))),
      el("tbody",null,shown.map(documents?docRow:frequency)))),
      el("div",{className:"st-pagination"},el("span",null,format(page*limit+1)+"–"+format(page*limit+shown.length)+" / "+format(entries.length)),
        last>0&&el("select",{"aria-label":t("Jump to page","Prejsť na stranu"),value:page,onChange:e=>go(Number(e.target.value))},
          Array.from({length:last+1},(_,i)=>option(i,t("Page ","Strana ")+format(i+1)))),
        button(t("Previous","Späť"),()=>go(page-1),"prev",{disabled:!page}),
        button(t("Next","Ďalej"),()=>go(page+1),"next",{disabled:page===last}))):
      el("p",{className:"st-empty"},query?t("No results for this search.","Žiadne výsledky vyhľadávania."):t("No occurrences in this selection. Try another category or text filter.","Vo výbere nie sú výskyty. Skúste inú kategóriu alebo filter textu.")));
}

function Overview({stats,names,keys,role,filter,t,format,locale}) {
  const decimals=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
  const avg=value=>value===null?"—":decimals.format(value);
  const k=stats.keys,m=stats.messages;
  const groups=[];
  if (k.documents) groups.push([t("Nomenclator keys","Nomenklátorové kľúče"),k.documents,[
    [t("Sections","Sekcie"),k.sections],[t("Entries","Záznamy"),k.entries],
    [t("Mapped pairs","Priradené páry"),k.pairs],[t("Elements","Prvky"),k.elements],
    [t("Pairs / document","Páry na dokument"),mean(k.pairs,k.documents)]
  ]]);
  if (m.documents) groups.push([t("Encrypted messages","Šifrované správy"),m.documents,[
    [t("Lines","Riadky"),m.lines],[t("Tokens","Tokeny"),m.tokens],
    [t("Elements","Prvky"),m.elements],[t("Lines / message","Riadky na správu"),mean(m.lines,m.documents)],
    [t("Tokens / line","Tokeny na riadok"),mean(m.tokens,m.lines)]
  ]]);
  const columns=[t("Text layer","Vrstva textu"),t("Elements","Prvky"),t("Readings","Prepisy"),
    keys.words,keys.letters,keys.digits,keys.symbols,t("Letters / word","Písmená na slovo")];
  const rows=["plain","signs","nulls","other","all"].map(key=>{
    const a=stats.layers[key];
    return [key,a.elements,a.readings,a.words,a.letters,a.digits,a.symbols,mean(a.letters,a.words)];
  });
  const report=()=>download([columns,...rows.map(([key,...values])=>[names[key],...values]),[],
    [t("Document type","Typ dokumentu"),t("Measure","Ukazovateľ"),t("Value","Hodnota")],
    ...groups.flatMap(([label,count,items])=>[[label,t("Documents","Dokumenty"),count],...items.map(([name,value])=>[label,name,value])])],"overview");
  return el(Fragment,null,
    el("section",{className:"st-panel st-results st-layers"},
      el("div",{className:"st-heading"},
        el("div",null,el("h2",null,t("Plaintext and ciphertext","Otvorený a šifrovaný text")),
          el("p",null,t("Select a row to filter the totals above. Select a total to explore its frequencies.","Výber riadka filtruje horné súčty. Výber súčtu zobrazí frekvencie."))),
        button(t("Export CSV","Exportovať CSV"),report,"export")),
      el("div",{className:"st-scroll"},el("table",null,
        el("thead",null,el("tr",null,columns.map((col,i)=>el("th",{key:i,scope:"col"},col)))),
        el("tbody",null,rows.map(([key,...values])=>el("tr",{key,"data-layer":key,"data-selected":key===role,
          onClick:()=>filter(role===key?"all":key)},
          el("th",{scope:"row"},el("button",{type:"button","aria-pressed":key===role},names[key])),
          values.map((value,i)=>el("td",{key:i,"data-label":columns[i+1]},i===values.length-1?avg(value):format(value))))))))),
    el("section",{className:"st-structure","aria-label":t("Document structure","Štruktúra dokumentov")},
      groups.map(([title,count,items])=>el("div",{className:"st-panel",key:title},
        el("h3",null,title,el("span",null,format(count))),
        el("dl",null,items.map(([name,value])=>el("div",{key:name},
          el("dt",null,name),el("dd",null,avg(value)))))))));
}


function Analysis({inputs,classes,edit,t,locale,format,language,storageKey}) {
  const snapshot=useRef(history.state?.statsReturn);
  const saved=snapshot.current?.storageKey===storageKey?snapshot.current:null;
  const [kind,pick]=useState(saved?.kind||(new URLSearchParams(location.search).get("view")==="elements"?"elements":"overview")),[role,filter]=useState(saved?.role||"all");
  const [exact,match]=useState(saved?.exact||false),[omit,exclude]=useState(saved?.omit||false);
  const [unit,changeUnit]=useState(saved?.unit||"letters"),[size,setSize]=useState(saved?.size||2);
  useEffect(()=>{if(inputs.length) snapshot.current=null},[inputs]);
  const stats=useMemo(()=>summarize(inputs,{role,exact,omit,unit,size}),[inputs,role,exact,omit,unit,size]);
  if (!inputs.length) return null;
  const {frequencies,totals}=stats;
  const keys={elements:t("Elements","Prvky"),words:t("Words","Slová"),letters:t("Letters","Písmená"),grams:t("N-grams","N-gramy"),digits:t("Digits","Číslice"),symbols:t("Symbols","Symboly")};
  const labels={elements:t("Whole element","Celý prvok"),words:t("Word","Slovo"),letters:t("Letter","Písmeno"),grams:t("N-gram","N-gram"),digits:t("Digit","Číslica"),symbols:t("Symbol","Symbol")};
  const docs=t("By document","Podľa dokumentu");
  const names={all:t("All layers","Všetky vrstvy"),plain:t("Plaintext","Otvorený text"),signs:t("Ciphertext","Šifrovaný text"),
    nulls:t("Null symbols","Nulové symboly"),other:t("Other elements","Ostatné prvky")};
  const classCount=frequencies.symbols.size;
  const classLabel=t(classCount===1?"class":"classes",classCount===1?"trieda":classCount>=2&&classCount<=4?"triedy":"tried");
  return el(Fragment,null,
    el("div",{className:"st-choice"},
      el("label",null,t("Text layer","Vrstva textu"),el("select",{value:role,onChange:e=>filter(e.target.value)},
        Object.entries(names).map(([key,name])=>option(key,name)))),
      toggle(t("Case sensitive","Rozlišovať veľkosť písmen"),exact,match),
      toggle(t("Exclude flagged readings","Vynechať neisté prepisy")+" ("+format(totals.flagged)+")",omit,exclude),
      el("div",{className:"st-modes"},
        button(t("Overview","Prehľad"),()=>pick("overview"),"chart",{"aria-pressed":kind==="overview"}),
        button(docs,()=>pick("docs"),"docs",{"aria-pressed":kind==="docs"}))),
    el("div",{className:"st-metrics",role:"group","aria-label":t("Frequency category","Kategória frekvencie")},
      Object.entries(keys).map(([k,name])=>el("button",{key:k,type:"button","aria-pressed":kind===k,onClick:()=>pick(k)},
        el("span",null,name, k==="grams"&&" · "+size),el("strong",null,format(k==="elements"?stats.indexed:totals[k])),
        el("span",null,format(frequencies[k].size)+" "+(k==="symbols"?classLabel:t("distinct","rôznych")))))),
    kind==="overview"?el(Overview,{stats,names,keys,role,filter,t,format,locale}):
    el("section",{className:"st-panel st-results"},
      el("div",{className:"st-heading"},
        el("div",null,el("h2",null,kind==="docs"?docs:keys[kind]),
          el("p",null,kind==="docs"?t("Open a document or edit its tags.","Otvorte dokument alebo upravte jeho štítky."):
            kind==="elements"?t("Each reading stays together, from a single letter to a full phrase. Select a row, then a location to see it on the scan.","Prepis zostáva celý, od písmena až po frázu. Vyberte riadok a potom výskyt na snímke."):
            kind==="grams"?(unit==="letters"?t("Overlapping letters within each word.","Prekrývajúce sa písmená v slove."):t("Overlapping words within each reading.","Prekrývajúce sa slová v jednom prepise.")):
            kind==="symbols"?t("Assigned classes. Unassigned signs","Priradené triedy. Nezaradené znaky")+" · "+format(totals.unclassified):
              t("Select a row to see its source documents.","Výberom riadka zobrazíte zdrojové dokumenty."))),
        kind==="grams"&&el("div",{className:"st-gram"},
          el("select",{value:unit,"aria-label":t("N-gram unit","Jednotka n-gramu"),onChange:e=>changeUnit(e.target.value)},option("letters",keys.letters),option("words",keys.words)),
          el("select",{value:size,"aria-label":t("N-gram length","Dĺžka n-gramu"),onChange:e=>setSize(Number(e.target.value))},[2,3,4,5].map(n=>option(n,"n = "+n))))),
      el(Frequencies,{key:[kind,role,exact,omit,unit,size].join("-"),stats,classes,language,kind,label:labels[kind],edit,t,format,locale,names,restore:saved,settings:{storageKey,kind,role,exact,omit,unit,size}})),
    el("p",{className:"st-notes"},t("Readings counted","Započítané prepisy")+" · "+format(totals.readings),
      !!totals.missing&&"   /   "+t("Missing readings","Chýbajúce prepisy")+" · "+format(totals.missing)));
}

function initialScope(search,storageKey) {
  const params=new URLSearchParams(search);
  if (params.has("selection")) {
    const saved=history.state?.librarySelection;
    if (saved?.key!==storageKey) return {ids:new Set()};
    return saved.tag?{tag:saved.tag}:{ids:new Set(saved.ids)};
  }
  const ids=params.getAll("document");
  if (ids.length) return {ids:new Set(ids)};
  const tag=tagName(params.get("tag"));
  return tag?{tag}:{};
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
  const [dialog,open]=useState(null), [notice,notify]=useState(""), [revision,retry]=useState(0);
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
    if (scope.tag&&!counts.has(scope.tag)) counts.set(scope.tag,0);
    return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],locale));
  },[docs,scope.tag,locale]);
  const selected=useMemo(()=>selectDocuments(docs,scope),[docs,scope]);
  const selectedTags=new Map();
  for (const doc of selected) for (const label of doc.labels) selectedTags.set(label,(selectedTags.get(label)||0)+1);
  const {inputs,done,failed}=useReadings(catalog?selected:stable,revision);
  const completed=ready&&done===selected.length;
  const close=()=>open(null);
  const edit=records=>open({records});
  function apply(next) {
    close();
    notify("");
    // Only public catalog identifiers are shareable. Keep private selections
    // in the current history entry so Back still returns to the same records.
    const params=new URLSearchParams();
    let saved;
    if (next.tag&&catalog.documents.some(d=>d.tags?.includes(next.tag))) params.set("tag",next.tag);
    else if (next.ids&&next.ids.size<=8&&[...next.ids].every(id=>catalog.documents.some(d=>d.id===id))) {
      for (const id of next.ids) params.append("document",id);
    } else if (next.tag||next.ids) {
      params.set("selection","local");
      saved={key:storageKey,tag:next.tag,ids:next.ids?[...next.ids]:undefined};
    }
    history.replaceState({...history.state,librarySelection:saved},"");
    setScope(next);
    navigate("#/library/statistics"+(params.size?"?"+params:""),{replace:true});
  }
  function save(label,remove) {
    const records=dialog.records;
    const updated=editTags(records,loadTags(storageKey),label,remove);
    saveTags(storageKey,updated);
    if (scope.tag===label&&remove&&records.length===selected.length) apply({ids:new Set(selected.map(doc=>doc.id))});
    close();
    notify((remove?t("Removed","Odobrané"):t("Added","Pridané"))+" #"+label);
  }
  const opts={t,format,language,locale,close};
  const subset=scope.ids?selected.length===1?selected[0].name:t("Selected documents","Vybrané dokumenty"):"";
  const pending=el(ReadingProgress,{t,format,done,total:selected.length});
  return el("article",{className:"site-wrap workspace enter st-page"},
    el("header",{className:"st-banner library-feature"},
      el("div",null,el(Link,{className:"text-link",href:"#/library/documents"},t("← Documents","← Dokumenty")),
        el("h1",null,t("Statistics","Štatistiky")),
        el("p",null,t("Select Elements to find whole readings and jump to their locations on the scans.","Vyberte Prvky, aby ste našli celé prepisy a ich polohu na snímkach."))),
      button(t("How counts work","Ako počítame"),()=>open("method"),"info")),
    catalog===null?el("div",{role:"alert",className:"st-warning"},t("Could not load the library.","Knižnicu sa nepodarilo načítať."),button(t("Reload","Obnoviť"),()=>window.location.reload())):
    !catalog?pending:
    el(Fragment,null,
      el("section",{className:"st-panel st-scope"},
        el("div",{className:"st-group"},
          el("label",{className:"st-field"},t("Collection","Zbierka"),
            el("select",{disabled:!ready,value:scope.ids?"selection":scope.tag?"tag:"+scope.tag:"all",
              onChange:e=>apply(e.target.value==="all"?{}:{tag:e.target.value.slice(4)})},
              option("all",t("All documents","Všetky dokumenty")+" ("+format(docs.length)+")"),
              tags.map(([label,count])=>option("tag:"+label,"#"+label+" ("+format(count)+")")),
              scope.ids&&option("selection",subset))),
          button(t("Choose documents","Vybrať dokumenty"),()=>open("pick"),"docs",{disabled:!ready}),
          button(t("Manage tags","Spravovať štítky"),()=>edit(selected),"tag",{disabled:!ready||!selected.length})),
        el("div",{className:"st-coverage"},
          el("b",null,format(selected.length)+" / "+format(docs.length)),el("span",null,t("documents selected","vybraných dokumentov")),
          !!(scope.ids||scope.tag)&&button(t("Reset","Obnoviť"),()=>apply({}),null,{className:"text-link"}),
          el("span",{className:"st-notice",role:"status"},notice)),
        el("div",{className:"st-tags"},tags.map(([label,count])=>{
          const amount=selectedTags.get(label);
          if (!amount) return null;
          return button("#"+label+" · "+format(amount),()=>apply(scope.tag===label?{}:{tag:label}),null,
            {key:label,className:"st-pill","aria-pressed":scope.tag===label,title:t("Select all documents with this tag","Vybrať všetky dokumenty s týmto štítkom")+" ("+format(count)+")"});
        }))),
      workspace.failed&&el("div",{className:"st-warning",role:"alert"},t("Contributed documents could not be listed. Showing the catalog only.","Príspevky sa nepodarilo načítať. Zobrazuje sa len katalóg."),button(t("Retry","Skúsiť znova"),workspace.retry)),
      catalog.offlineReview&&el("p",{className:"st-warning",role:"alert"},t("Published corrections are unavailable. Using the archived release.","Zverejnené opravy sú nedostupné. Používame archivovanú verziu.")),
      ready&&scope.ids&&selected.length<scope.ids.size&&el("p",{role:"alert",className:"st-warning"},t("Some requested documents are unavailable.","Niektoré požadované dokumenty sú nedostupné.")),
      !!failed.length&&el("div",{className:"st-warning",role:"alert"},
        el("span",null,t("Incomplete results. Unavailable documents","Neúplné výsledky. Nedostupné dokumenty")+" · "+failed.map(d=>d.name).join(", ")),
        button(t("Retry","Skúsiť znova"),()=>retry(revision+1))),
      !completed?pending:
      !selected.length?el("p",{className:"st-panel st-empty"},t("No documents selected. Choose documents or reset the collection.","Nie sú vybrané žiadne dokumenty. Vyberte dokumenty alebo obnovte zbierku.")):
      null,
      el(Analysis,{...opts,classes,storageKey,inputs:completed?inputs:stable,edit})),
    dialog==="method"&&el(Method,opts),
    dialog==="pick"&&el(Picker,{...opts,docs,selected,apply}),
    dialog?.records&&el(TagEditor,{...opts,account,docs:dialog.records,tags,save,offline:catalog.offlineReview}));
}
