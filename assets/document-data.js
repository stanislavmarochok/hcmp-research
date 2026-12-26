// The library editor stores normalized XYWH. Archival pages use half-open pixel XYXY.
export function workspaceInput(source, kind) {
  if (source?.schema_version==="hcmp.annotation.v1") {
    if (kind!=="key") throw Error("invalidImportType");
    const {width,height}=source.image;
    if (!(width>0 && height>0) || source.image.coordinate_system!=="pixel_xyxy_half_open") throw Error("invalidImport");
    const annotations=[...source.sections,...source.entries,...source.elements].map(item=>{
      const [x,y,right,bottom]=item.bbox_xyxy;
      const type=item.kind==="entry"?"pair":item.kind;
      const box={id:item.id,type,parent:item.parent_id,x:x/width,y:y/height,w:(right-x)/width,h:(bottom-y)/height};
      if (type==="pair") {
        const children=source.elements.filter(e=>e.parent_id===item.id);
        const span=axis=>{
          const centers=children.map(e=>(e.bbox_xyxy[axis]+e.bbox_xyxy[axis+2])/2);
          return Math.max(...centers)-Math.min(...centers);
        };
        box.orientation=span(1)>=span(0)?"vertical":"horizontal";
      } else if (type==="element") {
        if (item.element_type!=="unknown") box.elementType=item.element_type;
        if (item.semantic_role==="null_symbol") box.tokenKind="null";
        box.transcription=item.transcription;
      } else if (type==="section") box.caption=item.section_type;
      return box;
    });
    return {version:1,kind,annotations};
  }
  if (source?.kind && source.kind!==kind) throw Error("invalidImportType");
  if (kind==="key" && Array.isArray(source?.images) && Array.isArray(source.categories)) {
    return {...source,categories:source.categories.map(c=>c.name==="entry"?{...c,name:"pair"}:c)};
  }
  return source;
}

export function importedBoxes(source,kind,pageId,parse) {
  const data=workspaceInput(source,kind);
  const rows=Array.isArray(data)?data:data.annotations;
  const clean=rows.map(row=>{
    if (!(row.symbol || row.symbolCode || row.symbol_id || row.elementType==="symbol")) return row;
    return {...row,symbol:"",symbolCode:"",elementType:"symbol",variants:[],weights:undefined};
  });
  const boxes=parse(Array.isArray(data)?clean:{...data,annotations:clean},kind,pageId);
  for (const box of boxes) {
    if (box.type!=="element") continue;
    if (box.symbol || box.elementType==="symbol") {
      // Codes in a third-party file have no authority over this library.
      box.symbol=""; box.variants=[]; box.elementType="symbol";
      delete box.weights;
    } else if (!box.variants.length && !box.tokenKind) box.tokenKind="untranscribed";
  }
  return boxes;
}

export function objectsOf(page,width,height) {
  if (page.schema_version==="hcmp.annotation.v1") return [...page.sections,...page.entries,...page.elements];
  if (Array.isArray(page.objects)) return page.objects;
  return (page.annotations || []).map((a,i)=>{
    const [x,y,w,h]=a.box || [a.x,a.y,a.w,a.h];
    const text=a.tokenKind==="untranscribed"?null:a.transcription ??
      (a.elementType!=="symbol" && a.variants?.length===1 ? a.variants[0] : null);
    const type=a.type || a.kind;
    const kind=type==="pair"?"entry":type;
    return {id:String(a.id??i),kind,parent_id:a.parent,semantic_role:a.role||a.field,
      bbox_xyxy:[x*width,y*height,(x+w)*width,(y+h)*height].map(n=>Math.round(n*1e6)/1e6),
      transcription:text,element_type:a.elementType || (a.symbol || a.symbolId?"symbol":text?"readable":"unknown"),
      symbol_id:a.symbol || a.symbolId || null,variants:a.tokenKind==="untranscribed"?[]:a.variants};
  });
}
