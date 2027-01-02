import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {importV1,editorView,editorText,reviewBytes,decode,validateReview,root,releasePath} from "../assets/annotation-v1.js";
import {readingIssue,readingRows,readingSections} from "../assets/key-readings.js";

import {rebaseReview} from "../assets/library-review.js";
import {hierarchy} from "../assets/annotation-order.js";

const read = path => readFile(new URL(path,root));
globalThis.fetch = async path => new Response(await readFile(new URL(path)));
const hash = data => createHash("sha256").update(data).digest("hex");
const saved = new Map();
const store = {async put(data) {
  const checksum=hash(data);
  saved.set(checksum,data);
  return {checksum};
}};
const tools = {hash,thumbnail:()=>({bytes:Buffer.of(1)}),summary:()=>({})};
const manifest=decode(await read(releasePath("dataset.json")));
assert.equal(manifest.dataset_version,"0.38");
const index=decode(await read(releasePath("files.json")));
const catalog=decode(await read("../catalog.json"));
const pilot=decode(await read("v030/splits.json"));
const partitions=decode(await read(releasePath("splits.json")));
const classification=decode(await read("v031/conversion_audit.json"));
const extension=decode(await read("v032/conversion_audit.json"));
const visual=decode(await read("v033/conversion_audit.json"));
const leaves=decode(await read("v034/conversion_audit.json"));
const marks=decode(await read("v035/conversion_audit.json"));
const additions=decode(await read("v036/conversion_audit.json"));
const edges=decode(await read("v037/conversion_audit.json"));
const batch=decode(await read(releasePath("conversion_audit.json")));
assert.equal(batch.source_version,"0.37");
assert.deepEqual(batch.added_pages,["s096_L","s141_R","s150_L","s152_R","s162_R","s169_L","s171_R","s172_R"]);
assert.deepEqual(batch.added_pages,manifest.pages.slice(68).map(p=>p.page_id));
assert.equal(batch.added_pairs,211);
assert.equal(batch.added_occurrences,89);
assert.equal(batch.added_transcriptions,412);
assert.equal(batch.new_classes.length,47);
assert.equal(edges.source_version,"0.36");
assert.equal(edges.reviewed_pages,68);
assert.equal(edges.reviewed_samples,3069);
assert.equal(edges.reviewed_classes,1401);
assert.equal(Object.keys(edges.adjusted_boxes).length,58);
assert.equal(Object.keys(edges.reassignments).length,9);
assert.equal(edges.new_review_classes.length,9);
assert.deepEqual(edges.retired_codes,{});
assert.deepEqual(edges.adjusted_readings,{});
assert.equal(additions.source_version,"0.35");
assert.deepEqual(additions.added_pages,["s140_R","s160_R","s166_R","s167_R"]);
assert.deepEqual(additions.added_pages,manifest.pages.slice(64,68).map(p=>p.page_id));
assert.equal(additions.new_classes.length,6);
assert.equal(additions.added_occurrences,15);
assert.equal(additions.added_pairs,79);
assert.equal(additions.added_transcriptions,154);
assert.equal(marks.source_version,"0.34");
assert.equal(marks.reviewed_pages,64);
assert.equal(marks.reviewed_samples,2757);
assert.equal(marks.reviewed_classes,1247);
assert.equal(Object.keys(marks.reassignments).length,308);
assert.equal(Object.keys(marks.adjusted_boxes).length,31);
assert.equal(marks.adjusted_readings.s125_R_refined_element_0154.transcription,"Dᵒ");
assert.deepEqual(marks.adjusted_boxes.s125_R_refined_element_0154,[965,1176,1022,1246]);
assert.equal(leaves.source_version,"0.33");
assert.deepEqual(leaves.added_pages,["s014_L","s017_L","s044_L","s069_R","s080_R","s115_L","s157_L","s157_R"]);
assert.deepEqual(leaves.added_pages,manifest.pages.slice(56,64).map(p=>p.page_id));
assert.equal(leaves.added_transcriptions,623);
assert.equal(leaves.added_occurrences,449);
assert.equal(leaves.new_classes.length,172);
assert.equal(visual.source_version,"0.32");
assert.equal(visual.reviewed_pages,56);
assert.equal(visual.reviewed_samples,2308);
assert.equal(visual.reviewed_classes,1102);
assert.equal(Object.keys(visual.reassignments).length,95);
assert.equal(Object.keys(visual.retired_codes).length,36);
assert.equal(visual.new_review_classes.length,9);
assert.equal(Object.keys(visual.adjusted_boxes).length,2);
assert.equal(extension.source_version,"0.31");
assert.deepEqual(extension.added_pages,["s052_R","s071_L","s128_R"]);
assert.equal(extension.added_occurrences,170);
assert.equal(extension.added_transcriptions,362);
assert.equal(extension.new_classes.length,62);
assert.equal(classification.source_version,"0.30");
assert.equal(classification.reclassified_pages.length,41);
assert.deepEqual(classification.reclassified_pages,pilot.splits.supplementary);
assert.deepEqual(partitions.splits,{train:pilot.splits.train,val:pilot.splits.val,
  test:pilot.splits.test,unassigned:[...pilot.splits.supplementary,...extension.added_pages,...leaves.added_pages,...additions.added_pages,...batch.added_pages]});
assert.deepEqual(partitions.page_group,{...pilot.page_group,
  ...Object.fromEntries(manifest.pages.slice(53).map(p=>[p.page_id,p.page_id==="s096_L"?pilot.page_group.s096_R:"spread_"+p.source_spread]))});
assert.deepEqual(partitions.optional_cross_validation_folds,pilot.optional_cross_validation_folds);
assert.deepEqual(Object.values(partitions.splits).flat().sort(),manifest.pages.map(p=>p.page_id).sort());
assert.equal(catalog.documents.filter(d=>d.annotationV1).length,manifest.pages.length);
for(const name of ["page","dataset","symbol_library"]){
  const path="schemas/"+name+".schema.json";
  assert.equal(releasePath(path,"0.30"),path);
  assert.equal(hash(await read(releasePath(path))),index[path]);
}
// A correction made on the earlier release may carry obsolete classification fields.
{
  const path="annotations/s121_R.json";
  const previous=decode(await read("v030/"+path));
  const revised=decode(reviewBytes(await read(releasePath(path)),{
    metadata:{...previous.metadata,notes:["Curator review"]}}));
  assert.deepEqual(revised.metadata.notes,["Curator review"]);
  assert.equal(revised.metadata.primary,true);
  assert.equal(revised.metadata.split,"unassigned");
  await validateReview(revised);
}
assert(!("families" in catalog));
for (const s of catalog.symbols) {
  assert(!("families" in s || "similar" in s || "similarSamples" in s));
}
const original=decode(await read("v022/symbol_library.json"));
const revised=decode(await read("v024/symbol_library.json"));
assert.equal(revised.classes.length,535);
for(const shape of original.classes) {
  const updated=revised.classes.find(s=>s.symbol_id===shape.symbol_id);
  assert.deepEqual(updated.samples.slice(0,shape.samples.length),shape.samples);
}
const shapes=new Map();
const samples=new Map();
const codes=new Set();
const descriptions=new Set();
for (const shape of catalog.symbols) {
  assert(!codes.has(shape.code));
  codes.add(shape.code);
  assert(shape.samples.length);
  if (shape.status==="unidentified") {
    assert.equal(shape.samples.length,1);
    assert(!shape.code.startsWith("SYM_"));
  } else {
    assert.equal(shape.status,"provisional");
    assert.match(shape.code,/^SYM_\d+$/);
    for (const language of ["en","sk"]) {
      assert(shape.title[language] && shape.description[language]);
      assert(!descriptions.has(shape.description[language]),shape.code);
      descriptions.add(shape.description[language]);
    }
  }
  for (const sample of shape.samples) {
    assert(!shapes.has(sample.elementId),sample.elementId);
    shapes.set(sample.elementId,shape);
    samples.set(sample.elementId,sample);
  }
}
assert.equal(samples.size,manifest.counts.symbol_occurrences);
assert(catalog.symbols.some(s=>new Set(s.samples.map(x=>x.sourceKey)).size>1));
// Shared corrections must leave the release unchanged and keep both ID fields in sync.
{
  const {elementId,sourceKey}=catalog.symbols[0].samples[0];
  const row=manifest.pages.find(p=>p.page_id===catalog.documents.find(d=>d.id===sourceKey).pageId);
  const bytes=await read(releasePath(row.annotation));
  const unlinked=decode(reviewBytes(bytes,{[elementId]:{symbol_id:null}}));
  const occurrence=p=>p.symbol_occurrences.find(o=>o.element_id===elementId);
  assert.equal(occurrence(unlinked).canonical_graphical_symbol_id,null);
  assert.equal(readingIssue(unlinked.elements.find(e=>e.id===elementId)),"symbol");
  await validateReview(unlinked,null,row,false,true);
  await assert.rejects(validateReview(unlinked,null,row));
  occurrence(unlinked).canonical_graphical_symbol_id="SYM_0000";
  await assert.rejects(validateReview(unlinked,null,row,false,true));
  assert.equal(occurrence(decode(bytes)).canonical_graphical_symbol_id,catalog.symbols[0].code);
}
const audit=decode(await read("v025/conversion_audit.json"));
const previous=decode(await read("v026/conversion_audit.json"));
const added=decode(await read("v027/conversion_audit.json"));
const full=decode(await read("v028/conversion_audit.json"));
const latest=decode(await read("v029/conversion_audit.json"));
const review=decode(await read("v030/conversion_audit.json"));
assert.equal(review.source_version,"0.29");
assert.deepEqual(review.added_pages,["s010_R","s116_L","s142_L"]);
assert.deepEqual(review.added_pages,manifest.pages.slice(50,53).map(p=>p.page_id));
assert.equal(review.added_occurrences,148);
assert.equal(review.added_transcriptions,298);
assert.equal(review.new_classes.length,55);
assert.equal(review.new_review_classes.length,3);
assert.equal(Object.keys(review.adjusted_boxes).length,5);
assert.equal(Object.keys(review.reassignments).length,9);
assert.equal(Object.keys(review.retired_codes).length,3);
assert.equal(Object.keys(review.adjusted_readings).length,31);
assert.equal(Object.values(review.adjusted_readings).filter(r=>r.previous===null).length,27);
assert.deepEqual(latest.added_pages,manifest.pages.slice(44,50).map(p=>p.page_id));
assert.equal(latest.added_occurrences,311);
assert.equal(latest.added_transcriptions,470);
assert.equal(Object.keys(latest.reassignments).length,58);
assert.equal(Object.keys(latest.adjusted_boxes).length,16);
assert.equal(Object.keys(latest.adjusted_pages).length,5);
assert.equal(Object.keys(latest.reviewed_source_bounds).length,44);
assert.equal(latest.new_classes.length,118);
assert.equal(latest.new_review_classes.length,21);
assert.equal(previous.new_classes.length,62);
assert.equal(previous.added_transcriptions,826);
assert.equal(previous.added_occurrences,244);
assert.equal(previous.added_pages.length,8);
assert.deepEqual(previous.added_pages,manifest.pages.slice(22,30).map(r=>r.page_id));
assert.equal(added.new_classes.length,83);
assert.equal(added.added_transcriptions,1054);
assert.equal(added.added_occurrences,375);
assert.equal(added.added_pages.length,10);
assert.equal(manifest.pages.length,76);
assert.deepEqual(added.added_pages,manifest.pages.slice(30,40).map(r=>r.page_id));
assert.deepEqual(full.added_pages,manifest.pages.slice(40,44).map(r=>r.page_id));
assert.deepEqual(Object.keys(full.restored_pages).sort(),[...previous.added_pages,...added.added_pages].sort());
assert.equal(full.added_occurrences,167);
assert.equal(full.added_transcriptions,391);
assert.equal(Object.keys(full.reassignments).length,34);
assert.equal(Object.keys(full.adjusted_boxes).length,416);
const byCode=new Map(catalog.symbols.map(s=>[s.code,s]));
const library=decode(await read(releasePath("symbol_library.json")));
const oldLibrary=decode(await read("v031/symbol_library.json"));
assert.deepEqual(oldLibrary,{...decode(await read("v030/symbol_library.json")),dataset_version:"0.31"});
const baselineLibrary=decode(await read("v032/symbol_library.json"));
const byId=new Map(baselineLibrary.classes.map(s=>[s.symbol_id,s]));
for(const c of oldLibrary.classes)assert.deepEqual(byId.get(c.symbol_id).samples.slice(0,c.samples.length),c.samples);
assert.equal(library.classes.length,1457);
for(const prior of baselineLibrary.classes){
  for(const sample of prior.samples){
    const id=sample.element_id, move=visual.reassignments[id];
    if(move){
      assert.equal(move.previous,prior.symbol_id);
      assert.notEqual(move.previous,move.symbol_id);
      assert(move.reason.trim());
    }
    assert.equal(shapes.get(id).code,edges.reassignments[id]?.symbol_id??marks.reassignments[id]?.symbol_id??move?.symbol_id??prior.symbol_id);
    if(visual.retired_codes[prior.symbol_id])assert.equal(move.symbol_id,visual.retired_codes[prior.symbol_id]);
  }
}
assert.equal(manifest.counts.assigned_symbol_occurrences,3157);
assert.equal(manifest.counts.unresolved_symbol_occurrences,1);
const sitemap=(await read("../../sitemap.xml")).toString();
for(const lang of ["","sk/"]){
  const dir=lang+"library/symbols/";
  const base="https://stanislavmarochok.github.io/hcmp-research/"+dir;
  const listed=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]).filter(h=>h.startsWith(base+"tranchedino-"));
  assert.deepEqual(listed.sort(),catalog.symbols.map(s=>base+s.id+"/").sort());
  for(const s of catalog.symbols)for(const alias of s.aliases||[]){
    const body=(await read("../../"+dir+alias+"/index.html")).toString();
    assert(body.includes('rel="canonical" href="'+base+s.id+'/"'),alias);
  }
}
const retiredCodes={...audit.retired_codes,...full.retired_codes,...latest.retired_codes,...review.retired_codes,...visual.retired_codes,...marks.retired_codes};
for(const [retired,canonical] of Object.entries(retiredCodes)){
  assert(!byCode.has(retired));
  let updated=canonical;
  const seen=new Set([retired]);
  while(retiredCodes[updated]){
    assert(!seen.has(updated),updated);
    seen.add(updated);
    updated=retiredCodes[updated];
  }
  assert(byCode.get(updated).aliases.includes("tranchedino-"+retired.toLowerCase().replace("_","-")));
}
for(const [id,code] of Object.entries({...full.reassignments,...latest.reassignments,...review.reassignments,...visual.reassignments,...marks.reassignments,...edges.reassignments})){
  if(code.symbol_id===null)assert.equal(shapes.get(id).status,"unidentified");
  else assert.equal(shapes.get(id).code,code.symbol_id);
}
assert.equal(shapes.get("s030_L_refined_element_0098").code,"SYM_0755");
assert.equal(shapes.get("s010_R_refined_element_0055").code,"SYM_0008");
assert.equal(shapes.get("s071_L_refined_element_0066").code,"SYM_1472");
assert.equal(shapes.get("s071_L_refined_element_0141").code,"SYM_0060");
assert.equal(shapes.get("s101_L_refined_element_0051").code,"SYM_0957");
assert.equal(shapes.get("s087_R_refined_element_0188").code,"SYM_1338");
assert.equal(shapes.get("s099_R_refined_element_0028").code,"SYM_0732");
assert.equal(shapes.get("s097_R_refined_element_0104").code,"SYM_0396");
assert.equal(shapes.get("s097_R_refined_element_0107").code,"SYM_0455");
for(const id of ["s036_R_refined_element_0025","s102_L_refined_element_0035"])assert.equal(shapes.get(id).code,"SYM_0229");
assert.equal(shapes.get("s053_L_refined_element_0108").code,"SYM_1108");
assert.equal(shapes.get("s064_R_refined_element_0046").code,"SYM_0377");
for(const cls of library.classes) {
  const shape=byCode.get(cls.symbol_id);
  assert.deepEqual(cls.samples.map(s=>s.sample_id),shape.samples.map(s=>s.id));
  for (const sample of cls.samples) {
    const link=samples.get(sample.element_id);
    assert.deepEqual(sample.bbox_xyxy,link.bbox);
    assert.equal(link.image,"/library/"+sample.image_path);
    assert.equal(hash(await read(releasePath(sample.image_path))),index[sample.image_path]);
  }
}
assert.equal(shapes.get("s039_R_refined_element_0053").code,"SYM_0060");
assert.equal(shapes.get("s097_R_refined_element_0125").code,"SYM_0024");
assert.equal(shapes.get("s097_R_refined_element_0098").code,"SYM_0793");
assert.equal(shapes.get("s097_R_refined_element_0141").code,"SYM_0854");
assert.equal(shapes.get("s086_L_refined_element_0106").code,"SYM_0950");
assert.equal(shapes.get("s086_L_refined_element_0108").code,"SYM_0950");
assert.equal(shapes.get("s087_R_refined_element_0075").status,"unidentified");
assert(!shapes.has("s087_R_refined_element_0048"));
{
  const id="s088_R_refined_element_0052", other="s088_R_refined_element_0040";
  const edits={[id]:{symbol_id:null},[other]:{symbol_id:null}};
  const state={documents:{"tranchedino-s088-r":edits},samples:{[id]:null,[other]:null}};
  rebaseReview(state);
  assert.deepEqual(edits,{[other]:{symbol_id:null}});
  assert.deepEqual(state.samples,{[other]:null});
  // A subsequent intentional unlink must survive every reload.
  state.samples[id]=null;
  edits[id]={symbol_id:null};
  assert.deepEqual(rebaseReview(structuredClone(state)),state);
}
const state={pages:[],sources:[]};
for(const row of manifest.pages) {
  const newBatch=batch.added_pages.includes(row.page_id);
  const newColumn=additions.added_pages.includes(row.page_id);
  const additional=newBatch||newColumn||leaves.added_pages.includes(row.page_id);
  const extra=additional||extension.added_pages.includes(row.page_id);
  const newest=extra||review.added_pages.includes(row.page_id);
  const currentLeaf=newest||latest.added_pages.includes(row.page_id);
  const fresh=currentLeaf||full.added_pages.includes(row.page_id);
  const last=added.added_pages.includes(row.page_id);
  const priorSupplement=previous.added_pages.includes(row.page_id);
  const raw=await read((newBatch?"v038/":newColumn?"v036/":additional?"v034/":extra?"v032/":newest?"v030/":currentLeaf?"v029/":fresh?"v028/":last?"v027/":priorSupplement?"v026/":"v024/")+row.annotation);
  await validateReview(decode(raw));
  const retightened=["s088_L","s088_R","s091_L"].includes(row.page_id);
  const newLeaf=retightened || ["s084_L","s085_L","s086_L","s086_R","s087_R"].includes(row.page_id);
  const oldElements=new Map();
  if (fresh || last || priorSupplement) {
    const release=newBatch?"v038":newColumn?"v036":additional?"v034":extra?"v032":newest?"v030":currentLeaf?"v029":fresh?"v028":last?"v027":"v026";
    const sheet=decode(raw);
    assert.equal(sheet.metadata.split,extra?"unassigned":"supplementary");
    assert.equal(sheet.metadata.primary,extra);
    const src=sheet.provenance.source_annotation_metadata;
    assert.equal(src.source,"merged_ordered.pdf");
    assert.deepEqual(src.crop_xyxy,(newBatch?batch:newColumn?additions:additional?leaves:extra?extension:newest?review:currentLeaf?latest:fresh?full:last?added:previous).crop_bounds[row.page_id]);
    assert.equal(sheet.local_key_groups.length,row.page_id==="s094_L"?2:0);
    for(const element of sheet.elements) {
      assert.equal(element.crop_ref.crop_archive,`refined_crops/${release}/${row.page_id}_refined_crops.zip`);
      assert.equal(element.geometry_method,"visual_roi_ink_extrema_"+release);
      if(element.element_type==="symbol") assert(element.symbol_id);
    }
  } else if (newLeaf) {
    const sheet=decode(raw);
    assert.equal(sheet.metadata.split,"supplementary");
    const all=new Map([...sheet.sections,...sheet.entries,...sheet.elements].map(o=>[o.id,o]));
    for (const parent of [...sheet.sections,...sheet.entries]) {
      const boxes=parent.child_ids.map(id=>all.get(id).bbox_xyxy);
      const bounds=[Math.min,Math.min,Math.max,Math.max].map((fn,i)=>fn(...boxes.map(b=>b[i])));
      assert.deepEqual(parent.bbox_xyxy,bounds,parent.id);
    }
    if(retightened) {
      const prior=decode(await read("v023/"+row.annotation));
      assert.deepEqual(sheet.image,prior.image);
      assert.deepEqual(sheet.mappings,prior.mappings);
      const labels=({bbox_xyxy,crop_ref,geometry_method,...rest})=>rest;
      assert.deepEqual(sheet.elements.map(labels),prior.elements.map(labels));
    }
    for (const e of sheet.elements) {
      const [x,y,r,b]=e.bbox_xyxy;
      const [l,t,right,bottom]=e.reference_roi_xyxy.map(v=>v*2);
      assert(x>=l && y>=t && r<=right && b<=bottom && x<r && y<b,e.id);
      if(retightened) assert((r-x)*(b-y)<(right-l)*(bottom-t),e.id);
      assert.equal(e.crop_ref.width,r-x);
      assert.equal(e.crop_ref.height,b-y);
      assert.match(e.crop_ref.crop_archive,/^refined_crops\/v024\//);
      assert.equal(e.semantic_verification_status,"not_human_verified");
      assert(!e.symbol_id || e.element_type==="symbol");
      if(e.transcription) assert.equal(e.element_type,"readable");
      if(e.element_type==="symbol") assert(sheet.symbol_occurrences.some(o=>o.element_id===e.id));
    }
  } else {
    const baseline=decode(await read(row.annotation));
    await validateReview(baseline);
    const previous=decode(await read("v021/"+row.annotation));
    await validateReview(previous);
    assert.deepEqual(decode(raw).elements,previous.elements);
    assert.deepEqual(decode(raw).mappings,previous.mappings);
    const prior=decode(await read("v022/"+row.annotation));
    await validateReview(prior);
    assert.deepEqual(decode(raw),{...prior,dataset_version:"0.24"});
    for(const e of baseline.elements) oldElements.set(e.id,e);
    for (const e of decode(raw).elements) {
      const old=oldElements.get(e.id);
      assert.deepEqual(e.bbox_xyxy,old.bbox_xyxy);
      if(old.transcription) assert.equal(e.transcription,old.transcription);
      if(old.symbol_id) assert.equal(e.symbol_id,old.symbol_id);
      if(old.element_type==="symbol") assert(e.symbol_id);
    }
  }
  const png=await read(row.image);
  const prior=decode(raw),current=await read(releasePath(row.annotation));
  const page=decode(current);
  const oldLeaf=newBatch||newColumn?prior:decode(await read("v034/"+row.annotation));
  if(newBatch){
    assert.equal(page.metadata.conservative_group_id,partitions.page_group[row.page_id]);
    assert(page.elements.every(e=>e.transcription||e.symbol_id));
    for(const element of page.elements){
      assert.deepEqual(element.review_flags,batch.review_flags[element.id]||[]);
      if(element.symbol_id)assert.equal(element.visual_symbol_review_v038.decision,"provisional_match");
    }
    const standalone=page.elements.filter(e=>e.semantic_role==="unknown");
    const standaloneCode={s141_R:"SYM_0301",s171_R:"SYM_0737"}[row.page_id];
    assert.deepEqual(standalone.map(e=>e.symbol_id),standaloneCode?[standaloneCode,standaloneCode]:[]);
    for(const e of standalone){
      assert(e.review_flags.length);
      assert(!page.mappings.some(m=>m.ciphertext_alternatives.flat().includes(e.id)));
    }
    if(row.page_id==="s096_L"){
      assert.equal(page.elements.filter(e=>e.semantic_role==="null_symbol").length,7);
      assert.equal(page.mappings.filter(m=>m.mapping_type==="one_to_many").length,22);
    }
  }else{
    assert.deepEqual(page,{...decode(await read("v037/"+row.annotation)),dataset_version:"0.38"});
    const priorRelease=decode(await read("v036/"+row.annotation));
    assert.deepEqual(page.image,priorRelease.image);
    assert.deepEqual(page.mappings,priorRelease.mappings);
    assert.equal(page.elements.length,priorRelease.elements.length);
    for(const [i,e] of page.elements.entries()){
      const old=priorRelease.elements[i],box=edges.adjusted_boxes[e.id],move=edges.reassignments[e.id];
      assert.equal(e.id,old.id);
      assert.equal(e.transcription,old.transcription);
      assert.equal(e.symbol_id,move?.symbol_id??old.symbol_id);
      assert.deepEqual(e.bbox_xyxy,box||old.bbox_xyxy);
      if(box){
        assert.equal(e.geometry_method,"reviewed_native_ink_extrema_v037");
        assert(box.every((v,n)=>n<2?v>=old.bbox_xyxy[n]:v<=old.bbox_xyxy[n]),e.id);
        assert.notEqual(e.crop_ref.pixel_sha256,old.crop_ref.pixel_sha256);
      }else assert.equal(e.crop_ref.pixel_sha256,old.crop_ref.pixel_sha256);
      if(move){
        assert.equal(old.symbol_id,move.previous);
        assert(move.reason.trim());
        assert.equal(e.visual_symbol_review_v037.decision,"provisional_match");
      }
    }
    if(newColumn){
      const paired=page.elements.filter(e=>["plaintext","ciphertext"].includes(e.semantic_role));
      assert.equal(paired.length,page.mappings.length*2);
      assert(page.elements.every(e=>e.transcription||e.symbol_id));
      if(row.page_id==="s160_R"){
        const cancelled=page.elements.find(e=>e.review_flags.includes("cancelled_sign_review"));
        assert.equal(cancelled.symbol_id,"SYM_1804");
        assert(!page.mappings.some(m=>m.ciphertext_alternatives.flat().includes(cancelled.id)));
        assert.deepEqual(page.elements.filter(e=>e.symbol_id&&e.transcription).map(e=>e.transcription),
          ["Rx","xo","ₒx","xᵒ","xₒ","xᵒₒ"]);
      }
    }else{
      const previousPage=decode(await read("v035/"+row.annotation));
      assert.deepEqual(priorRelease,{...previousPage,dataset_version:"0.36"});
    }
    for (const [i,e] of oldLeaf.elements.entries()){
      const currentElement=priorRelease.elements[i];
      const box=marks.adjusted_boxes[e.id],reading=marks.adjusted_readings[e.id],move=marks.reassignments[e.id];
      assert.equal(currentElement.id,e.id);
      assert.deepEqual(currentElement.bbox_xyxy,box||e.bbox_xyxy);
      if (!box) assert.equal(currentElement.crop_ref.pixel_sha256,e.crop_ref.pixel_sha256);
      else assert.equal(currentElement.geometry_method,"reviewed_native_ink_extrema_v035");
      if (reading) assert.equal(e.transcription,reading.previous);
      if (move) assert.equal(e.symbol_id,move.previous);
      assert.equal(currentElement.transcription,reading?.transcription??e.transcription);
      assert.equal(currentElement.symbol_id,move?.symbol_id??e.symbol_id);
      if (currentElement.symbol_id&&currentElement.transcription)
        assert.equal(currentElement[newColumn?"visual_symbol_review_v036":"visual_symbol_review_v035"].decision,"provisional_match");
    }
  }
  assert.equal(hash(current),index[row.annotation]);
  assert.equal(row.primary,true);
  assert(partitions.splits[row.split].includes(row.page_id));
  if(!additional){
    const previousPage=decode(await read("v033/"+row.annotation));
    assert.deepEqual(oldLeaf,{...previousPage,dataset_version:"0.34"});
  } else {
    assert(page.image.width>2500 && page.image.height>3700,row.page_id);
    const empty=page.entries.filter(e=>e.entry_type==="unfilled_plaintext_label");
    const readings=empty.map(e=>page.elements.find(x=>x.id===e.child_ids[0]).transcription);
    assert.deepEqual(readings,row.page_id==="s157_L"?["x","y"]:[]);
    assert(!page.mappings.some(m=>empty.some(e=>m.entry_id===e.id)));
  }
  const baseline=additional?prior:decode(await read("v032/"+row.annotation));
  if(!extra){
    const previousPage=decode(await read("v031/"+row.annotation));
    await validateReview(previousPage);
    assert.deepEqual(baseline,{...previousPage,dataset_version:"0.32"});
  }
  assert.deepEqual(page.image,baseline.image);
  assert.deepEqual(page.elements.map(e=>e.id),baseline.elements.map(e=>e.id));
  for(const [i,e] of baseline.elements.entries()){
    const next=oldLeaf.elements[i],move=visual.reassignments[e.id],box=visual.adjusted_boxes[e.id];
    assert.equal(next.transcription,e.transcription);
    assert.equal(next.symbol_id,move?.symbol_id??e.symbol_id);
    assert.deepEqual(next.bbox_xyxy,box||e.bbox_xyxy);
    if(!box)assert.equal(next.crop_ref.pixel_sha256,e.crop_ref.pixel_sha256);
    else assert.equal(next.geometry_method,"reviewed_native_ink_extrema_v033");
  }
  if(!fresh && !last) {
    const reviewed=decode(await read("v026/"+row.annotation));
    await validateReview(reviewed);
    assert.deepEqual(decode(await read("v027/"+row.annotation)),{...reviewed,dataset_version:"0.27"});
  }
  const beforeReview=newest?baseline:decode(await read("v029/"+row.annotation));
  if(!newest){
    assert.deepEqual(page.image,beforeReview.image);
    assert.deepEqual(page.provenance,beforeReview.provenance);
    assert.deepEqual(page.elements.map(e=>e.id),beforeReview.elements.map(e=>e.id));
    for (const [i,e] of beforeReview.elements.entries()){
      const currentElement=baseline.elements[i];
      const change=review.adjusted_readings[e.id];
      const moved=review.reassignments[e.id];
      const box=review.adjusted_boxes[e.id];
      if(change){
        assert.equal(change.previous,e.transcription);
        assert(currentElement.review_flags.includes("reading_review"));
      }
      if(moved)assert.equal(moved.previous,e.symbol_id);
      assert.equal(currentElement.symbol_id,moved?moved.symbol_id:e.symbol_id);
      assert.equal(currentElement.transcription,change?change.transcription:e.transcription);
      assert.deepEqual(currentElement.bbox_xyxy,box||e.bbox_xyxy);
      if(!box)assert.equal(currentElement.crop_ref.pixel_sha256,e.crop_ref.pixel_sha256);
    }
  }
  const archived=currentLeaf?beforeReview:decode(await read("v028/"+row.annotation));
  const restore=full.restored_pages[row.page_id];
  if(restore){
    const meta=prior.provenance.source_annotation_metadata;
    assert.deepEqual(restore.offset_xy,meta.crop_xyxy.slice(0,2).map((v,i)=>v-restore.crop_xyxy[i]));
    meta.crop_xyxy=restore.crop_xyxy;
    prior.metadata.notes[0]="Full facsimile leaf with the original margins and native pixel scale.";
    assert.equal(archived.image.path,"images/v028/"+row.page_id+".png");
  }else{
    assert.deepEqual(archived.image,prior.image);
  }
  assert.deepEqual(archived.provenance,prior.provenance);
  if(!currentLeaf) {
    const adjusted=latest.adjusted_pages[row.page_id];
    const bounds=latest.reviewed_source_bounds[row.page_id];
    assert.deepEqual([page.image.width,page.image.height],[bounds[2]-bounds[0],bounds[3]-bounds[1]]);
    if(adjusted){
      assert.deepEqual(adjusted.crop_xyxy,bounds);
      assert.equal(page.image.path,"images/v029/"+row.page_id+".png");
      if(prior.provenance.source_annotation_metadata.crop_xyxy)
        prior.provenance.source_annotation_metadata.crop_xyxy=bounds;
    }else assert.deepEqual(page.image,archived.image);
    assert.deepEqual(beforeReview.elements.map(e=>e.id),archived.elements.map(e=>e.id));
    const offset=adjusted?.offset_xy||[0,0];
    for(const [i,e] of archived.elements.entries()){
      const changed=latest.adjusted_boxes[e.id];
      const box=changed||e.bbox_xyxy;
      assert.deepEqual(beforeReview.elements[i].bbox_xyxy,box.map((v,k)=>v+offset[k%2]),e.id);
      assert.equal(beforeReview.elements[i].transcription,e.transcription);
      if(!changed)assert.equal(beforeReview.elements[i].crop_ref.pixel_sha256,e.crop_ref.pixel_sha256);
    }
  }else{
    // Keep the obscured mark beside the foliation out of the symbol library.
    const unresolved=page.elements.filter(e=>!e.symbol_id&&!e.transcription);
    assert.deepEqual(unresolved.map(e=>e.id),row.page_id==="s157_L"?["s157_L_refined_element_0003"]:[]);
    for(const e of unresolved){
      assert.equal(e.semantic_role,"metadata");
      assert.equal(e.element_type,"unknown");
      assert(e.review_flags.includes("element_type_review"));
    }
    if(!newBatch&&!newColumn)assert(oldLeaf.elements.every(e=>!(e.symbol_id&&e.transcription)));
    const boxes=page.elements.map(e=>e.bbox_xyxy.join(","));
    assert.equal(new Set(boxes).size,boxes.length);
  }
  assert.equal(page.image.path,row.image);
  assert.equal(hash(png),index[row.image]);
  assert(page.image.height>3700 && page.image.width>2500);
  if(!fresh){
    const before=decode(await read("v027/"+row.annotation));
    const shift=restore?.offset_xy||[0,0];
    assert.deepEqual(archived.elements.map(e=>e.id),before.elements.map(e=>e.id));
    for(const [i,e] of before.elements.entries()){
      const box=full.adjusted_boxes[e.id]||e.bbox_xyxy;
      assert.deepEqual(archived.elements[i].bbox_xyxy,box.map((v,k)=>v+shift[k%2]),e.id);
      assert.equal(archived.elements[i].transcription,e.transcription);
      if(!full.adjusted_boxes[e.id])assert.equal(archived.elements[i].crop_ref.pixel_sha256,e.crop_ref.pixel_sha256);
    }
  }
  assert.deepEqual(page.mappings,prior.mappings);
  assert.deepEqual(page.provenance,prior.provenance);
  assert.deepEqual(page.metadata,{...prior.metadata,primary:true,split:row.split});
  const all=new Map([...page.sections,...page.entries,...page.elements].map(o=>[o.id,o]));
  for(const parent of [...page.sections,...page.entries,...page.local_key_groups]){
    const boxes=(parent.child_ids||parent.section_ids).map(id=>all.get(id).bbox_xyxy);
    assert.deepEqual(parent.bbox_xyxy,[Math.min,Math.min,Math.max,Math.max].map((fn,i)=>fn(...boxes.map(b=>b[i]))));
  }
  for(const previous of prior.elements) {
    const e=all.get(previous.id);
    const change=edges.reassignments[e.id]||marks.reassignments[e.id]||visual.reassignments[e.id]||review.reassignments[e.id]||latest.reassignments[e.id]||full.reassignments[e.id]||audit.reassignments[e.id];
    assert.equal(e.symbol_id,change?change.symbol_id??null:previous.symbol_id);
    assert.equal(e.element_type==="symbol",shapes.has(e.id));
    if(previous.transcription)assert.equal(beforeReview.elements.find(o=>o.id===e.id).transcription,previous.transcription);
    if(e.transcription)assert.equal(e.element_type,e.symbol_id?"symbol":"readable");
    assert.equal(e.semantic_verification_status,"not_human_verified");
    const [x,y,r,b]=e.bbox_xyxy;
    assert.equal(e.crop_ref.width,r-x);
    assert.equal(e.crop_ref.height,b-y);
  }
  const document=catalog.documents.find(d=>d.pageId===page.page_id);
  assert.equal(document.primary,true);
  assert.equal(document.split,row.split);
  assert.equal(document.annotationV1,"/library/tranchedino/"+releasePath(row.annotation));
  assert.equal(document.metadata.visualPageRole,page.metadata.visual_page_role);
  assert.doesNotMatch(document.archiveReference,/supplementary|unassigned/i);
  assert.equal(document.metadata.acquisition_project,"23-03-12-A");
  assert.equal(page.metadata.acquisition_project,document.metadata.acquisition_project);
  assert.equal(page.metadata.acknowledgements,document.metadata.acknowledgements);
  assert.equal(page.metadata.research_attribution.author,"Stanislav Marochok");
  const view=editorView(page,shapes);
  for (const occurrence of page.symbol_occurrences) {
    const id=occurrence.element_id;
    const sample=samples.get(id);
    assert.equal(sample.id,occurrence.id);
    assert.equal(sample.sourceKey,document.id);
    assert.equal(sample.sourceSymbolId,oldElements.get(id)?.symbol_id??null);
    assert.equal(shapes.get(id).status==="unidentified"?null:shapes.get(id).code,occurrence.canonical_graphical_symbol_id);
    assert.deepEqual(sample.bbox,occurrence.bbox_xyxy);
    const shape=shapes.get(id);
    const element=view.elements.find(e=>e.id===id);
    assert.equal(element.symbol_id,shape.status==="unidentified"?null:shape.code);
    if (element.symbol_id) assert(["provisional","uncertain"].includes(readingIssue(element)));
    samples.delete(id);
  }
  assert.deepEqual(JSON.parse(editorText(view)),decode(current));
  const rows=readingRows(page);
  const sections=readingSections(page);
  assert.equal(sections.length,page.sections.length);
  assert.equal(sections.flatMap(s=>s.entries).length,rows.length);
  for (const section of sections) {
    const original=page.sections.find(s=>s.id===section.id);
    assert.deepEqual(section.entries.map(r=>r.id),original.child_ids);
    assert(section.entries.every(r=>r.section===section.id));
  }
  assert.equal(rows.length,page.entries.length);
  const readings=rows.flatMap(r=>r.single || [...r.plain,...r.alternatives.flat()]);
  assert.deepEqual(readings.map(e=>e.id).sort(),page.elements.map(e=>e.id).sort());
  for (const [i,mapping] of page.mappings.entries()) {
    assert.deepEqual(rows[i].plain.map(e=>e.id),mapping.plaintext_element_ids);
    assert.deepEqual(rows[i].alternatives.map(group=>group.map(e=>e.id)),mapping.ciphertext_alternatives);
  }
  for (const element of page.elements) {
    const issue=readingIssue(element);
    if (!element.transcription && !element.symbol_id) assert(["text","symbol","empty"].includes(issue));
    if (element.symbol_id) assert(["uncertain","provisional"].includes(issue));
    if (!element.symbol_id && element.transcription && element.review_flags.every(flag=>flag==="foreground_near_roi_boundary"))
      assert.equal(issue,"");
  }
  const files=(image,annotation)=>[new File([image],"page.png"),new File([annotation],"page.json")];
  const result=await importV1(state,files(png,current),store,tools);
  const [record]=result.pages;
  assert.equal(record.image.checksum,index[row.image]);
  assert.equal(record.layers[0].annotation.checksum,index[row.annotation]);
  assert.deepEqual(await importV1(result,files(png,current),store,tools),result);
  const editor=editorView(page);
  const tree=hierarchy(editor,false);
  assert.equal(tree.roots.length,page.sections.length);
  assert.equal(new Set(tree.sequence.map(o=>o.id)).size,editor.objects.length);
  for (const o of editor.objects) {
    const node=tree.nodes.get(o.id);
    assert.equal(node.parent?.obj.id,o.parent_id);
    assert.deepEqual(node.children.map(child=>child.obj.id),o.child_ids||[]);
  }
  assert.deepEqual(JSON.parse(editorText(editor)),page);
  const element = editor.objects.find(o=>o.kind==="element");
  element.transcription="Test ž";
  const edited=editorText(editor);
  await validateReview(JSON.parse(edited));
  assert.equal(JSON.parse(edited).elements[0].transcription,"Test ž");
  await assert.rejects(importV1(result,files(png,edited),store,tools));
  await assert.rejects(importV1(state,files(png.subarray(1),current),store,tools));
  element.parent_id="missing";
  await assert.rejects(validateReview(JSON.parse(editorText(editor))));
  assert.equal(state.pages.length,0);
  saved.clear();
}
assert.equal(samples.size,0);
console.log("Passed all",manifest.pages.length,"pair, editor, duplicate and conflict tests and",shapes.size,"symbol links");
