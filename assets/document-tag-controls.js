import {r as React,S as Link,n as navigate} from "./index-CWRCWwTA.js?rev=1a3b26c08143";
import {tagKey,tagName,tagsOf,uniqueTags,setTags,loadTags,saveTags,watchTags,documentTags} from "./document-tags.js?rev=1a3b26c08143";

const el=(...args)=>React.createElement(...args);
const icon=path=>el("svg",{width:15,height:15,viewBox:"0 0 24 24",stroke:"currentColor",strokeWidth:1.9,fill:"none",strokeLinejoin:"round",strokeLinecap:"round","aria-hidden":true},el("path",{d:path}));
const pencil="M4 20l5-1 12-12-4-4L5 15z M14 6l4 4";
const labelIcon="M3 3h8l10 10-8 8L3 11z M7 7h.1";
const closeIcon="M6 6l12 12M6 18 18 6";

export function useTagLibrary(catalog,user) {
  const key=tagKey(user);
  const [stamp,refresh]=React.useState(0);
  React.useEffect(()=>watchTags(key,()=>refresh(n=>n+1)),[key]);
  return React.useMemo(()=>documentTags(catalog,user),[catalog,key,stamp]);
}

export function TagField({language,value,onChange,disabled=false,suggestions=[],hint}) {
  const sk=language==="sk",tags=uniqueTags(value);
  const [text,set]=React.useState(""),input=React.useRef(null);
  const label=tagName(text),name=sk?"Názov štítku":"Tag name";
  const choices=uniqueTags(suggestions).filter(t=>!tags.includes(t)&&t.includes(label)).slice(0,6);
  function add(tag=label) {
    if (!tag||disabled) return;
    if (!tags.includes(tag)) onChange(uniqueTags([...tags,tag]));
    set("");
  }
  function keepFocus(e) {e.preventDefault()}
  return el("div",{className:"dt-field"},
    el("div",{className:"dt-caption"},icon(labelIcon),sk?"Štítky":"Tags"),
    hint&&el("small",null,hint),
    !!tags.length&&el("div",{className:"dt-chips"},tags.map(tag=>
      el("button",{type:"button",className:"dt-chip",key:tag,disabled,
        "aria-label":(sk?"Odobrať štítok ":"Remove tag ")+tag,
        onMouseDown:keepFocus,onClick:()=>onChange(tags.filter(t=>t!==tag))},"#"+tag,icon(closeIcon)))),
    el("div",{className:"dt-row"},
      el("input",{ref:input,type:"text","aria-label":name,placeholder:sk?"Nový štítok":"New tag",maxLength:64,
        autoComplete:"off",disabled,value:text,onChange:e=>set(e.target.value),
        onBlur:e=>{if(!e.relatedTarget?.closest(".dt-field")) add()},
        onKeyDown:e=>{
          if(e.nativeEvent.isComposing)return;
          if(e.key==="Enter"){e.preventDefault();add()}
          if(e.key==="Escape"&&text){e.preventDefault();set("")}
        }}),
      el("button",{type:"button",className:"button button-secondary",disabled:disabled||!label||tags.includes(label),
        onMouseDown:keepFocus,onClick:()=>{add();input.current?.focus()}},sk?"Pridať štítok":"Add tag")),
    tags.includes(label)&&el("small",{role:"status"},sk?"Štítok je už priradený.":"Already tagged."),
    !!choices.length&&el("div",{className:"dt-chips dt-choices"},choices.map(t=>
      el("button",{type:"button",key:t,className:"dt-choice",disabled,onMouseDown:keepFocus,
        onClick:()=>{add(t);input.current?.focus()}},"+ "+t))));
}

function PersonalTags({record,initial,storageKey,language,suggestions,close}) {
  const dialog=React.useRef(null);
  const [draft,update]=React.useState(initial),[error,fail]=React.useState("");
  const sk=language==="sk",title=React.useId();
  React.useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    node.querySelector("input")?.focus();
    return ()=>node.close();
  },[]);
  function save() {
    try {
      saveTags(storageKey,setTags(record,loadTags(storageKey),draft));
      close();
    } catch {fail(sk?"Skontrolujte povolenia úložiska prehliadača.":"Could not save tags. Check browser storage permissions.")}
  }
  return el("dialog",{ref:dialog,"aria-labelledby":title,className:"dt-dialog",onCancel:close,
    onClick:e=>{if(e.target===dialog.current)close()}},
    el("div",{className:"dt-dialog-inner"},
      el("h2",{id:title},sk?"Moje štítky":"My tags"),
      el(TagField,{language,value:draft,onChange:update,suggestions,hint:sk?
        "Tieto zmeny vidíte iba vy v tomto prehliadači a profile.":
        "Changes here are private to this browser and profile."}),
      error&&el("div",{role:"alert"},error),
      el("footer",null,
        el("button",{type:"button",className:"dt-reset",onClick:()=>update(uniqueTags(record.tags))},
          sk?"Obnoviť štítky dokumentu":"Reset to document tags"),
        el("button",{type:"button",className:"button button-secondary",onClick:close},sk?"Zrušiť":"Cancel"),
        el("button",{type:"button",className:"button button-primary",onClick:save},sk?"Uložiť štítky":"Save tags"))));
}

function TagBar({record,language,storageKey,catalog=[]}) {
  const [changes,read]=React.useState(()=>loadTags(storageKey));
  const [editing,open]=React.useState(false);
  React.useEffect(()=>watchTags(storageKey,read),[storageKey]);
  const tags=tagsOf(record,changes),sk=language==="sk";
  const shared=new Set(catalog.flatMap(doc=>doc.tags||[]));
  const suggestions=uniqueTags([...shared,...record.tags||[],...Object.values(changes).flatMap(d=>d.add)]);
  function showPersonal(tag) {
    navigate("#/library/statistics?selection=local");
    history.replaceState({...history.state,librarySelection:{key:storageKey,tag}},"");
  }
  return el("div",{className:"dt-bar"},
    !!tags.length&&el("span",{className:"dt-caption"},icon(labelIcon),sk?"Štítky":"Tags"),
    tags.map(tag=>{
      const attrs={key:tag,className:"dt-chip",title:(sk?"Štatistiky pre #":"View statistics for #")+tag};
      return shared.has(tag)?el(Link,{...attrs,href:"#/library/statistics?tag="+encodeURIComponent(tag)},"#"+tag):
        el("button",{...attrs,type:"button",onClick:()=>showPersonal(tag)},"#"+tag);
    }),
    el("button",{type:"button",className:"dt-edit","aria-haspopup":"dialog",onClick:()=>open(true)},
      icon(tags.length?pencil:labelIcon),tags.length?(sk?"Upraviť štítky":"Edit tags"):(sk?"Pridať štítky":"Add tags")),
    editing&&el(PersonalTags,{record,initial:tags,language,storageKey,suggestions,close:()=>open(false)}));
}
export function DocumentTags({record,userId,...props}) {
  const storageKey=tagKey(userId);
  return el(TagBar,{...props,key:record.id+":"+storageKey,record,storageKey});
}
