import {r as React, c as crop, s as rank, p as readImage} from "./index-CWRCWwTA.js?rev=4f7e6ffa9089";
import {importedBoxes} from "./document-data.js?rev=4f7e6ffa9089";
const el=React.createElement;

export function ImportGuide({language,kind,archive=false}) {
  const t=(en,sk)=>language==="sk"?sk:en;
  const link=(name,label)=>el("a",{className:"text-link",href:new URL("../schemas/"+name,import.meta.url).href,download:name},label+" ↓");
  if (archive) return el("div",{className:"import-guide"},
    el("p",null,t("Choose one original PNG and its HCMP page JSON together. Coordinates are in pixels. Use the document editor for normalized JSON or COCO.",
      "Vyberte spolu pôvodný PNG a JSON strany HCMP. Súradnice sú v pixeloch. Pre normalizovaný JSON alebo COCO použite editor dokumentov.")),
    el("div",null,link("page.schema.json",t("Page schema","Schéma strany")),
      link("../library/tranchedino/annotations/s011_L.json",t("Annotated example","Príklad s anotáciami"))));
  return el("section",{className:"import-guide"},
    el("strong",null,t("Bring your own annotations","Import vlastných anotácií")),
    el("p",null,t("Choose the scan first, then import JSON in Annotations. You can also draw boxes on the scan.",
      "Najprv vyberte snímku, potom v časti Anotácie importujte JSON. Rámčeky môžete nakresliť aj priamo na snímke.")),
    el("div",null,link("workspace-annotations.schema.json",t("Editor schema","Schéma editora")),
      kind!=="message" && link("key-example.json",t("Key example","Príklad kľúča")),
      kind!=="key" && link("message-example.json",t("Letter example","Príklad listu")),
      kind!=="message" && link("page.schema.json",t("HCMP v1 page schema","Schéma strany HCMP v1"))),
    el("details",null,el("summary",null,t("Coordinates, readings and symbols","Súradnice, prepisy a symboly")),
      el("p",null,t("In editor JSON, x and y locate the top left corner. Divide x and w by image width, y and h by height. Give each box a unique id and use parent to link it to a pair or line. Use transcription for one reading or variants for alternatives.",
        "V JSON editora označujú x a y ľavý horný roh. Vydeľte x a w šírkou obrázka, y a h výškou. Rámčeky majú jedinečné id a cez parent sa viažu na pár alebo riadok. Použite transcription pre jeden prepis alebo variants pre možnosti.")),
      el("p",null,t("For symbols set elementType to symbol. Imported codes are ignored. The editor checks the crop against the library and leaves uncertain matches unassigned.",
        "Pre znak nastavte elementType na symbol. Importované kódy sa ignorujú. Editor porovná výrez s knižnicou a neisté zhody nechá nepriradené.")),
      kind!=="message" && el("p",null,t("HCMP v1 key pages use pixel boxes [left, top, right, bottom]. The editor converts sections, entries and elements. Use dataset import to retain the original archival JSON.",
        "Strany kľúčov HCMP v1 používajú pixely [vľavo, hore, vpravo, dole]. Editor prevedie sekcie, páry a prvky. Pôvodný archívny JSON zachováte importom do dátového súboru."))));
}

export async function uploadScan(file,language) {
  const limit=3*1024*1024;
  if(file.size<=limit) return readImage(file,limit);
  if(!confirm(language==="sk"?
    "Snímka má viac ako 3 MB. Vytvoriť menšiu kópiu WebP s rovnakými rozmermi pre knižnicu? Originál môžete uložiť do dátového súboru.":
    "This scan exceeds 3 MB. Make a compressed WebP copy at the same dimensions for the library? You can keep the original in a dataset.")) return null;
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  canvas.width=bitmap.width;canvas.height=bitmap.height;
  canvas.getContext("2d").drawImage(bitmap,0,0);
  bitmap.close();
  for (const quality of [.94,.85,.75,.6]) {
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",quality));
    if (blob?.size && blob.size<=limit) return {...await readImage(blob,limit),compressed:true};
  }
  throw Error("invalidImage");
}

export async function importReadings(data,kind,pageId,parse,image,symbols) {
  const boxes=importedBoxes(data,kind,pageId,parse);
  const scan=new Image();
  scan.src=image;
  await scan.decode();
  const declared=data.schema_version==="hcmp.annotation.v1"?data.image:
    data.images?.find(p=>String(p.id)===String(pageId));
  if (declared && (declared.width!==scan.naturalWidth || declared.height!==scan.naturalHeight))
    throw Error("sizeMismatch");
  const candidates=(symbols||[]).filter(s=>s.status!=="unidentified");
  for (const box of boxes) {
    if (box.elementType!=="symbol") continue;
    const {match}=await rank(crop(scan,box,480),candidates);
    if (match) box.symbol=match.symbol.code;
    else box.tokenKind="untranscribed";
  }
  return boxes;
}
