import {DocumentTags} from "./document-tag-controls.js?rev=3625c64de96a";
import {Verification} from "./verification.js?rev=3625c64de96a";
import {isAdmin,publishPage} from "./library-review.js?rev=3625c64de96a";
import {activeVersion,reviewBytes,releasePath,fetchBytes,url,decode,importV1} from "./annotation-v1.js?rev=3625c64de96a";
import {DocumentCredits} from "./research-credits.js?rev=3625c64de96a";
import {r as React, S as Link} from "./index-CWRCWwTA.js?rev=3625c64de96a";
import {DatasetExport} from "./dataset-export.js?rev=3625c64de96a";

const el = React.createElement;
const {useState,useMemo,useEffect} = React;
const action = (label, onClick, disabled=false) =>
  el("button",{type:"button",className:"button button-secondary",onClick,disabled},label);
const route = "#/datasets/tranchedino";
const fileLink = (path, label) => el("a",{className:"button button-secondary",href:url(path),download:""},label);

function previewStore(hash) {
  const values = new Map();
  return {
    async put(data) {
      const checksum = await hash(data);
      values.set(checksum,data);
      return {checksum,bytes:data.length};
    },
    get: async file => values.get(file.checksum)
  };
}

export function Tranchedino({account,record,catalog,language,tools,symbols,elementId,MatchPanel,copy,runMatching}) {
  const sk = language === "sk";
  const t = (en,slovak) => sk ? slovak : en;
  const [busy,progress] = useState("");
  const [error,fail] = useState("");
  const [state,update] = useState(null);
  const [id,choose] = useState("");
  const [mode,edit] = useState(null);
  const imagePath=record?.image.slice(record.image.lastIndexOf("/images/")+1);
  const admin=isAdmin(account);
  const editing=!!account?.user&&mode?.owner===account.user.id;
  const direct=editing&&mode.direct&&admin;
  const start=direct=>edit({owner:account.user.id,direct});
  useEffect(()=>edit(null),[account?.user?.id]);
  const [matching,showMatches] = useState(!!runMatching);
  const libraryShapes=useMemo(()=>{
    const index=new Map();
    if (record) for (const shape of symbols || []) for (const sample of shape.samples)
      if (sample.sourceKey===record.id) index.set(sample.elementId,shape);
    return index;
  },[record,symbols]);
  const store = useMemo(() => previewStore(tools.hash),[record]);
  const selected = state?.pages.find(p => p.id === id);
  const docs = useMemo(() => (catalog || []).filter(p => p.annotationV1)
    .sort((a,b) => a.pageId.localeCompare(b.pageId)), [catalog]);
  async function run(task) {
    fail("");
    progress(t("Loading…","Načítava sa…"));
    try { await task(); } catch (e) { fail(e.message); } finally { progress(""); }
  }
  useEffect(() => {
    if (!record) return;
    let active = true;
    run(async () => {
      const row={annotation:"annotations/"+record.pageId+".json",image:imagePath};
      const scan=new Image();
      scan.decoding="async";
      scan.src=record.image;
      const [json]=await Promise.all([fetchBytes(releasePath(row.annotation)),scan.decode()]);
      if (!active) return;
      const page = {pageId:record.pageId,publicRecord:true,liveReview:true,namespace:"hcmp.annotation.v1",id:record.id,kind:"key",
        width:record.metadata.sourceSize[0],height:record.metadata.sourceSize[1],filename:row.image.split("/").pop(),
        scanUrl:record.image,sourceStatus:record.transcription.status,
        layers:[{path:row.annotation,annotation:await store.put(reviewBytes(json,record.review))}]};
      if (active) {update({pages:[page]});choose(page.id);}
    });
    return () => {active=false;};
  },[record,store]);
  async function upload(files) {
    const next = await importV1({pages:[],sources:[]},files,store,tools,progress);
    if (!next) throw Error(t("Select an HCMP v1 ZIP or PNG and JSON.","Vyberte ZIP alebo PNG a JSON vo formáte HCMP v1."));
    update(next);
    choose(next.pages[0].id);
  }
  async function download() {
    const files = Object.create(null);
    const index = decode(await fetchBytes("files.json"));
    for (const [path,checksum] of Object.entries(index)) {
      progress(path);
      files[path] = await fetchBytes(path);
      if (await tools.hash(files[path]) !== checksum) throw Error("Checksum mismatch · "+path);
    }
    tools.download(tools.zip(files),"tranchedino_hcmp_import_v1.zip");
  }
  function pageType(p) {
    if(p.metadata.visualPageRole==="cross_reference_only")return t("Cross-reference","Krížový odkaz");
    if(p.metadata.visualPageRole==="mapping_table_without_visible_alphabet")return t("Table of pairs","Tabuľka párov");
    return t("Cipher key","Šifrovací kľúč");
  }
  function card(p) {
    const {elements,mappings}=p.metadata.annotations;
    const pairs=t(mappings===1?" pair":" pairs",mappings===1?" pár":mappings<=4?" páry":" párov");
    const items=t(elements===1?" element":" elements",elements===1?" prvok":elements<=4?" prvky":" prvkov");
    return el(Link,{className:"tr-card",key:p.id,href:"#/library/documents/"+p.id},
      el("img",{src:p.preview,loading:"lazy",alt:""}),
      el("strong",null,p.pageId,p.metadata.folio?" · "+p.metadata.folio:""," ↗"),
      el("small",null,mappings?mappings+pairs:pageType(p)," · ",elements,items));
  }
  const header = record ?
    el("header",{className:"library-detail-header library-feature tr-banner"},
      el("div",null,
        el("nav",null,el(Link,{className:"text-link",href:"#/library/documents"},t("← Documents","← Dokumenty")),
          el(Link,{className:"text-link",href:route},"Tranchedino "+activeVersion),
          el(Link,{className:"text-link",href:"#/library/statistics?document="+record.id},t("Statistics & tags","Štatistiky a štítky")),
          el("span",{className:"library-type-chip"},pageType(record))),
        el("h1",null,record.title[language]),el("p",null,
          record.metadata.folio?t("Folio ","Fólio ")+record.metadata.folio+" · ":"",record.metadata.sourceSize.join(" × ")," px · ",
          record.primary && t("Primary page · ","Hlavná strana · "),
          t("AI-assisted","S pomocou AI")),
        !editing && el(DocumentTags,{record,language,userId:account?.user?.id,catalog}),
        !editing && el(Verification,{record,language,user:account?.user?.id})),
      el("div",{className:"contribution-actions"},
        fileLink(imagePath,"PNG"),action("JSON",()=>run(async()=>tools.download(await store.get(selected.layers[0].annotation),selected.pageId+".json")),!selected||!!busy),
        !editing && admin && action(t("Edit original","Upraviť originál"),()=>start(true),!selected),
        !editing && (account?.user ? action(t("Edit a copy","Upraviť kópiu"),()=>start(false),!selected) :
          action(t("Sign in to edit a copy","Prihlásiť sa a upraviť kópiu"),()=>account?.google?account.signIn():document.querySelector('[aria-controls="hcmp-account-panel"]')?.click(),!!account?.loading||!!account?.pending)),
        el("button",{type:"button",className:"button button-lime","aria-expanded":matching,
          onClick:()=>showMatches(!matching)},matching?copy.closeMatchSearch:copy.runLetterSearch))) :
    el("header",null,el(Link,{className:"text-link",href:"#/datasets"},t("← All datasets","← Všetky dátové súbory")),
      el("h1",null,"Francesco Tranchedino Nomenclator Keys"),
      el("p",null,t("Version ","Verzia "),activeVersion," · ",docs.length,t(" pages"," strán")),
      el(Link,{className:"text-link",href:"#/library/statistics?tag=tranchedino"},t("View collection statistics →","Štatistiky zbierky →")));
  return el("article",{className:record?"tr-page tr-record":"tr-page"},header,
    record && el(DocumentCredits,{record,language}),
    !record && el("p",null,t("Pages appear in manuscript order. The original pilot keeps its training, validation and test sets. Faint or overlapping strokes and uncertain readings still need human review.",
      "Strany sú zoradené podľa poradia v rukopise. Pôvodný pilotný súbor si zachováva rozdelenie na tréningovú, validačnú a testovaciu množinu. Slabé alebo prekrývajúce sa ťahy a neisté čítania si ešte vyžadujú ľudskú kontrolu.")),
    record ? matching && el(React.Suspense,{fallback:el("p",null,copy.loading)},
      el(MatchPanel,{copy:record.transcription.mappings.length ? copy : {...copy,exampleMatching:t(
        "The example letters use earlier keys. This page has no comparison codes in the letter catalog.",
        "Ukážkové listy používajú staršie kľúče. Táto strana nemá v katalógu listov kódy na porovnanie.")},
        language,document:record,exampleRecords:catalog,symbols,runOnOpen:true})) :
      el(React.Fragment,null,
        el("div",{className:"contribution-actions"},action(t("Original ZIP · v0.20","Pôvodný ZIP · v0.20"),()=>run(download),!!busy),
          el(Link,{href:"#/library/symbols",className:"button button-secondary"},t("Symbol library","Knižnica symbolov")),
          fileLink(releasePath("symbol_library.json"),t("Symbol JSON · v","JSON symbolov · v")+activeVersion),
          fileLink(releasePath("conversion_audit.json"),t("Review changes · JSON","Zmeny po kontrole · JSON")),
          fileLink(releasePath("missing-readings.csv"),t("Missing readings · CSV","Chýbajúce čítania · CSV"))),
        el("details",{className:"document-surface"},
          el("summary",null,t("Import and review","Import a kontrola")),
          el("p",null,t("Select an original PNG and its annotation JSON together, or a complete ZIP from v0.20 through v"+activeVersion+". This preview stays in this tab. Export your edits before leaving. For saved work, import into your private dataset.",
            "Vyberte pôvodný PNG a JSON spolu alebo celý ZIP od verzie 0.20 po verziu "+activeVersion+". Pred zatvorením karty exportujte úpravy. Pre trvalé uloženie importujte do vlastného dátového súboru.")),
          el("input",{type:"file",multiple:true,accept:".zip,.png,.json",disabled:!!busy,
            "aria-label":"HCMP v1",onChange:e=>{const files=[...e.target.files];e.target.value="";if(files.length)run(()=>upload(files));}}))),
    !record && !selected && el(DatasetExport,{language,tools,symbols,disabled:!!busy}),
    !record && !selected && el(DocumentCredits,{record:docs[0],language,dataset:true}),
    busy && el("div",{className:"load-track",role:"status"},el("progress",{"aria-label":busy}),busy),error && el("p",{role:"alert"},error),
    selected && (editing || !record) && el("div",{className:"contribution-actions"},
      editing && el("strong",null,direct?t("Editing the original · Saving publishes your changes","Upravujete originál · Uložením zverejníte zmeny"):
        t("Saving creates a private copy in Datasets","Uložením vytvoríte súkromnú kópiu v dátových súboroch")),
      editing && action(t("Cancel","Zrušiť"),()=>edit(null),!!busy),
      !record && el("select",{"aria-label":"Page",value:id,onChange:e=>choose(e.target.value)},state.pages.map(p=>el("option",{key:p.id,value:p.id},p.pageId))),
      !record && action(t("Export saved JSON","Exportovať uložený JSON"),()=>run(async()=>tools.download(await store.get(selected.layers[0].annotation),selected.pageId+".json")),!!busy),
      state.sources?.[0] && action(t("Export saved ZIP","Exportovať uložený ZIP"),()=>run(async()=>
        tools.download(await tools.exportSource(state,state.sources[0],store),"tranchedino-review.zip")),!!busy),
      !record && action(t("Close preview","Zavrieť náhľad"),()=>update(null),!!busy)),
    selected && el(tools.Editor,{key:selected.id+(editing?mode.owner:""),tagOptions:catalog?.flatMap(doc=>doc.tags||[]),page:record?{...selected,libraryShapes,tags:record.tags,
      initialElement:elementId?.startsWith(record.pageId+"_refined_element_")?elementId:null}:selected,language,store,editable:editing||(!record&&!!account?.user),busy:!!busy,symbols:symbols||[],
      save:async page=>{
        if(!account?.user||record&&!editing)throw Error("Sign in to save changes.");
        if(!record)return update({...state,pages:state.pages.map(p=>p.id===page.id?page:p)});
        progress(t("Saving…","Ukladá sa…"));
        try{
          const bytes=await store.get(page.layers[0].annotation);
          if(direct)await publishPage(account,record,bytes,symbols);
          else await tools.copyPage(account.user,page,bytes,record);
        }finally{progress("")}
      }}),
    !record && !selected && el("section",null,
      el("h2",null,t("Primary pages","Hlavné strany")),
      el("div",{className:"tr-grid"},docs.map(card))));
}
