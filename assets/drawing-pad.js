// Coordinates and pen widths use the same units on touch screens and desktops.
export const size=640;
function segment(context,a,b,width) {
  context.fillStyle=context.strokeStyle="#142920";
  context.lineCap=context.lineJoin="round";
  context.lineWidth=width;
  context.beginPath();
  if(!a){
    context.arc(b.x,b.y,width/2,0,Math.PI*2);
    context.fill();
  }else{
    context.moveTo(a.x,a.y);
    context.lineTo(b.x,b.y);
    context.stroke();
  }
}

export function attachPad(canvas,notify) {
  const context=canvas.getContext("2d");
  let pen=10,lines=[],future=[],pointer=null;
  function refresh(){
    context.clearRect(0,0,size,size);
    for (const {points,width,base} of lines){
      if(base)context.putImageData(base,0,0);
      else points.forEach((point,i)=>segment(context,points[i-1],point,width));
    }
    notify({ink:lines.length>0,redo:future.length>0,drawing:false});
  }
  function append(event) {
    const rect=canvas.getBoundingClientRect();
    const line=lines.at(-1);
    const events=event.getCoalescedEvents?.();
    for(const e of events?.length?events:[event]){
      const x=(e.clientX-rect.left)*size/rect.width,y=(e.clientY-rect.top)*size/rect.height;
      const last=line.points.at(-1);
      if(last && last.x===x && last.y===y)continue;
      const point={x,y};
      segment(context,last,point,line.width);
      line.points.push(point);
    }
  }
  function down(event) {
    if(pointer!==null||event.button!==0||canvas.getAttribute("aria-disabled")==="true")return;
    event.preventDefault();
    canvas.focus({preventScroll:true});
    pointer=event.pointerId;
    canvas.setPointerCapture(pointer);
    lines.push({width:pen,points:[]});
    future=[];
    append(event);
    notify({ink:true,redo:false,drawing:true});
  }
  function move(event){if(pointer===event.pointerId)append(event);}
  function end(event){
    if(pointer!==event.pointerId)return;
    if(event.type==="pointerup")append(event);
    pointer=null;
    notify({ink:true,redo:false,drawing:false});
  }
  const handlers={pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end};
  for(const [name,handler] of Object.entries(handlers))canvas.addEventListener(name,handler);
  return {
    load(bitmap){
      const ratio=Math.min(1,size/bitmap.width,size/bitmap.height);
      const w=bitmap.width*ratio,h=bitmap.height*ratio;
      context.drawImage(bitmap,(size-w)/2,(size-h)/2,w,h);
      const base=context.getImageData(0,0,size,size);
      const pixels=base.data;
      for(let i=0;i<pixels.length;i+=4)
        if(pixels[i]===255&&pixels[i+1]===255&&pixels[i+2]===255)pixels[i+3]=0;
      lines=[{base}];refresh();
    },
    width(value){pen=value;},
    undo(){if(lines.length && pointer===null){future.push(lines.pop());refresh();}},
    redo(){if(future.length && pointer===null){lines.push(future.pop());refresh();}},
    clear(){if(pointer===null){lines=[];future=[];refresh();}},
    async image(){
      if(!lines.length || pointer!==null)throw Error("Empty drawing");
      // Take the bounds of actual ink, including strokes clipped at the canvas edge.
      const pixels=context.getImageData(0,0,size,size).data;
      let left=size,top=size,right=-1,bottom=-1;
      for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(pixels[(y*size+x)*4+3]){
        left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
      }
      if(right<left)throw Error("Empty drawing");
      const crop=document.createElement("canvas");
      const pad=16;
      crop.width=right-left+1+2*pad;
      crop.height=bottom-top+1+2*pad;
      const ctx=crop.getContext("2d");
      ctx.fillStyle="#fff";ctx.fillRect(0,0,crop.width,crop.height);
      ctx.drawImage(canvas,pad-left,pad-top);
      const png=await new Promise(resolve=>crop.toBlob(resolve,"image/png"));
      if(!png)throw Error("PNG encoding failed");
      return {png,width:crop.width,height:crop.height};
    },
    destroy(){
      for(const [name,handler] of Object.entries(handlers))canvas.removeEventListener(name,handler);
    }
  };
}
