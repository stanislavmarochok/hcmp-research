import {r as React} from "./index-CWRCWwTA.js?rev=fd7b19396f83";

// The shared viewer owns the zoom controls. For an explicit selection, choose
// the largest step that still fits the whole object and animate both axes.
export function useScanFocus(viewRef, imageRef, box, autoZoom, steps, zoom, setZoom) {
  const pending=React.useRef(null);
  const motion=React.useRef(null);
  const reveal=React.useRef(new URLSearchParams(location.search).has("element"));
  React.useEffect(()=>{
    if (!box || !autoZoom || !reveal.current) return;
    const frame=requestAnimationFrame(()=>{
      const view=viewRef.current;
      if (!view) return;
      reveal.current=false;
      const rect=view.getBoundingClientRect();
      if (rect.bottom>innerHeight || rect.top<70)
        view.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    });
    return ()=>cancelAnimationFrame(frame);
  },[box,autoZoom]);
  React.useLayoutEffect(()=>{
    const view=viewRef.current, image=imageRef.current;
    if (!box || !view || !image) return;
    const [x,y,w,h]=box;
    const from=image.getBoundingClientRect();
    motion.current?.cancel();
    const limit=Math.min(.8*view.clientWidth/(image.offsetWidth*w),
                         .7*view.clientHeight/(image.offsetHeight*h))*steps[zoom];
    const target=autoZoom ? Math.max(0,steps.findLastIndex(step=>step<=limit)) : zoom;
    pending.current={from,target,x:x+w/2,y:y+h/2};
    if (zoom!==target) setZoom(target);
  },[box]);
  React.useLayoutEffect(()=>{
    const request=pending.current;
    if (!request || request.target!==zoom) return;
    pending.current=null;
    const view=viewRef.current, image=imageRef.current;
    const {from,x,y}=request;
    view.scrollLeft=image.offsetLeft+x*image.offsetWidth-view.clientWidth/2;
    view.scrollTop=image.offsetTop+y*image.offsetHeight-view.clientHeight/2;
    if (!autoZoom || !from.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to=image.getBoundingClientRect();
    const dx=from.left-to.left,dy=from.top-to.top;
    if (!to.width || Math.abs(dx)+Math.abs(dy)+Math.abs(from.width-to.width)<2) return;
    view.dataset.focusing="true";
    const animation=image.animate([
      {transform:"translate("+dx+"px,"+dy+"px) scale("+from.width/to.width+")"},
      {transform:"none"}
    ],{duration:380,easing:"cubic-bezier(.22,.72,.24,1)"});
    motion.current=animation;
    const interrupt=()=>animation.cancel();
    const events=["pointerdown","wheel","keydown"];
    for (const event of events) view.addEventListener(event,interrupt,{passive:true});
    function finish() {
      for (const event of events) view.removeEventListener(event,interrupt);
      if (motion.current===animation) {
        motion.current=null;
        delete view.dataset.focusing;
        view.dispatchEvent(new Event("scroll"));
      }
    }
    animation.onfinish=animation.oncancel=finish;
    return interrupt;
  },[box,zoom]);
}
