// The published crop archives store PNGs verbatim. Read the small ZIP
// directory once per page, then request just the visible PNGs. A local
// server without byte ranges may return the whole archive instead.
const directories=new Map(), samples=new WeakMap();
async function loadDirectory(url) {
  const response=await fetch(url,{headers:{Range:"bytes=-32768"}});
  if (!response.ok) throw Error("Crop archive unavailable");
  const bytes=new Uint8Array(await response.arrayBuffer());
  const view=new DataView(bytes.buffer);
  const end=bytes.length-22;
  if (view.getUint32(end,true)!==0x06054b50) throw Error("Unexpected archive");
  const files=new Map(),decoder=new TextDecoder();
  for (let p=end-view.getUint32(end+12,true);p<end;) {
    if (view.getUint32(p,true)!==0x02014b50) throw Error("Unexpected directory");
    const n=view.getUint16(p+28,true),extra=view.getUint16(p+30,true);
    const name=decoder.decode(bytes.subarray(p+46,p+46+n));
    if (view.getUint16(p+10,true)===0) files.set(name,{
      offset:view.getUint32(p+42,true),size:view.getUint32(p+20,true),n
    });
    p+=46+n+extra+view.getUint16(p+32,true);
  }
  return {files,full:response.status===200?bytes:null};
}

export async function storedCrop({crop_archive:path,crop_member:name}) {
  const url=new URL("../library/tranchedino/"+path,import.meta.url);
  if (!directories.has(path)) {
    directories.set(path,loadDirectory(url).catch(error=>{directories.delete(path);throw error}));
  }
  const {files,full}=await directories.get(path);
  const {offset,size,n}=files.get(name)||{};
  if (!size) throw Error("Missing crop");
  const end=offset+30+n+size;
  let bytes=full?.subarray(offset,end);
  if (!bytes) {
    const response=await fetch(url,{headers:{Range:"bytes="+offset+"-"+(end-1)}});
    if (!response.ok) throw Error("Crop unavailable");
    bytes=new Uint8Array(await response.arrayBuffer());
    if (response.status===200) bytes=bytes.subarray(offset,end);
  }
  const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (header.getUint32(0,true)!==0x04034b50||header.getUint16(28,true)!==0||
      new TextDecoder().decode(bytes.subarray(30,30+n))!==name) throw Error("Unexpected crop");
  return new Blob([bytes.subarray(30+n)],{type:"image/png"});
}

const targets=new WeakMap();
async function draw(canvas,hit) {
  const {row,image}=hit;
  let source,box=row.box;
  if (row.crop) {
    try {
      if (!samples.has(row)) samples.set(row,storedCrop(row.crop));
      source=await createImageBitmap(await samples.get(row));
      box=[0,0,1,1];
    } catch { samples.delete(row); }
  }
  // Encrypted letters, workspace documents and revised bounds use the scan.
  if (!source) {
    if (!box||!image||targets.get(canvas)!==hit) return;
    source=new Image();
    source.src=image;
    await source.decode();
  }
  if (targets.get(canvas)!==hit) {
    source.close?.();
    return;
  }
  const [x,y,w,h]=box;
  const width=source.width*w,height=source.height*h;
  const scale=Math.min(300/width,112/height,2);
  canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  const context=canvas.getContext("2d");
  context.imageSmoothingQuality="high";
  context.drawImage(source,source.width*x,source.height*y,width,height,0,0,canvas.width,canvas.height);
  source.close?.();
  canvas.dataset.ready="true";
}

// Share one visibility observer even when all results are on the page.
let observer;
function show(canvas) {
  const hit=targets.get(canvas);
  if (!hit) return;
  observer?.unobserve(canvas);
  draw(canvas,hit).catch(()=>{if(targets.get(canvas)===hit) canvas.hidden=true});
}
export function observeCrop(canvas,hit) {
  targets.set(canvas,hit);
  canvas.hidden=false;
  canvas.width=1;
  delete canvas.dataset.ready;
  if (window.IntersectionObserver) {
    observer??=new IntersectionObserver(entries=>{
      for (const entry of entries) if(entry.isIntersecting) show(entry.target);
    },{rootMargin:"180px"});
    observer.observe(canvas);
  } else show(canvas);
  return ()=>{targets.delete(canvas);observer?.unobserve(canvas)};
}
