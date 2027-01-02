import {r as React} from "./index-CWRCWwTA.js?rev=1f8dd74cc9df";
import {SignInToDraw} from "./symbol-composition.js?rev=1f8dd74cc9df";
import {attachPad,size} from "./drawing-pad.js?rev=1f8dd74cc9df";
import {SymbolPicker,Thumb,Bin} from "./shape-editor.js?rev=1f8dd74cc9df";
import {drawingStore} from "./drawing-store.js?rev=1f8dd74cc9df";

const el=(...args)=>React.createElement(...args);
const translate=language=>(en,sk)=>language==="sk"?sk:en;
const title=(s,language)=>typeof s.title==="string"?s.title:s.title[language];
const button=(text,onClick,disabled=false,extra={})=>el("button",{
  type:"button",className:"button button-secondary",disabled,onClick,...extra
},text);
const warning=t=>t("Browser storage unavailable. Allow site storage or free up space.",
  "Úložisko prehliadača nie je dostupné. Povoľte ukladanie údajov alebo uvoľnite miesto.");
const storageNote=t=>t("Saved for this account in this browser only. Export a ZIP before clearing site data or switching devices.",
  "Uložené pre tento účet iba v tomto prehliadači. Pred vymazaním údajov alebo zmenou zariadenia exportujte ZIP.");

function useRecords(owner,id,offset,limit) {
  const [data,set]=React.useState(null);
  React.useEffect(()=>{
    if(!owner)return;
    const {drawings,drawingCounts,subscribe}=drawingStore(owner);
    let active=true,revision=0;
    function reload(event){
      if(event?.detail && id && event.detail!==id)return;
      const current=++revision;
      const assign=value=>{if(active&&current===revision)set({owner,id,offset,...value});};
      (id?drawings(id,offset,limit):drawingCounts().then(counts=>({counts})))
        .then(assign,()=>assign({error:true}));
    }
    reload();
    const unsubscribe=subscribe(reload);
    return ()=>{active=false;unsubscribe();};
  },[id,offset,limit,owner]);
  return data && data.owner===owner && data.id===id && data.offset===offset?data:null;
}
export function useDrawingCounts(owner){return useRecords(owner,null,0,0)?.counts;}

function DrawingImage({record,edit,disabled,language}) {
  const [src,set]=React.useState("");
  React.useEffect(()=>{
    const url=URL.createObjectURL(record.png);
    set(url);
    return ()=>URL.revokeObjectURL(url);
  },[record.png]);
  if(!src)return null;
  const image=el("img",{src,alt:record.code,width:94,height:94});
  return edit?el(React.Fragment,null,
    button(image,edit,disabled,{className:"sample-reference","aria-label":translate(language)("Edit drawing","Upraviť kresbu")}),
    el("a",{className:"text-link",href:src,download:record.code+"-"+record.id+".png"},"PNG ↓")):image;
}
export function DrawingPreview({symbol,language,owner}) {
  const data=useRecords(owner,symbol.id,0,4);
  const t=translate(language);
  if(!data?.total)return null;
  return el(React.Fragment,null,
    el("small",null,t("My drawings","Moje kresby")," · ",data.total),
    el("div",{className:"ink-mini"},data.rows.map(record=>el(DrawingImage,{key:record.id,record}))));
}

function Studio({symbols,language,owner,record,close}) {
  const t=translate(language);
  const [idx,choose]=React.useState(0);
  const [ref,show]=React.useState(0);
  const [width,pen]=React.useState(10);
  const [guides,toggle]=React.useState(true);
  const [state,update]=React.useState({ink:false,redo:false,drawing:false});
  const [saving,setSaving]=React.useState(false);
  const [message,setMessage]=React.useState("");
  const [error,setError]=React.useState("");
  const [saved,count]=React.useState(0);
  const root=React.useRef(null),canvas=React.useRef(null),pad=React.useRef(null);
  const writing=React.useRef(false);
  const symbol=symbols[idx],name=title(symbol,language);
  const photos=symbol.samples.map(s=>typeof s==="string"?s:s.image);
  const recent=useRecords(owner,symbol.id,0,5);

  const locked=saving||state.drawing;
  React.useEffect(()=>{
    root.current.scrollIntoView({block:"nearest"});
    pad.current=attachPad(canvas.current,update);
    if(record){
      const editor=pad.current;
      setSaving(true);
      createImageBitmap(record.png).then(bitmap=>{
        if(editor===pad.current)editor.load(bitmap);
        bitmap.close();
      }).catch(()=>setError(warning(t))).finally(()=>setSaving(false));
    }
    canvas.current.focus({preventScroll:true});
    return ()=>pad.current.destroy();
  },[]);
  React.useEffect(()=>{
    if(!state.ink)return;
    const before=e=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",before);
    return ()=>window.removeEventListener("beforeunload",before);
  },[state.ink]);
  function discard(){
    return !locked && (!state.ink || confirm(t("Discard the unsaved drawing?","Zahodiť neuloženú kresbu?")));
  }
  function leave(){if(discard())close();}
  function change(index){
    if(index===idx || !discard())return;
    choose(index);show(0);count(0);pad.current.clear();setMessage("");setError("");
    canvas.current.focus({preventScroll:true});
  }
  async function save(){
    if(writing.current||locked||!state.ink||recent?.error)return;
    writing.current=true;setSaving(true);setError("");setMessage("");
    try {
      const image=await pad.current.image();
      await drawingStore(owner).saveDrawing({...image,id:record?.id||crypto.randomUUID(),symbolId:symbol.id,code:symbol.code,
        name,created:record?.created||new Date().toISOString()});
      if(record){close();return}
      pad.current.clear();
      count(n=>n+1);
      setMessage(t("Saved. Ready for the next drawing.","Uložené. Môžete pokračovať ďalšou kresbou."));
    }catch{setError(warning(t));}
    finally{
      writing.current=false;setSaving(false);
      canvas.current.focus({preventScroll:true});
    }
  }
  function shortcuts(event){
    if(locked || event.target.closest("select,input,textarea"))return;
    if(event.key==="Enter" && event.target===canvas.current){
      event.preventDefault();if(!event.repeat)save();
    }
    if(event.ctrlKey||event.metaKey){
      const key=event.key.toLowerCase();
      if(key!=="z"&&key!=="y")return;
      event.preventDefault();
      if(event.shiftKey||key==="y")pad.current.redo();else pad.current.undo();
    }
  }
  return el("section",{className:"ink-studio inline-ink",ref:root,"aria-labelledby":"ink-heading",onKeyDown:shortcuts},
    el("div",{className:"ink-bar"},
      el("h2",{id:"ink-heading"},record?t("Edit drawing","Upraviť kresbu"):t("Draw samples","Kresliť vzorky")),
      button("×",leave,locked,{"aria-label":t("Close","Zavrieť"),className:"ink-close"})),
    el("div",{className:"ink-layout"},
      el("aside",{className:"ink-source"},
        symbols.length>1&&el("div",{className:"ink-step"},
          button("←",()=>change(idx-1),locked||idx===0,{"aria-label":t("Previous symbol","Predchádzajúci znak")}),
          el(SymbolPicker,{value:symbol.code,onPick:s=>change(symbols.indexOf(s)),symbols,language,disabled:locked,required:true}),
          button("→",()=>change(idx+1),locked||idx===symbols.length-1,{"aria-label":t("Next symbol","Ďalší znak")})),
        el("div",{className:"ink-reference"},
          photos.length?el("img",{src:photos[ref],alt:name}):el(Thumb,{symbol,language}),
          el("div",null,el("strong",null,symbol.code),el("h3",null,name),
            photos.length>1 && el("div",{className:"ink-refs"},
              photos.map((photo,i)=>el("button",{type:"button",key:i,"aria-pressed":i===ref,onClick:()=>show(i),
                "aria-label":t("Reference ","Predloha ")+(i+1)},el("img",{src:photo,alt:""})))))),
        el("div",{className:"ink-recent"},
          el("strong",null,t("My drawings","Moje kresby")," · ",recent?.total??"…"),
          el("div",{className:"ink-mini"},recent?.rows?.map(record=>el(DrawingImage,{key:record.id,record}))),
          el("small",null,storageNote(t)))),
      el("div",{className:"ink-work"},
        el("div",{className:"ink-tools"},
          el("div",{className:"ink-brush",role:"group","aria-label":t("Pen width","Hrúbka pera")},
            [6,10,16].map(n=>el("button",{type:"button",key:n,"aria-pressed":width===n,
              "aria-label":n+" px",disabled:locked,onClick:()=>{pen(n);pad.current.width(n);}},
              el("i",{style:{width:n,height:n}})))),
          button(t("Undo","Späť"),()=>pad.current.undo(),locked||!state.ink),
          button(t("Redo","Znova"),()=>pad.current.redo(),locked||!state.redo),
          button(t("Clear","Vymazať"),()=>{pad.current.clear();setMessage("");},locked||!state.ink)),
        el("div",{className:"ink-sheet","data-guides":guides},
          el("canvas",{width:size,height:size,tabIndex:0,ref:canvas,"aria-disabled":saving,
            "aria-label":t("Draw a sample of ","Nakreslite vzorku znaku ")+symbol.code})),
        el("div",{className:"ink-foot"},
          el("label",null,el("input",{type:"checkbox",checked:guides,onChange:e=>toggle(e.target.checked)}),
            t("Guides","Vodiace čiary")),
          el("small",null,t("This round","Teraz")," +",saved," · ",t("Total","Spolu")," ",recent?.total??"…")),
        button(saving?t("Saving…","Ukladá sa…"):record?t("Save changes","Uložiť zmeny"):t("Save & draw next","Uložiť a kresliť ďalej"),
          save,locked||!state.ink||!!recent?.error,{className:"button button-primary ink-save","aria-busy":saving}),
        error||recent?.error?el("small",{role:"alert"},error||warning(t)):
          el("small",{role:"status"},!state.ink&&message||t("Press Enter on the pad to save. Each drawing is one sample.",
            "Enter na plátne uloží kresbu. Každá kresba je jedna vzorka.")))));
}

function Backup({symbol,language,total,owner}) {
  const {restoreDrawings,downloadDrawings}=drawingStore(owner);
  const t=translate(language),input=React.useRef(null);
  const [pending,progress]=React.useState("");
  const [status,report]=React.useState("");
  async function run(file) {
    if(pending)return;
    report("");progress(t("Preparing…","Pripravuje sa…"));
    try{
      if(file){
        const n=await restoreDrawings(file,progress);
        report(t("New drawings restored","Obnovené nové kresby")+" · "+n);
      }else await downloadDrawings(symbol,progress);
    }catch{
      report(file?t("Could not restore this drawing ZIP.","ZIP kresieb sa nepodarilo obnoviť."):
        t("Export failed. Try exporting one symbol at a time.","Export zlyhal. Skúste exportovať po jednom znaku."));
    }finally{progress("");}
  }
  return el("div",{className:"ink-backup","aria-busy":!!pending},
    total>0&&button(symbol?t("Export drawings","Exportovať kresby"):t("Export all drawings","Exportovať všetky kresby"),
      ()=>run(),!!pending,{className:"text-link"}),
    !symbol&&el(React.Fragment,null,
      el("input",{ref:input,type:"file",hidden:true,accept:".zip",onChange:e=>{
        const file=e.target.files[0];e.target.value="";if(file)run(file);
      }}),button(t("Restore ZIP","Obnoviť ZIP"),()=>input.current.click(),!!pending,{className:"text-link"})),
    (pending||status)&&el("small",{role:"status"},pending||status));
}

export function DrawingCollection({account,...props}) {
  if(!account?.user)return el(SignInToDraw,{account,language:props.language});
  return el(PrivateDrawings,{...props,owner:account.user.id,key:account.user.id});
}
function PrivateDrawings({symbol,symbols,language,owner}) {
  const t=translate(language);
  const [open,setOpen]=React.useState(false);
  const [page,go]=React.useState(0);
  const [error,fail]=React.useState(false);
  const data=useRecords(owner,symbol?.id||null,page*12,12);
  const total=symbol?data?.total:[...(data?.counts?.values()||[])].reduce((a,b)=>a+b,0);
  React.useEffect(()=>{if(page && data && page*12>=total)go(page-1);},[data,total,page]);
  async function remove(record){
    if(!confirm(t("Delete this drawing from this browser?","Odstrániť túto kresbu z prehliadača?")))return;
    try{await drawingStore(owner).removeDrawing(record);}catch{fail(true);}
  }
  if(!symbol&&!symbols?.length)return null;
  return el("section",{className:"ink-collection"+(symbol?"":" ink-compact")},
    el("div",{className:"ink-bar"},
      button(t("Draw samples","Kresliť vzorky"),()=>setOpen(true),!!data?.error,
        {className:"button button-primary ink-open",disabled:!!open||!!data?.error,"aria-expanded":!!open}),
      el("strong",null,t("My drawings","Moje kresby")," · ",total??"…"),
      el(Backup,{language,symbol,total,owner})),
    (error||data?.error)?el("p",{role:"alert"},warning(t)):
      el("small",null,symbol||total?storageNote(t):t("Practice any symbol. Drawings stay in this browser and need no document.",
        "Precvičujte ľubovoľný znak. Kresby zostávajú v prehliadači a nepotrebujú dokument.")),
    symbol&&total>0&&el("div",{className:"ink-gallery"},data.rows.map(record=>
      el("figure",{key:record.id},
        el(DrawingImage,{record,language,disabled:!!open,edit:()=>setOpen(record)}),
        el("figcaption",null,el("small",null,new Date(record.created).toLocaleDateString(language)),
          button(t("Edit","Upraviť"),()=>setOpen(record),!!open,{className:"text-link"}),
          el(Bin,{label:t("Delete drawing","Odstrániť kresbu"),onClick:()=>remove(record),disabled:!!open}))))),
    symbol&&total>12&&el("div",{className:"ink-pages"},
      button("←",()=>go(page-1),page===0,{"aria-label":t("Newer drawings","Novšie kresby")}),
      (page+1)+" / "+Math.ceil(total/12),
      button("→",()=>go(page+1),(page+1)*12>=total,{"aria-label":t("Older drawings","Staršie kresby")})),
    open&&el(Studio,{symbols:symbol?[symbol]:symbols,owner,record:open===true?null:open,language,close:()=>setOpen(false)}));
}
