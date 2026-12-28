import assert from "node:assert/strict";
import {workspacePage} from "../assets/workspace-page.js";
import {hierarchy} from "../assets/annotation-order.js";
import {readingRows,readingIssue} from "../assets/key-readings.js";

const box={x:.25,y:.5,w:.125,h:.25};
const annotations=[
  {id:"s",type:"section",caption:"alphabet"},
  {id:"p",type:"pair",parent:"s"},
  {id:"a",type:"element",parent:"p",variants:["A"],elementType:"readable"},
  {id:"b",type:"element",parent:"p",symbol:"SYM_0301",elementType:"symbol"},
  {id:"c",type:"element",parent:"p",variants:["7","9"]},
  {id:"d",type:"element",tokenKind:"untranscribed",variants:["?placeholder"]},
].map(item=>Object.freeze({...box,...item}));
const roles=new Map([["a","plaintext"],["b","ciphertext"],["c","ciphertext"]]);
const page=workspacePage(annotations,800,400,roles,{section:"Section"});
const tree=hierarchy(page,false);
assert.deepEqual(tree.sequence.map(o=>o.id),["s","p","a","b","c","d"]);
assert.deepEqual(tree.nodes.get("a").obj.bbox_xyxy,[200,200,300,300]);
assert.equal(tree.nodes.get("b").parent.parent.obj.id,"s");
assert.equal(tree.nodes.get("p").name,"A → SYM_0301 / 7 / 9");
const [pair,solo]=readingRows(page);
assert.equal(pair.plain[0].transcription,"A");
assert.deepEqual(pair.alternatives.map(items=>items[0].id),["b","c"]);
assert.equal(readingIssue(solo.single[0]),"empty");
const letter=workspacePage([{...box,id:"l",type:"line"},{...box,id:"e",parent:"l",type:"element",tokenKind:"space"}],
  800,400,new Map(),{literalSpace:"Space"});
assert.equal(readingRows(letter)[0].single[0].transcription,"Space");
assert.equal(letter.sections.length,0);
console.log("Workspace hierarchy, pair readings, orphan elements and encrypted lines passed.");
