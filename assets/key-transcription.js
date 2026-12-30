import {r as React} from "./index-CWRCWwTA.js?rev=2464deb2123a";
import {readingSections,readingIssue} from "./key-readings.js?rev=2464deb2123a";

const el = React.createElement;
const labels = {
  text:["Missing transcription","Chýba prepis"],
  symbol:["Missing symbol ID","Chýba ID symbolu"],
  empty:["Missing reading","Chýba čítanie"],
  uncertain:["Needs review","Treba overiť"],
  provisional:["Provisional symbol","Predbežný symbol"]
};
export const category = issue => !issue ? "" : ["uncertain","provisional"].includes(issue) ? "review" : "missing";
export function warning(issue,sk,verbose=false) {
  if (!issue) return null;
  const label = labels[issue][Number(sk)];
  return el("span",{className:"kr-issue",title:label,"data-level":category(issue)},
    el("b",{"aria-hidden":true},category(issue)==="missing"?"!":"?"),verbose && label);
}

export function Transcription({data,image,width,height,selected,pick,sk,showProperties}) {
  const t = (en,slovak) => sk ? slovak : en;
  const [filter,setFilter] = React.useState("");
  const [query,search] = React.useState("");
  const scroll = React.useRef(null);
  const groups = React.useMemo(()=>readingSections(data,sk),[data,sk]);
  const issues = React.useMemo(()=>new Map(data.elements.map(e=>[e.id,readingIssue(e)])),[data]);
  // A page can have hundreds of crops. Reuse their SVGs while selection moves.
  const previews=React.useMemo(()=>new Map(data.elements.map(e=>{
    const [x,y,x2,y2]=e.bbox_xyxy;
    return [e.id,el("svg",{"aria-hidden":true,viewBox:[0,0,x2-x,y2-y].join(" ")},
      el("svg",{width:x2-x,height:y2-y,overflow:"hidden"},
        el("image",{href:image,x:-x,y:-y,width,height})))];
  })),[data,image,width,height]);
  const count = level => data.elements.filter(e=>category(issues.get(e.id))===level).length;
  const find = query.trim().toLowerCase();
  const matches = e => (!filter || category(issues.get(e.id))===filter) &&
    (!find || [e.id,e.transcription,e.symbol_id].some(value=>value?.toLowerCase().includes(find)));
  const visible = groups.map(group=>({...group,entries:group.entries.filter(row =>
    (row.single || [...row.plain,...row.alternatives.flat()]).some(matches))})).filter(g=>g.entries.length);
  const active = selected?.id;
  function jump(id) {
    const list=scroll.current;
    const heading=list.querySelector('[data-section="'+CSS.escape(id)+'"]');
    if (heading) list.scrollTop+=heading.getBoundingClientRect().top-list.getBoundingClientRect().top;
  }
  React.useEffect(()=>{
    const list=scroll.current;
    const target=list?.querySelector('.kr-token[aria-pressed="true"], [data-current="true"]');
    if (!target) return;
    const view=list.getBoundingClientRect(),box=target.getBoundingClientRect();
    if (box.top < view.top+38 || box.bottom>view.bottom)
      list.scrollTop += box.top-view.top-(view.height-box.height)/2;
  },[active,filter,query]);
  function token(e) {
    const issue=issues.get(e.id);
    const value=[e.transcription,e.symbol_id].filter(v=>v?.trim()).join(" · ");
    const label=issue && labels[issue][Number(sk)];
    return el("button",{key:e.id,type:"button",className:"kr-token","data-element":e.id,
      "aria-pressed":active===e.id,title:[e.id,value,label].filter(Boolean).join(" · "),
      "aria-label":[e.id,value,label].filter(Boolean).join(" · "),onClick:()=>pick(e.id),
      onDoubleClick:()=>showProperties(e.id)},
      previews.get(e.id),
      el("span",{className:"kr-value"},e.symbol_id && !e.transcription ?
        el("span",{className:"kr-symbol-id"},e.symbol_id) : value || "—",warning(issue,sk)));
  }
  function row(r) {
    return el("div",{key:r.id,className:r.single?"kr-row kr-single":"kr-row","data-pair":r.id,"data-current":active===r.id || active===r.section,
      onClick:e=>{if(!e.target.closest("button"))pick(r.id);}},
      el("div",{className:"kr-group"},(r.single || r.plain).map(token)),
      el("button",{type:"button",className:"kr-pair-pick",onClick:()=>pick(r.id),
        "aria-label":t("Select entry ","Vybrať položku ")+r.id},r.single?"›":"→"),
      !r.single && el("div",{className:"kr-alternatives"},r.alternatives.map((group,i)=>
          el("div",{key:i,className:"kr-group"},group.map(token)))));
  }
  const tab = (value,label,amount) => el("button",{type:"button","aria-pressed":filter===value,
    onClick:()=>setFilter(value)},value && warning(value==="missing"?"empty":"uncertain",sk),label," ",amount);
  return el("section",{className:"kr-contents","aria-label":t("Key transcription","Prepis kľúča")},
    el("div",{className:"kr-tools"},
      el("div",{className:"kr-search"},
        el("input",{type:"search",value:query,placeholder:t("Text or symbol ID","Text alebo ID symbolu"),
          "aria-label":t("Search elements","Hľadať prvky"),onChange:e=>search(e.target.value)}),
        groups.length>1 && el("select",{value:"","aria-label":t("Jump to section","Prejsť na sekciu"),
          disabled:!visible.length,onChange:e=>jump(e.target.value)},
          el("option",{value:"",disabled:true},t("Sections","Sekcie")),
          visible.map(g=>el("option",{key:g.id,value:g.id},g.title)))),
      el("div",{className:"kr-filters"},tab("",t("All","Všetky"),data.elements.length),
        tab("missing",t("Missing","Chýba"),count("missing")),tab("review",t("Review","Overiť"),count("review")))),
    el("div",{className:"kr-list",ref:scroll},
      visible.map(group=>el("div",{className:"kr-section",key:group.id,"data-section":group.id},
        el("button",{type:"button",className:"kr-section-title","aria-pressed":active===group.id,
          onClick:()=>pick(group.id)},el("strong",null,group.title),
          el("small",null,group.entries.length)),
        group.entries.some(entry=>!entry.single) && el("div",{className:"kr-labels"},
          el("span",null,t("Plaintext","Otvorený text")),el("span",null,t("Ciphertext","Šifrový text"))),
        group.entries.map(row))),
      !visible.length && el("p",null,t("No matching elements","Žiadne zodpovedajúce prvky"))),
    selected && el("div",{className:"kr-focus"},
      warning(issues.get(active),sk,true) || el("span",null,selected.id.split("_refined_").pop()),
      el("button",{className:"text-link",type:"button",onClick:()=>showProperties(active)},t("Properties →","Vlastnosti →"))));
}
