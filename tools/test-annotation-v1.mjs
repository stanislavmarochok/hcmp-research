import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {importV1,editorView,editorText,decode,validateReview,root} from "../assets/annotation-v1.js";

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
const manifest=decode(await read("dataset.json"));
const index=decode(await read("files.json"));
const state={pages:[],sources:[]};
for(const row of manifest.pages) {
  const raw=await read(row.annotation);
  const png=await read(row.image);
  const page=decode(raw);
  const files=(image,annotation)=>[new File([image],"page.png"),new File([annotation],"page.json")];
  const result=await importV1(state,files(png,raw),store,tools);
  const [record]=result.pages;
  assert.equal(record.image.checksum,index[row.image]);
  assert.equal(record.layers[0].annotation.checksum,index[row.annotation]);
  assert.deepEqual(await importV1(result,files(png,raw),store,tools),result);
  const editor=editorView(page);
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
console.log("Passed all",manifest.pages.length,"pair, editor, duplicate and conflict tests");
