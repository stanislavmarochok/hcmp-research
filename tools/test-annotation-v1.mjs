import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {importV1,editorView,editorText,reviewBytes,decode,validateReview,root,releasePath} from "../assets/annotation-v1.js";
import {readingIssue,readingRows,readingSections} from "../assets/key-readings.js";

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
const manifest=decode(await read("v024/dataset.json"));
const index=decode(await read("v024/files.json"));
const catalog=decode(await read("../catalog.json"));
assert(!("families" in catalog));
for (const s of catalog.symbols) {
  assert(!("families" in s || "similar" in s || "similarSamples" in s));
}
const original=decode(await read("v022/symbol_library.json"));
const revised=decode(await read(releasePath("symbol_library.json")));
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
const state={pages:[],sources:[]};
for(const row of manifest.pages) {
  const raw=await read(releasePath(row.annotation));
  const retightened=["s088_L","s088_R","s091_L"].includes(row.page_id);
  const newLeaf=retightened || ["s084_L","s085_L","s086_L","s086_R","s087_R"].includes(row.page_id);
  const oldElements=new Map();
  if (newLeaf) {
    assert.equal(row.split,"supplementary");
    const sheet=decode(raw);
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
      if(e.element_type!=="symbol") assert(!shapes.has(e.id));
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
  const page=decode(raw);
  const document=catalog.documents.find(d=>d.pageId===page.page_id);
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
  assert.deepEqual(JSON.parse(editorText(view)),decode(raw));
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
    if (element.transcription && element.review_flags.every(flag=>flag==="foreground_near_roi_boundary"))
      assert.equal(issue,"");
  }
  const files=(image,annotation)=>[new File([image],"page.png"),new File([annotation],"page.json")];
  const result=await importV1(state,files(png,raw),store,tools);
  const [record]=result.pages;
  assert.equal(record.image.checksum,index[row.image]);
  assert.equal(record.layers[0].annotation.checksum,index[row.annotation]);
  assert.deepEqual(await importV1(result,files(png,raw),store,tools),result);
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
  await assert.rejects(importV1(state,files(png.subarray(1),raw),store,tools));
  element.parent_id="missing";
  await assert.rejects(validateReview(JSON.parse(editorText(editor))));
  assert.equal(state.pages.length,0);
  saved.clear();
}
assert.equal(samples.size,0);
console.log("Passed all",manifest.pages.length,"pair, editor, duplicate and conflict tests and",shapes.size,"symbol links");
