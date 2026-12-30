import {useScanEdit,boxStyle,EditOverlay} from "./scan-edit.js?rev=3acda9015129";
import {r as React, S as Link, z as useTooltip, ScanViewer, scanCopy} from "./index-CWRCWwTA.js?rev=3acda9015129";
import {readingIssue} from "./key-readings.js?rev=3acda9015129";
import {category,warning} from "./key-transcription.js?rev=3acda9015129";

const el=React.createElement;
const bounds=(obj,w,h)=>{
  const [x,y,right,bottom]=obj.bbox_xyxy;
  return [x/w,y/h,(right-x)/w,(bottom-y)/h];
};

export function KeyPreview({tree,image,width,height,language,selected,locate,pick,title,libraryShapes,editor}) {
  const {draft,interaction}=useScanEdit(editor);
  const hover=useTooltip();
  const [loaded,setLoaded]=React.useState(null);
  React.useEffect(()=>{
    const scan=new Image();
    scan.onload=scan.onerror=()=>setLoaded(image);
    scan.src=image;
    return ()=>{scan.onload=scan.onerror=null;};
  },[image]);
  const sk=language==="sk";
  const record={image,kind:"key",title:{[language]:title},metadata:{sourceSize:[width,height]}};
  const target=tree.nodes.get(locate?.id)?.obj;
  const focus=React.useMemo(()=>target?.bbox_xyxy && bounds(target,width,height),[locate,width,height,target?.id]);
  const [dismissed,dismiss]=React.useState(null);
  const pinned=!editor&&locate && locate!==dismissed && selected?.id===locate.id && libraryShapes?.has(selected.id);
  const index=editor?null:pinned ? tree.sequence.indexOf(selected) : hover.preview;
  const current=tree.sequence[index];
  const info=current && tree.nodes.get(current.id);
  const shape=libraryShapes?.get(current?.id);
  function close(){dismiss(locate);hover.close();}
  const boxes=React.useMemo(()=>tree.sequence.map((obj,index)=>{
    if(!obj.bbox_xyxy)return null;
    const node=tree.nodes.get(obj.id);
    const [x,y,w,h]=bounds(obj,width,height);
    const name=[node.name,node.value].filter(Boolean).join(" · ");
    const active=editor?editor.selected.has(obj.id):selected?.id===obj.id;
    return el("button",{key:obj.id,type:"button",className:"scan-box scan-box-"+node.kind+(active?" active":""),
      style:boxStyle({id:obj.id,x,y,w,h},draft),"data-locked":editor?.locked.has(obj.id),
      "data-annotation-index":index,"data-box-id":obj.id,"data-issue":category(readingIssue(obj))||undefined,
      "aria-pressed":active,"aria-label":name,tabIndex:active||(!selected&&!index)?0:-1,
      onClick:e=>{if(editor){if(!e.detail)editor.onPick(obj.id);return}hover.close();pick(obj.id);},onMouseEnter:()=>{if(!editor&&!pinned)hover.show(index);},onMouseLeave:hover.release,
      onFocus:()=>!editor&&hover.show(index),onBlur:hover.release});
  }),[tree,width,height,selected,pick,pinned,editor,draft]);
  return el("div",{className:"ap-scan kr-preview"+(loaded===image?"":" scan-pending"),onKeyDown:e=>{if(e.key==="Escape")close();}},
    el(ScanViewer,{record,language,copy:scanCopy[language],ctrlZoom:true,focusBox:focus,autoZoom:!editor,interaction,
      tooltipIndex:index,tooltipHover:hover,
      tooltip:info && (shape ? el("div",{className:"scan-tooltip scan-tooltip-interactive kr-symbol-popover"},
        el(Link,{href:"#/library/symbols/"+shape.id,target:"_blank",rel:"noopener"},
          el("strong",null,shape.title[language]),
          el("span",null,shape.code," · ",sk?"Knižnica symbolov ↗":"Symbol library ↗")),
        el("button",{type:"button","aria-label":sk?"Zavrieť":"Close",onClick:close},"×")) :
        el("div",{className:"scan-tooltip",role:"tooltip"},
        el("span",null,info.parent?.name || (sk?"Sekcia":"Section")),
        el("strong",null,[info.name,info.value].filter(Boolean).join(" · ")),
        warning(readingIssue(current),sk,true)))
    },boxes,editor&&el(EditOverlay,{editor,draft})));
}

// Only move the opposite pane, and only when its matching row or box is outside view.
function reveal(view,target,inset=0) {
  if (!view || !target) return;
  const frame=view.getBoundingClientRect(),box=target.getBoundingClientRect();
  if (box.top<frame.top+inset || box.bottom>frame.top+view.clientHeight)
    view.scrollTop+=box.top-frame.top-(view.clientHeight-box.height-inset)/2;
  if (box.left<frame.left || box.right>frame.left+view.clientWidth)
    view.scrollLeft+=box.left-frame.left-(view.clientWidth-box.width)/2;
}

// Keep transient highlights separate from selection and from the exported annotations.
export function useReadingHover(tree,enabled) {
  const root=React.useRef(null);
  React.useEffect(()=>{
    const layout=root.current;
    if (!enabled || !layout) return;
    let marked=[],previous=null;
    function clear() {
      for (const item of marked) item.removeAttribute("data-linked");
      marked=[];
      previous=null;
    }
    function mark(selector) {
      const item=layout.querySelector(selector);
      if (item) { item.dataset.linked="true";marked.push(item); }
      return item;
    }
    function over(event) {
      if(event.pointerType==="touch" || event.buttons) return;
      const item=event.target.closest("[data-box-id],[data-element],[data-pair]");
      if (item===previous) return;
      clear();
      if (!item) return;
      previous=item;
      const {boxId,element,pair}=item.dataset;
      if (boxId && layout.querySelector(".scan-viewport[data-focusing]")) return;
      const node=tree.nodes.get(boxId || element || pair);
      if (!node || node.kind==="section") return;
      const entry=node.kind==="pair"?node:node.parent;
      if (!entry) return;
      const id=CSS.escape(entry.obj.id);
      const row=mark('.kr-row[data-pair="'+id+'"]');
      const box=mark('.ap-scan button[data-box-id="'+id+'"]');
      let target=box;
      if (node.kind==="element") {
        const child=CSS.escape(node.obj.id);
        mark('.kr-token[data-element="'+child+'"]');
        target=mark('.ap-scan button[data-box-id="'+child+'"]');
      }
      if (boxId) reveal(layout.querySelector(".kr-list"),row,38);
      else if (!layout.querySelector(".scan-viewport[data-focusing]"))
        reveal(layout.querySelector(".scan-viewport,.annotation-viewport"),target);
    }
    layout.addEventListener("pointerover",over);
    layout.addEventListener("pointerleave",clear);
    layout.addEventListener("focusin",over);
    layout.addEventListener("focusout",clear);
    return ()=>{
      clear();
      layout.removeEventListener("pointerover",over);
      layout.removeEventListener("pointerleave",clear);
      layout.removeEventListener("focusin",over);
      layout.removeEventListener("focusout",clear);
    };
  },[tree,enabled]);
  return root;
}
