import {r as React} from "./index-CWRCWwTA.js?rev=1f8dd74cc9df";
import {readingIssue} from "./key-readings.js?rev=1f8dd74cc9df";
import {warning} from "./key-transcription.js?rev=1f8dd74cc9df";

import {fold} from "./annotation-order.js?rev=1f8dd74cc9df";

const el=React.createElement;
const paths = {
  section:"M2 4h6l2 2h8v10H2z",
  pair:"M8 5H3v10h5m4-10h5v10h-5M6 10h8m-2-2 2 2-2 2",
  element:"M4 4h12v12H4z",
  chevron:"m7 4 6 6-6 6",
  search:"M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0zm-2 4 5 5",
  tree:"M4 3v12h5m-5-9h5m1-2h7v4h-7zm0 9h7v4h-7z"
};
const icon=name=>el("svg",{viewBox:"0 0 20 20",width:16,height:16,fill:"none",stroke:"currentColor",
  strokeWidth:1.6,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},el("path",{d:paths[name]}));
export function ObjectTree({tree,selected,pick,language,tools,editor,closeTree}) {
  const sk=language==="sk",t=(a,b)=>sk?b:a;
  const {nodes,roots}=tree;
  const [query,search]=React.useState("");
  const [expanded,expand]=React.useState(()=>{
    const first=roots.find(n=>n.obj.section_type==="alphabet") || roots.find(n=>n.children.length);
    return new Set([first?.obj.id,first?.children[0]?.obj.id]);
  });
  const title=t("Objects","Objekty");
  const list=React.useRef(null);
  const active=selected?.id;
  const [drag,setDrag]=React.useState(null);
  const [notice,setNotice]=React.useState("");
  const moving=editor?.canReparent && !editor.busy;
  const parent=nodes.get(active)?.parent;
  const canChoose=moving && editor.canReparent(editor.selected,"");
  const destinations=canChoose ? tree.sequence.filter(obj=>
    obj.id===parent?.obj.id || obj.kind!=="element" && editor.canReparent(editor.selected,obj.id)) : [];
  const top=t("Top level","Najvyššia úroveň");
  React.useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>setNotice(""),3500);
    return ()=>clearTimeout(timer);
  },[notice]);
  function reveal(ids){
    search("");
    expand(previous=>{
      const next=new Set(previous);
      for(const id of ids)for(let n=nodes.get(id);n;n=n.parent)next.add(n.obj.id);
      return next;
    });
  }
  function assign(){
    const {moved,annotations}=editor.onAssign();
    if(moved.length)reveal(new Set(moved.map(box=>box.parent)));
    setNotice({annotations,message:moved.length?t("Objects moved","Presunuté objekty")+" · "+moved.length:
      t("No changes needed","Bez zmien")});
  }
  function move(ids,target){
    editor.onReparent(ids,target);
    reveal([target]);
    setNotice("");
    list.current.focus({preventScroll:true});
  }
  function drop(event,id,commit=false){
    if(!drag||!editor.canReparent(drag,id))return;
    event.preventDefault();
    event.dataTransfer.dropEffect="move";
    if(commit){move(drag,id);setDrag(null)}
  }
  const term=fold(query.trim());
  const shown=new Set();
  if (term) for (const n of nodes.values()) {
    if (n.search.includes(term)) {
      for(let a=n;a;a=a.parent) shown.add(a);
      const includeChildren=node=>{shown.add(node);node.children.forEach(includeChildren);};
      includeChildren(n);
    }
  }
  React.useEffect(()=>{
    if (!active) return;
    if (term && !shown.has(nodes.get(active))) search("");
    expand(previous=>{
      const next=new Set(previous);
      for(let n=nodes.get(active)?.parent;n;n=n.parent) next.add(n.obj.id);
      return next;
    });
  },[active,parent?.obj.id,parent?.parent?.obj.id]);
  React.useLayoutEffect(()=>{
    const container=list.current,row=container.querySelector('[aria-current="true"]');
    if (!row) return;
    const rect=row.getBoundingClientRect(),bounds=container.getBoundingClientRect();
    if (rect.top<bounds.top || rect.bottom>bounds.bottom)
      container.scrollTop+=rect.top-bounds.top-(bounds.height-rect.height)/2;
  },[active,expanded,term]);
  function toggle(id) {
    const next=new Set(expanded);
    if (!next.delete(id)) next.add(id);
    expand(next);
  }
  function keyboard(event) {
    const buttons=[...list.current.querySelectorAll(".ot-pick")];
    const index=buttons.indexOf(event.target);
    if(index<0) return;
    const n=nodes.get(event.target.dataset.id);
    const open=expanded.has(n.obj.id);
    const focus={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:buttons.length-1};
    if (event.key in focus) buttons[focus[event.key]]?.focus();
    else if (event.key==="ArrowRight" && n.children.length) {
      if (!open && !term) toggle(n.obj.id);
      else buttons[index+1]?.focus();
    } else if (event.key==="ArrowLeft") {
      if (open && !term) toggle(n.obj.id);
      else buttons.find(b=>b.dataset.id===n.parent?.obj.id)?.focus();
    } else return;
    event.preventDefault();
  }
  function branch(items) {
    return el("ul",null,items.filter(n=>!term || shown.has(n)).map(n=>{
      const {obj,children,name,kind}=n;
      const open=!!term || expanded.has(obj.id);
      const full=name+(n.value?" · "+n.value:"");
      return el("li",{key:obj.id},
        el("div",{className:"ot-line","data-kind":kind,"data-selected":editor?.selected.has(obj.id)??active===obj.id,
          "data-target":drag && editor.canReparent(drag,obj.id) || undefined,
          onDragOver:e=>drop(e,obj.id),onDrop:e=>drop(e,obj.id,true)},
          children.length ? el("button",{type:"button",className:"ot-expand",disabled:!!term,
            "aria-label":(open?t("Collapse","Zbaliť"):t("Expand","Rozbaliť"))+" "+name,
            "aria-expanded":open,onClick:()=>toggle(obj.id)},icon("chevron")) : el("span",{className:"ot-indent"}),
          el("button",{type:"button",className:"ot-pick",title:full+" · "+obj.id,
            "data-id":obj.id,"aria-current":active===obj.id?"true":undefined,
            draggable:!!moving && editor.canReparent(new Set([obj.id]),""),
            onDragStart:e=>{
              const ids=editor.selected.has(obj.id)?editor.selected:new Set([obj.id]);
              if(!editor.canReparent(ids,"")){e.preventDefault();return}
              setDrag(ids);
              e.dataTransfer.effectAllowed="move";
              e.dataTransfer.setData("text/plain",obj.id);
            },onDragEnd:()=>setDrag(null),
            onClick:e=>{if (children.length && !open) toggle(obj.id);pick(obj.id,editor?.multiple&&(e.ctrlKey||e.shiftKey||e.metaKey));}},
            icon(kind),el("span",{className:"ot-label"},name),
            n.value && el("strong",null,n.value),
            warning(readingIssue(obj),sk),
            kind==="section" ? el("small",null,editor?.canReparent?"#"+n.number+" · ":"",children.length) :
              kind==="pair" && el("small",null,"#"+n.number)),
          editor?.onLock&&el("button",{type:"button",className:"ot-lock",title:obj.locked?editor.copy.unlock:editor.copy.lock,
            "aria-label":obj.locked?editor.copy.unlock:editor.copy.lock,"aria-pressed":!!obj.locked,
            disabled:!obj.locked&&editor.locked.has(obj.id),onClick:()=>editor.onLock(new Set([obj.id]))},
            el(editor.locked.has(obj.id)?editor.Lock:editor.Unlock,{size:14}))),
        children.length>0 && open && branch(children));
    }));
  }
  return el("nav",{className:"ot-tree","aria-label":t("Annotation hierarchy","Hierarchia anotácií")},
    el("div",{className:"ot-head"},icon("tree"),el("strong",null,title),el("small",null,nodes.size)),
    tools?.(closeTree),
    editor?.onAssign && el("button",{type:"button",className:"ot-assign",disabled:editor.busy||!nodes.size,
      title:t("Assign elements to pairs and pairs to sections by box center",
        "Priradiť prvky k dvojiciam a dvojice k sekciám podľa stredu rámčeka"),
      onClick:assign},icon("tree"),t("Auto-assign parents","Automaticky priradiť")),
    editor?.canReparent && el("div",{className:"ot-move"},
      drag ? el("div",{className:"ot-root",onDragOver:e=>drop(e,""),onDrop:e=>drop(e,"",true)},
        t("Drop here for top level","Presunúť na najvyššiu úroveň")) :
      canChoose ? el("label",null,t("Move to","Presunúť do"),
        el("select",{value:active?parent?.obj.id||"":":choose",onChange:e=>move(editor.selected,e.target.value)},
          !active && el("option",{value:":choose",disabled:true},editor.copy.changeParent),
          el("option",{value:""},top),
          destinations.map(obj=>{
            const node=nodes.get(obj.id);
            return el("option",{key:obj.id,value:obj.id},
              editor.copy[obj.kind]+" #"+node.number+(node.name!==editor.copy[obj.kind]?" · "+node.name:""));
          }))) :
      el("span",null,t("Select or drag an object to move it","Vyberte alebo presuňte objekt myšou"))),
    notice && notice.annotations===editor?.annotations && el("div",{role:"status",className:"ot-notice"},notice.message),
    el("label",{className:"ot-search"},icon("search"),el("input",{type:"search",value:query,
      placeholder:t("Find text, symbol or ID","Text, symbol alebo ID"),
      "aria-label":t("Search objects","Hľadať objekty"),onChange:e=>search(e.target.value)})),
    el("div",{className:"ot-tools"},
      el("button",{type:"button",onClick:()=>{search("");expand(new Set(nodes.keys()));}},t("Expand all","Rozbaliť všetko")),
      el("button",{type:"button",onClick:()=>{search("");expand(new Set());}},t("Collapse all","Zbaliť všetko"))),
    el("div",{className:"ot-list",ref:list,tabIndex:-1,onKeyDown:keyboard},
      !nodes.size?el("p",null,t("No objects yet.","Zatiaľ bez objektov.")):term && !shown.size ? el("p",null,t("No matching objects","Žiadne zodpovedajúce objekty")) : branch(roots)));
}
