import {r as React, z as useTooltip, ScanViewer, scanCopy} from "./index-CWRCWwTA.js?rev=46c1b8da3bef";
import {readingIssue} from "./key-readings.js?rev=46c1b8da3bef";
import {category,warning} from "./key-transcription.js?rev=46c1b8da3bef";

const el=React.createElement;
const bounds=(obj,w,h)=>{
  const [x,y,right,bottom]=obj.bbox_xyxy;
  return [x/w,y/h,(right-x)/w,(bottom-y)/h];
};

// Use the home slider's viewer in browse mode. The editor keeps its geometry tools.
export function KeyPreview({tree,image,width,height,language,selected,locate,select,title}) {
  const hover=useTooltip();
  const sk=language==="sk";
  const record={image,kind:"key",title:{[language]:title},metadata:{sourceSize:[width,height]}};
  const focus=React.useMemo(()=>{
    const target=tree.nodes.get(locate?.id)?.obj;
    return target && bounds(target,width,height);
  },[locate,width,height,tree]);
  const current=tree.sequence[hover.preview];
  const info=current && tree.nodes.get(current.id);
  const boxes=React.useMemo(()=>tree.sequence.map((obj,index)=>{
    const node=tree.nodes.get(obj.id);
    const [x,y,w,h]=bounds(obj,width,height);
    const name=[node.name,node.value].filter(Boolean).join(" · ");
    const active=selected?.id===obj.id;
    return el("button",{key:obj.id,type:"button",className:"scan-box scan-box-"+node.kind+(active?" active":""),
      style:{left:x*100+"%",top:y*100+"%",width:w*100+"%",height:h*100+"%"},
      "data-annotation-index":index,"data-box-id":obj.id,"data-issue":category(readingIssue(obj))||undefined,
      "aria-pressed":active,"aria-label":name,tabIndex:active||(!selected&&!index)?0:-1,
      onClick:()=>select(obj.id),onMouseEnter:()=>hover.show(index),onMouseLeave:hover.release,
      onFocus:()=>hover.show(index),onBlur:hover.close,onKeyDown:event=>{if(event.key==="Escape")hover.close();}});
  }),[tree,width,height,selected,select]);
  return el("div",{className:"ap-scan kr-preview"},
    el(ScanViewer,{record,language,copy:scanCopy[language],ctrlZoom:true,focusBox:focus,
      tooltipIndex:hover.preview,tooltipHover:hover,
      tooltip:info && el("div",{className:"scan-tooltip",role:"tooltip"},
        el("span",null,info.parent?.name || (sk?"Sekcia":"Section")),
        el("strong",null,[info.name,info.value].filter(Boolean).join(" · ")),
        warning(readingIssue(current),sk,true))
    },boxes));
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
      else reveal(layout.querySelector(".scan-viewport,.annotation-viewport"),target);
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
