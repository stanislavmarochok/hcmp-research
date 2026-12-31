import {r as React, S as Link} from "./index-CWRCWwTA.js?rev=0cf4cb9296b1";
import {SymbolPicker} from "./shape-editor.js?rev=0cf4cb9296b1";
import {isV1} from "./annotation-v1.js?rev=0cf4cb9296b1";
import {Transcription,warning} from "./key-transcription.js?rev=0cf4cb9296b1";
import {readingIssue} from "./key-readings.js?rev=0cf4cb9296b1";
import {ObjectTree} from "./annotation-tree.js?rev=0cf4cb9296b1";
import {hierarchy} from "./annotation-order.js?rev=0cf4cb9296b1";
import {KeyPreview,useReadingHover} from "./key-preview.js?rev=0cf4cb9296b1";

const el = React.createElement;
const choices = {
  entry_type:["mapping","single","unfilled_plaintext_label"],
  element_type:["readable","symbol","unknown"],
  semantic_role:["plaintext","ciphertext","null_symbol","metadata","section_heading","unknown"],
  representation:["handwritten_text","special_symbol","unknown"]
};
const labels = {
  transcription:["Transcription","Prepis"], symbol_id:["Symbol ID","ID symbolu"],
  element_type:["Element type","Typ prvku"], semantic_role:["Role","Rola"],
  representation:["Representation","Podoba"], entry_type:["Pair type","Typ dvojice"],
  section_type:["Section type","Typ sekcie"], semantic_group:["Semantic group","Významová skupina"],
  reading_order:["Reading order","Poradie čítania"], status:["Status","Stav"]
};
const fields = {
  element:["transcription","element_type","symbol_id","semantic_role","representation"],
  entry:["entry_type"], pair:["entry_type"],
  section:["section_type","semantic_group","reading_order"]
};
const short = obj => obj.id.split("_refined_").pop().replace(/^(element|section|entry)_0*/, "#");

export function AnnotationLayout({className,children}) {
  const [scan,panel]=children;
  const {data,language,selected,pick,editor,treeTools}=panel.props;
  const tree=React.useMemo(()=>hierarchy(data,language==="sk"),[data,language]);
  const source=isV1(data)||data.workspace;
  const ref=useReadingHover(tree,source);
  const [open,setOpen]=React.useState(false);
  return el("div",{ref,className,"data-browsing":open},
    el("button",{type:"button",className:"ot-switch","aria-expanded":open,onClick:()=>setOpen(!open)},
      open ? (language==="sk"?"← Snímka":"← Back to scan") :
        (language==="sk"?"Hierarchia objektov":"Object hierarchy")+" · "+tree.nodes.size),
    el(ObjectTree,{tree,language,selected,editor,tools:treeTools,
      closeTree:()=>setOpen(false),pick:(id,multi)=>{pick(id,multi);if(!editor?.canReparent)setOpen(false);}}),
    panel.props.image && panel.props.width && panel.props.height ?
      el(KeyPreview,{...panel.props,tree}) : scan,
    React.cloneElement(panel,{tree}));
}

export function AnnotationPanel({tree,data,symbols,selected,libraryShapes,change,pick,editable,busy,children,language,image,width,height,save,dirty,error,workspaceProperties}) {
  const sk = language === "sk";
  const t = (en,slovak) => sk ? slovak : en;
  const type = obj => ({section:t("Section","Sekcia"),entry:t("Pair","Dvojica"),pair:t("Pair","Dvojica"),
    line:t("Line","Riadok"),element:t("Element","Prvok")})[obj.kind] || obj.kind;
  const list = tree.sequence;
  const index = list.indexOf(selected);
  const title = obj => type(obj)+" "+(data.workspace?"#"+tree.nodes.get(obj.id).number:short(obj));
  const panel = React.useRef(null);
  const source = isV1(data)||data.workspace;
  const [reading,showReading] = React.useState(source && !editable);
  React.useEffect(()=>{ if (editable) showReading(false); },[editable]);
  React.useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  },[selected?.id]);
  const button = (text,label,obj) => el("button",{type:"button",key:label,title:label,"aria-label":label,
    disabled:!obj,onClick:()=>pick(obj.id)},text);
  const related = selected && list.filter(o => o.id===selected.parent_id || selected.child_ids?.includes(o.id));
  function field(key) {
    const value = selected[key] ?? "";
    const assignable=!source||["0.25","0.26","0.27","0.28","0.29","0.30"].includes(data.dataset_version)||data.dataset_id!=="tranchedino";
    if(key==="symbol_id"&&editable&&assignable){
      if(selected.element_type!=="symbol"&&!value)return null;
      return el("div",{key},labels[key][Number(sk)],el(SymbolPicker,{documentMode:true,language,symbols,value,
        crop:box&&image&&el("svg",{viewBox:box.slice(0,2).concat(box[2]-box[0],box[3]-box[1]).join(" "),width:90,height:66},
          el("svg",{x:box[0],y:box[1],width:box[2]-box[0],height:box[3]-box[1],overflow:"hidden"},
            el("image",{href:image,x:-box[0],y:-box[1],width,height}))),
        onPick:s=>change({symbol_id:s?.code||null,element_type:"symbol",representation:"special_symbol"})}));
    }
    const locked = source && key==="symbol_id";
    const props = {value,readOnly:locked,placeholder:locked?t("Unassigned","Nepriradené"):"",
      onChange:e=>change({[key]:key==="reading_order"?e.target.valueAsNumber:e.target.value || null,
        ...(key==="element_type"&&editable&&assignable?{
          representation:e.target.value==="symbol"?"special_symbol":e.target.value==="readable"?"handwritten_text":"unknown",
          ...(e.target.value==="symbol"?{}:{symbol_id:null})
        }:{} )})};
    const options = choices[key];
    return el("label",{key},labels[key][Number(sk)],
      options ? el("select",props,
        !options.includes(value) && el("option",{value},value || "—"),
        options.map(v=>el("option",{key:v,value:v},v.replaceAll("_"," ")))) :
        el("input",{...props,...(key==="reading_order"?{type:"number",min:0,step:1}:{})}),
      locked && el("small",null,selected.libraryMatch ? t("Provisional library ID","Predbežné ID v knižnici") :
        t("Original ID · read-only","Pôvodné ID · iba na čítanie")));
  }
  const box = selected?.bbox_xyxy;
  const shape = data.workspace ? null : editable ? symbols?.find(s=>s.code===selected?.symbol_id) : source && libraryShapes?.get(selected?.id);
  const symbolId = shape?.id || (!data.workspace && source && selected?.symbol_id && "tranchedino-"+selected.symbol_id.toLowerCase().replaceAll("_","-"));
  const symbolLink = symbolId && el(Link,{className:"ap-symbol-link text-link",target:"_blank",rel:"noopener",
    href:"#/library/symbols/"+symbolId},shape?.status==="unidentified"?t("Unidentified sample","Neurčená vzorka"):
      (shape?.code || selected.symbol_id)+" · "+t("Symbol library","Knižnica symbolov")," ↗");
  return el("aside",{className:"ap-panel","aria-label":t("Annotation properties","Vlastnosti anotácie")},
    source && el("div",{className:"kr-tabs"},
      el("button",{type:"button","aria-pressed":reading,onClick:()=>showReading(true)},t("Transcription","Prepis")," · ",data.workspace?data.entries.length:data.mappings.length),
      el("button",{type:"button","aria-pressed":!reading,onClick:()=>showReading(false)},t("Properties","Vlastnosti"))),
    symbolLink,
    source && reading && el(Transcription,{data,image,width,height,selected,pick,sk,
      showProperties:id=>{pick(id);showReading(false);}}),
    !reading && el("div",{className:"ap-head"},
      el("strong",null,source?t("Annotation","Anotácia"):t("Properties","Vlastnosti")),
      el("small",{"aria-live":"polite"},index>=0?(index+1)+" / "+list.length:list.length),
      button("←",t("Previous annotation","Predchádzajúca anotácia"),list[index-1]),
      button("→",t("Next annotation","Ďalšia anotácia"),list[index+1])),
    !reading && el("div",{className:"ap-body",ref:panel},
      selected && el("strong",{className:"ap-selection"},title(selected)," · ",tree.nodes.get(selected.id).name),
      !selected ? data.workspace ? workspaceProperties : el("p",null,t("Select an element, pair or section on the scan to see its properties.",
        "Vyberte prvok, dvojicu alebo sekciu na snímke a zobrazia sa jej vlastnosti.")) :
      el(React.Fragment,null,
        warning(readingIssue(selected),sk,true),
        box && image && el("svg",{className:"ap-crop",viewBox:[0,0,box[2]-box[0],box[3]-box[1]].join(" "),
          role:"img","aria-label":title(selected)},
          el("svg",{width:box[2]-box[0],height:box[3]-box[1],overflow:"hidden"},
            el("image",{href:image,x:-box[0],y:-box[1],width,height}))),
        data.workspace ? workspaceProperties : el("fieldset",{disabled:!editable||busy,className:"ap-fields"},
          (fields[selected.kind]||[]).filter(k=>k in selected || k==="entry_type" || k==="element_type").map(field)),
        related.length>0 && el("div",{className:"ap-related"},
          related.map(o=>button(title(o),o.id,o))),
        el("details",null,el("summary",null,t("ID, coordinates & status","ID, súradnice a stav")),
          el("code",null,selected.id),box && el("p",null,box.map(Math.round).join(", ")+" px"),
          el("p",null,selected.status),selected.review_flags?.length>0 && el("p",null,selected.review_flags.join(", "))),
        !data.workspace && el("details",null,el("summary",null,t("Predictions & review","Predikcie a kontrola")),children))),
    editable && !data.workspace && el("div",{className:"ap-footer"},
      error && el("small",{role:"alert"},error),
      el("button",{type:"button",className:"button button-primary",disabled:busy,onClick:save},
        t("Save page and review","Uložiť stranu a kontrolu"),dirty?" •":"")));
}
