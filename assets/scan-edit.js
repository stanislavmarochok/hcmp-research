import {r as React} from "./index-CWRCWwTA.js?rev=2464deb2123a";

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function moveBoxes(boxes,dx,dy){
  const x=clamp(dx,-Math.min(...boxes.map(b=>b.x)),1-Math.max(...boxes.map(b=>b.x+b.w)));
  const y=clamp(dy,-Math.min(...boxes.map(b=>b.y)),1-Math.max(...boxes.map(b=>b.y+b.h)));
  return new Map(boxes.map(box=>[box.id,{x:box.x+x,y:box.y+y}]));
}
function resizeBox(box,handle,dx,dy,min){
  const {x,y,w,h}=box;
  const left=handle.includes("w")?clamp(x+dx,0,x+w-Math.min(w,min.x)):x;
  const top=handle.includes("n")?clamp(y+dy,0,y+h-Math.min(h,min.y)):y;
  const right=handle.includes("e")?clamp(x+w+dx,x+Math.min(w,min.x),1):x+w;
  const bottom=handle.includes("s")?clamp(y+h+dy,y+Math.min(h,min.y),1):y+h;
  return {x:left,y:top,w:right-left,h:bottom-top};
}

// Place a new box in the visible portion of the scan at any magnification.
export function insertBox(event,add){
  const viewport=event.currentTarget.closest(".ap-document").querySelector(".scan-viewport");
  if(!viewport)return;
  const rect=viewport.querySelector(".annotation-image").getBoundingClientRect();
  const view=viewport.getBoundingClientRect();
  const w=Math.min(.15,.25*view.width/rect.width),h=Math.min(.08,.14*view.height/rect.height);
  const x=clamp((view.left+view.width/2-rect.left)/rect.width-w/2,0,1-w);
  const y=clamp((view.top+view.height/2-rect.top)/rect.height-h/2,0,1-h);
  viewport.focus({preventScroll:true});
  add({x,y,w,h});
}

function position(event,rect){
  return {x:clamp((event.clientX-rect.left)/rect.width,0,1),y:clamp((event.clientY-rect.top)/rect.height,0,1)};
}
function preview(event,drag){
  const {start,rect,handle,box,items}=drag;
  const point=position(event,rect);
  const dx=point.x-start.x,dy=point.y-start.y;
  if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<3)return null;
  if(items)return {updates:moveBoxes(items,dx,dy)};
  if(handle){
    const changed=resizeBox(box,handle,dx,dy,{x:5/rect.width,y:5/rect.height});
    return {updates:new Map([[box.id,changed]])};
  }
  if(Math.abs(dx)*rect.width<3||Math.abs(dy)*rect.height<3)return null;
  return {region:{x:Math.min(start.x,point.x),y:Math.min(start.y,point.y),w:Math.abs(dx),h:Math.abs(dy)}};
}

// Preview a gesture against its starting rectangle. Commit once on pointer-up
// so a complete drag, including all descendants, is one undo step.
export function useScanEdit(editor){
  const pointer=React.useRef(null);
  const [draft,show]=React.useState(null);
  const mode=editor?.mode;
  function cancel(){pointer.current=null;show(null)}
  function start(e){
    if(pointer.current||![0,1].includes(e.button)||editor.busy)return;
    const view=e.currentTarget,scan=view.querySelector(".annotation-image");
    view.focus({preventScroll:true});
    const pan=mode==="pan"||e.button===1;
    const rect=scan.getBoundingClientRect();
    const drag={id:e.pointerId,x:e.clientX,y:e.clientY,rect,start:position(e,rect),toggle:e.ctrlKey||e.shiftKey||e.metaKey};
    if(pan)drag.pan={x:view.scrollLeft,y:view.scrollTop};
    else {
      if(!scan.contains(e.target))return;
      const id=e.target.closest("[data-box-id]")?.dataset.boxId;
      const box=editor.annotations.find(item=>item.id===id);
      if(mode==="draw")drag.draw=true;
      else if(mode==="multi"&&!box)drag.area=true;
      else if(box){
        if((drag.toggle||mode==="multi")&&editor.multiple){editor.onPick(id,true);return}
        const selected=editor.selected.has(id);
        if(!selected)editor.onPick(id);
        if(editor.locked.has(id))return;
        drag.handle=e.target.dataset.handle;
        if(drag.handle)drag.box=box;
        else {
          drag.items=editor.boxesToMove(selected?editor.selected:new Set([id]));
          if(!drag.items.length)return;
        }
      }else{editor.onPick("");return}
    }
    e.preventDefault();
    pointer.current=drag;
    view.setPointerCapture(e.pointerId);
  }
  function move(e){
    const drag=pointer.current;
    if(drag?.id!==e.pointerId)return;
    if(drag.pan){
      e.currentTarget.scrollLeft=drag.pan.x+drag.x-e.clientX;
      e.currentTarget.scrollTop=drag.pan.y+drag.y-e.clientY;
    }else show(preview(e,drag));
  }
  function end(e){
    const drag=pointer.current;
    if(drag?.id!==e.pointerId)return;
    cancel();
    if(drag.pan||editor.busy)return;
    const result=preview(e,drag);
    if(result?.updates)editor.onGeometry(result.updates);
    else if(result?.region){
      if(drag.draw)editor.onDraw(result.region);
      if(drag.area)editor.onArea(result.region,drag.toggle);
    }
  }
  const interaction=editor&&{"data-tool":mode,onPointerDown:start,onPointerMove:move,onPointerUp:end,
    onPointerCancel:cancel,onLostPointerCapture:cancel,onKeyDownCapture:e=>{
      if(e.key==="Escape"&&pointer.current){cancel();e.stopPropagation()}
    }};
  return {draft,interaction};
}

export function boxStyle(box,draft){
  const {x,y,w,h}={...box,...draft?.updates?.get(box.id)};
  return {left:x*100+"%",top:y*100+"%",width:w*100+"%",height:h*100+"%"};
}
export function EditOverlay({editor,draft}){
  const el=React.createElement, box=editor.active;
  if(draft?.region)return el("span",{className:"contribution-box contribution-preview"+(editor.mode==="multi"?" is-marquee":""),style:boxStyle(draft.region)});
  if(!box||editor.locked.has(box.id)||editor.mode!=="select")return null;
  return el("div",{className:"annotation-handles",style:boxStyle(box,draft),"data-box-id":box.id,"aria-hidden":true},
    ["nw","n","ne","e","se","s","sw","w"].map(side=>el("span",{key:side,className:"annotation-handle handle-"+side,"data-handle":side})));
}
