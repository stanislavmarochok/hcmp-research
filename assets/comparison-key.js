import {r as React} from "./index-CWRCWwTA.js?rev=2464deb2123a";
import {editorView,fetchBytes,decode,reviewBytes,releasePath} from "./annotation-v1.js?rev=2464deb2123a";
import {KeyPreview} from "./key-preview.js?rev=2464deb2123a";
import {hierarchy} from "./annotation-order.js?rev=2464deb2123a";
import {objectsOf} from "./document-data.js?rev=2464deb2123a";

const el=React.createElement;
export function ComparisonKey({record,symbols,language}) {
  const [page,setPage]=React.useState(null);
  const [locate,pick]=React.useState(null);
  const [retry,refresh]=React.useState(0);
  const [width,height]=record.metadata.sourceSize;
  const sk=language==="sk";
  React.useEffect(()=>{
    if (!record.annotationV1) return;
    let active=true;
    setPage(null);
    fetchBytes(releasePath("annotations/"+record.pageId+".json")).then(bytes=>decode(reviewBytes(bytes,record.review))).then(data=>{
      if (data.page_id!==record.pageId) throw Error("Wrong page");
      if (active) setPage(data);
    }).catch(()=>{if(active)setPage(false);});
    return ()=>{active=false;};
  },[record.pageId,retry]);
  const {tree,libraryShapes}=React.useMemo(()=>{
    const libraryShapes=new Map();
    if (record.annotationV1 && !page) return {};
    for (const shape of symbols) {
      for (const sample of shape.samples || []) if (sample.sourceKey===record.id)
        libraryShapes.set(sample.elementId,shape);
    }
    const view=page?editorView(page,libraryShapes):{objects:objectsOf(record,width,height)};
    if (!page) {
      const codes=new Map(symbols.map(s=>[s.code,s]));
      for(const obj of view.objects) if(codes.has(obj.symbol_id)) libraryShapes.set(obj.id,codes.get(obj.symbol_id));
    }
    return {tree:hierarchy(view,sk),libraryShapes};
  },[record.id,record.annotations,page,sk,symbols,width,height]);
  if (page===false) return el("button",{type:"button",className:"button button-secondary",onClick:()=>refresh(retry+1)},
    sk?"Znova načítať anotácie":"Retry loading annotations");
  if (!tree) return el("div",{className:"load-track",role:"status"},
    el("progress",{"aria-label":sk?"Anotácie":"Annotations"}),sk?"Načítavajú sa anotácie…":"Loading annotations…");
  return el(KeyPreview,{tree,libraryShapes,image:record.image,width,height,language,title:record.title[language],
    selected:tree.nodes.get(locate?.id)?.obj,locate,pick:id=>pick({id})});
}
