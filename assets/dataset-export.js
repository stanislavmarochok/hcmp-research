import {r as React} from "./index-CWRCWwTA.js?rev=3625c64de96a";
import {collectionSource,releaseSource,taskFiles} from "./task-export.js?rev=3625c64de96a";
import {activeVersion} from "./annotation-v1.js?rev=3625c64de96a";

const el=React.createElement;
export function DatasetExport({language,tools,symbols,collection,disabled}) {
  const t=(en,sk)=>language==="sk"?sk:en;
  const tasks=[
    ["yolo","YOLO",t("Object detection · normalized boxes","Detekcia objektov · normalizované rámčeky")],
    ["coco","COCO",t("Object detection · pixel boxes","Detekcia objektov · rámčeky v pixeloch")],
    ["types",t("Element type classification","Klasifikácia typu prvku"),t("Crops by element type","Výrezy podľa typu prvku")],
    ["htr","HTR",t("Handwriting crops and transcriptions","Výrezy rukopisu a prepisy")],
    ["symbols",t("Symbol identification","Identifikácia symbolov"),t("Crops, codes and review status","Výrezy, kódy a stav kontroly")],
    ["complete",t("Complete dataset","Celý dátový súbor"),t("HCMP JSON, scans and source files","HCMP JSON, snímky a zdrojové súbory")]
  ];
  const [selected,select]=React.useState(["complete"]);
  const [status,progress]=React.useState("");
  const [error,fail]=React.useState("");
  const [result,done]=React.useState("");
  async function download() {
    fail("");done("");progress(t("Preparing files…","Pripravujú sa súbory…"));
    try {
      const source=collection?await collectionSource(collection,tools,progress):
        await releaseSource(selected.includes("complete"),tools,progress);
      const files=await taskFiles(source,selected,symbols,progress);
      const report=JSON.parse(new TextDecoder().decode(files["manifest.json"]));
      progress(t("Creating ZIP…","Vytvára sa ZIP…"));
      await new Promise(resolve=>setTimeout(resolve,30));
      const filename=(source.id+"-v"+source.version).replace(/[^a-zA-Z0-9._-]/g,"-");
      tools.download(tools.zip(files),filename+".zip");
      done(t("ZIP ready","ZIP je pripravený")+" · "+report.pages.length+t(" pages"," strán")+
        (report.skipped.length?" · "+report.skipped.length+t(" skipped entries in manifest.json"," vynechaných záznamov v manifest.json"):""));
    } catch (e) {fail(e.message || String(e));}
    finally {progress("");}
  }
  const busy=disabled || !!status;
  return el("section",{className:"document-surface task-export","aria-busy":!!status},
    el("div",{className:"ds-bar"},el("h2",null,t("Export dataset","Exportovať dátový súbor")),
      el("button",{type:"button",className:"text-link",disabled:busy,
        onClick:()=>select(selected.length===tasks.length?[]:tasks.map(([key])=>key))},
        selected.length===tasks.length?t("Clear all","Zrušiť výber"):t("Select all","Vybrať všetko"))),
    el("p",null,t("Choose one or more tasks. One ZIP keeps the dataset version and original splits.",
      "Vyberte jednu alebo viac úloh. Jeden ZIP zachová verziu aj pôvodné rozdelenie dát.")),
    el("div",{className:"task-options"},tasks.map(([key,name,hint])=>
      el("label",{key},el("input",{type:"checkbox",checked:selected.includes(key),value:key,disabled:busy,
        onChange:e=>select(e.target.checked?[...selected,key]:selected.filter(s=>s!==key))}),
        el("span",null,el("strong",null,name),el("small",null,hint))))),
    el("div",{className:"ds-bar"},
      el("button",{type:"button",className:"button button-primary",disabled:busy||!selected.length,onClick:download},
        t("Download ZIP","Stiahnuť ZIP")," · ",selected.length),
      el("small",{role:"status"},status||result||("v"+(collection?.revision??activeVersion)))),
    status && el("progress",{className:"task-progress","aria-label":status}),
    error && el("p",{role:"alert"},error));
}
