import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {webcrypto} from "node:crypto";
import {workspaceInput,importedBoxes,objectsOf} from "../assets/document-data.js";
import {releaseSource,taskFiles} from "../assets/task-export.js";
import {decode} from "../assets/annotation-v1.js";

globalThis.fetch=async url=>new Response(await readFile(new URL(url)));
const hash=async b=>Buffer.from(await webcrypto.subtle.digest("SHA-256",b)).toString("hex");
const source=await releaseSource(false,{hash},()=>{});
const catalog=JSON.parse(await readFile(new URL("../library/catalog.json",import.meta.url)));
let closed=0;
const open=async image=>{
  const view=new DataView(image.buffer,image.byteOffset);
  return {width:view.getUint32(16),height:view.getUint32(20),
    crop:(x,y,w,h)=>[x,y,w,h],close:()=>closed++};
};
const run=(tasks,src=source)=>taskFiles(src,tasks,catalog.symbols,()=>{},open);
const files=await run(["types","symbols","htr","yolo","coco"]);
const classes=decode(files["symbols/compositions.json"]).classes;
assert(classes.some(s=>s.symbol_id==="SYM_0821"&&s.composition.characters.a===1));
const manifest=decode(files["manifest.json"]);
assert.equal(manifest.dataset_version,"0.36");
assert.equal(manifest.pages.filter(p=>p.split==="unassigned").length,56);
assert(!files["supplementary.txt"]);
assert.equal(new TextDecoder().decode(files["unassigned.txt"]).trim().split("\n").length,56);
assert.equal(closed,68);
for (const page of manifest.pages) {
  assert.equal(page.primary,true);
  assert.equal(page.acquisition_project,"23-03-12-A");
  assert.match(page.acknowledgements,/Early Stage Grant.*23-03-12-A/);
  assert.equal(page.research_attribution.concept_project,"VEGA 2/0054/24");
}
assert.deepEqual(manifest.skipped,[]);
assert(!files["dataset.json"]);
let count=0;
for (const p of source.pages) {
  const data=decode(source.files[p.annotation]);
  const page=workspaceInput(data,"key");
  assert.equal(page.annotations.length,data.sections.length+data.entries.length+data.elements.length);
  assert.equal(data.metadata.split,p.split);
  assert.deepEqual(objectsOf(page,data.image.width,data.image.height).map(x=>x.bbox_xyxy),
    objectsOf(data).map(x=>x.bbox_xyxy));
  const boxes=decode(files["coco/instances_"+p.split+".json"]);
  assert.equal(workspaceInput(boxes,"key").categories[1].name,"pair");
  const id=boxes.images.find(x=>x.file_name===p.image).id;
  const detections=boxes.annotations.filter(x=>x.image_id===id);
  const labels=new TextDecoder().decode(files[p.image.replace("images/","labels/").replace(".png",".txt")]).trim().split("\n");
  assert.equal(labels.length,page.annotations.length);
  assert.equal(detections.length,labels.length);
  for (const [i,line] of labels.entries()) {
    const [cls,x,y,w,h]=line.split(" ").map(Number);
    assert([x,y,w,h].every(n=>n>=0 && n<=1));
    assert.equal(detections[i].category_id,cls+1);
    assert.equal(detections[i].transcription,objectsOf(data)[i].transcription ?? undefined);
    const [left,top,right,bottom]=objectsOf(data)[i].bbox_xyxy;
    assert.deepEqual(detections[i].bbox,[left,top,right-left,bottom-top]);
  }
  count+=labels.length;
}
assert.equal(count,13348);
const annotations=new Map(source.pages.flatMap(p=>decode(source.files[p.annotation]).elements.map(e=>[e.id,e])));
for (const [task,expected] of [["symbols",3069],["types",8840],["htr",6005]]) {
  const {items}=decode(files[task+"/labels.json"]);
  assert.equal(items.length,expected);
  for (const row of items) {
    const element=annotations.get(row.element_id);
    assert.deepEqual(row.review_flags,element.review_flags);
    if(task==="symbols")assert.equal(row.label,element.symbol_id);
    if(task==="htr")assert.equal(row.label,element.transcription);
    const [x,y,a,b]=row.bbox_xyxy;
    assert.deepEqual(files[row.path],[x,y,a-x,b-y]);
    assert(row.path.startsWith("crops/"+row.split+"/"));
  }
  if (task==="symbols") assert.equal(items.filter(x=>x.label===null).length,1);
}
const single=await run(["htr"],{...source,pages:source.pages.slice(0,1)});
assert(single["htr/labels.json"] && !single["data.yaml"] && !single["symbols/labels.json"]);
await assert.rejects(run([]));
const external={kind:"key",annotations:[{type:"element",id:"a",symbol:"external-id",variants:["local"]}]};
const [box]=importedBoxes(external,"key",null,s=>s.annotations);
assert.equal(box.symbol,"");
assert.equal(box.elementType,"symbol");
assert.deepEqual(box.variants,[]);
assert.throws(()=>workspaceInput(external,"message"));
console.log("Passed detection, crop, split, symbol, transcription and editor conversion checks.");
