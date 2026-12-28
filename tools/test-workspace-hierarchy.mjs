import assert from "node:assert/strict";
import {workspaceHierarchy,storeHierarchy,loadHierarchy} from "../assets/workspace-hierarchy.js";
import {workspacePage} from "../assets/workspace-page.js";
import {hierarchy} from "../assets/annotation-order.js";
import {readingSections} from "../assets/key-readings.js";

const boxes = [
  {id:"s",type:"section",x:.1,y:.1,w:.5,h:.5},
  {id:"large",type:"pair",x:.2,y:.2,w:.6,h:.6},
  {id:"p",type:"pair",x:.4,y:.4,w:.3,h:.3},
  {id:"tie",type:"pair",x:.4,y:.4,w:.3,h:.3},
  {id:"e",type:"element",x:.3,y:.3,w:.2,h:.2},
  {id:"f",type:"element",x:.65,y:.65,w:.1,h:.1},
  {id:"outside",type:"element",x:.81,y:.81,w:.1,h:.1},
  {id:"solo",type:"element",x:.1,y:.1,w:.05,h:.05,parent:"s"},
].map(Object.freeze);
const model=(data=boxes,locks=[])=>workspaceHierarchy("key",data,new Set(locks));
const can=(ids,target)=>model().canMove(new Set(ids),target);
assert(can(["e"],"s"));
assert(can(["p"],"s"));
assert(can(["e","f"],"p"));
assert(!can(["e","f"],"s"));
assert(!can(["p"],"large"));
assert(!can(["outside"],"p"));
assert(!can(["s"],"p"));
assert(!can(["e"],"missing"));
assert(can(["e","p"],""));

const assigned=model().assign();
assert.deepEqual(assigned.map(b=>b.parent),[undefined,"s","s","s","p","p",undefined,"s"]);
assert(model(assigned).assign().every((box,i)=>box===assigned[i]));
assert.equal(model(boxes,["p"]).assign()[4].parent,"tie");
assert.equal(model(boxes,["e"]).assign()[4].parent,undefined);
assert(!model(assigned,["e"]).canMove(new Set(["p"]),""));
assert(!model(boxes,["s"]).canMove(new Set(["e"]),"s"));

const manual=assigned.map(box=>box.id==="e"?{...box,parent:"s"}:box.id==="f"?{...box,parent:""}:box);
const resized=model(manual).assign(new Set(["p","e","f"]));
assert.deepEqual(resized,manual);
assert.deepEqual(model(manual).assign(),assigned);
const stored=storeHierarchy(manual);
assert.equal(stored[4].parent,"");
assert.equal(stored[4].sectionParent,"s");
assert.equal(stored[5].sectionParent,undefined);
assert.deepEqual(loadHierarchy(stored),manual);
assert.equal(loadHierarchy(stored.slice(1)).find(b=>b.id==="e").parent,"");
const page=workspacePage(loadHierarchy(stored),1000,800,new Map(),{section:"Section"});
const tree=hierarchy(page,false);
assert.equal(tree.nodes.get("e").parent.obj.id,"s");
assert(!tree.nodes.get("f").parent);
assert(readingSections(page)[0].entries.some(row=>row.id==="e"));
console.log("Workspace parent choices, center assignment, locks, manual overrides and save round trip passed.");
