import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {creditFields,packNotes,unpackDocument} from "../assets/document-credits.js";
import {research} from "../assets/research-copy.js";

const notes="A note with accents · Ž\nSecond line\n";
const fields={acquisition_project:"23-03-12-A",acknowledgements:research.en.ack};
assert.equal(packNotes({notes}),notes);
assert.deepEqual(unpackDocument({notes}),{notes});
for(const kind of ["key","message"]){
  const record={kind,notes,...fields,acknowledgements:"First line\nĎakujem."};
  const stored={kind,notes:packNotes(record)};
  assert.deepEqual(unpackDocument(stored),record);
  assert.equal(packNotes(unpackDocument(stored)),stored.notes);
  assert.equal(packNotes({...record,acquisition_project:"",acknowledgements:""}),notes);
}
const malformed={notes:notes+"\n\n[HCMP document credits v1]\nthis is a note"};
assert.deepEqual(unpackDocument(malformed),malformed);
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const documents=JSON.parse(await read("library/catalog.json")).documents;
const keys=documents.filter(d=>d.annotationV1);
assert.equal(keys.length,14);
for(const key of keys){
  assert.deepEqual(creditFields(key),fields);
  assert.deepEqual(creditFields(JSON.parse(await read(key.annotationV1.slice(1)))),fields);
  for(const [language,prefix] of [["en",""],["sk","sk/"]]){
    const body=await read(prefix+"library/documents/"+key.id+"/index.html");
    assert(body.includes(research[language].ack));
    assert(body.includes("VEGA 2/0054/24"));
  }
}
const md=await read("library/tranchedino/v022/README.md");
assert(md.includes(fields.acknowledgements));
assert(md.includes(research.en.contributions));
console.log("Passed notes, credits, 14 JSON documents, bilingual static pages and README checks.");
