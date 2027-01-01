import {r as React,S as Link} from "./index-CWRCWwTA.js?rev=fb6824d72982";
import {research} from "./research-copy.js?rev=fb6824d72982";
import {creditFields,packNotes} from "./document-credits.js?rev=fb6824d72982";

const el=(...args)=>React.createElement(...args);
export function CreditFields({language,value,update,workspace=false,disabled=false}) {
  const t=research[language],sk=language==="sk";
  const remaining=workspace?5000-Array.from(packNotes(value)).length:null;
  return el("div",{className:"credit-fields"},
    el("label",null,t.projectLabel,
      el("input",{name:"acquisition_project",value:value.acquisition_project??"",disabled,
        onChange:e=>update({acquisition_project:e.target.value})})),
    el("label",null,t.ackTitle,
      el("textarea",{name:"acknowledgements",rows:3,value:value.acknowledgements??"",disabled,
        onChange:e=>update({acknowledgements:e.target.value})})),
    workspace&&el("small",{role:remaining<0?"alert":undefined},remaining<0?
      (sk?"Skráťte poznámky alebo poďakovanie o tento počet znakov":"Shorten the notes or credits by this many characters")+" · "+(-remaining):
      (sk?"Zostávajúce znaky pre poznámky, projekt a poďakovanie":"Characters left for notes, project and acknowledgements")+" · "+remaining));
}

export function DocumentCredits({record,language,dataset=false}) {
  const t=research[language],sk=language==="sk";
  const fields=creditFields(record);
  const project=fields.acquisition_project;
  const ack=fields.acknowledgements;
  if(!project&&!ack)return null;
  const published=record?.metadata?.research_attribution?.concept_project==="VEGA 2/0054/24";
  return el("section",{className:"doc-credits"+(dataset?" dataset-credits":""),"aria-label":t.ackTitle},
    el("div",null,el("strong",null,t.ackTitle),
      project&&el("span",{className:"doc-project"},t.projectLabel," · ",el("b",null,project))),
    ack&&el("p",null,el("em",null,published&&ack===research.en.ack?t.ack:ack)),
    dataset&&el("div",{className:"credit-detail"},
      el("p",null,t.funding," ",el("cite",null,record.metadata.source_publication),"."),
      el("p",null,t.permission),
      el("p",null,t.independence," ",t.contributions)),
    published&&el(Link,{className:"text-link",href:"#research-attribution"},
      dataset?t.footer:(sk?"Pôvod myšlienky systému · VEGA 2/0054/24":"Original system concept · VEGA 2/0054/24")));
}
