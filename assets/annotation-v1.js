// The immutable release index is generated only after full schema and pixel validation.
export const root = new URL("../library/tranchedino/", import.meta.url);
export const url = path => new URL(path, root).href;
export const decode = bytes => JSON.parse(new TextDecoder().decode(bytes));
export async function fetchBytes(path) {
  const response = await fetch(url(path));
  if (!response.ok) throw Error("Cannot load " + path);
  return new Uint8Array(await response.arrayBuffer());
}
const check = (ok, where) => { if (!ok) throw Error("Invalid or conflicting HCMP data · " + where); };
const arrays = ["sections", "entries", "elements"];
export const isV1 = page => page?.schema_version === "hcmp.annotation.v1";

// Present the existing editor with its flat object view. Never persist that projection.
export function editorView(page, libraryShapes) {
  // Only public, read-only views receive this overlay. Saving uses the source layer.
  if (libraryShapes && isV1(page)) {
    page = {...page, elements:page.elements.map(e=>{
      const shape = libraryShapes.get(e.id);
      return shape?.status==="provisional" ? {...e,symbol_id:shape.code,libraryMatch:{original:e.symbol_id}} : e;
    })};
  }
  return isV1(page) ? { ...page, objects: arrays.flatMap(name => page[name]) } : page;
}
export function editorText(page) {
  if (!isV1(page)) return JSON.stringify(page, null, 2);
  const {objects, ...source} = page;
  const byId = new Map(objects.map(o => {
    if (!o.libraryMatch) return [o.id,o];
    const {libraryMatch,...original}=o;
    return [o.id,{...original,symbol_id:libraryMatch.original}];
  }));
  for (const name of arrays) source[name] = page[name].map(o => byId.get(o.id));
  source.symbol_occurrences = page.symbol_occurrences.map(o => {
    const element = byId.get(o.element_id);
    return {...o, bbox_xyxy:element.bbox_xyxy, canonical_graphical_symbol_id:element.symbol_id};
  });
  return JSON.stringify(source, null, 2);
}

// Only the validated v0.20 release and reviews of its existing records are imported.
// Resolve samples and crops against the original release, including on loose pair upload.
async function release() {
  const [index, manifest, schema] = await Promise.all(
    ["files.json","dataset.json","schemas/page.schema.json"].map(async path => decode(await fetchBytes(path))));
  return {index,manifest,schema};
}

// Keywords used by the bundled page.schema.json (the uploaded archive cannot replace it).
function validate(value, schema, path) {
  const type = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  if (schema.type) check([schema.type].flat().some(t => t === type || t === "integer" && Number.isInteger(value)), path);
  if ("const" in schema) check(schema.const === value, path);
  if (schema.enum) check(schema.enum.includes(value), path);
  if (type === "number") check(!(value < schema.minimum), path);
  if (type === "string") {
    check(!(value.length < schema.minLength), path);
    if (schema.pattern) check(new RegExp(schema.pattern).test(value), path);
  }
  if (type === "array") {
    check(!(value.length < schema.minItems || value.length > schema.maxItems), path);
    if (schema.uniqueItems) check(new Set(value).size === value.length, path);
    if (schema.items) value.forEach((v,i) => validate(v,schema.items,path+"["+i+"]"));
  }
  if (type === "object") {
    for (const k of schema.required || []) check(Object.hasOwn(value,k), path+"."+k);
    for (const [k,v] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties || {},k)) validate(v,schema.properties[k],path+"."+k);
      else check(schema.additionalProperties !== false,path+"."+k);
    }
  }
}

export async function validateReview(page, info, row) {
  info ||= await release();
  row ||= info.manifest.pages.find(r => r.page_id === page.page_id);
  check(row,page.page_id);
  validate(page, info.schema, row.annotation);
  const original = decode(await fetchBytes(row.annotation));
  const same = (a,b,where) => check(JSON.stringify(a) === JSON.stringify(b),where);
  for (const key of ["page_id","dataset_id","dataset_version","image","provenance","local_key_groups","mappings"])
    same(page[key],original[key],key);
  for (const key of ["split","primary","physical_key_id","source_spread"]) same(page.metadata[key],row[key],key);
  const elements = new Map(page.elements.map(e => [e.id,e]));
  for (const key of [...arrays,"symbol_occurrences"]) {
    check(page[key].length === original[key].length,key);
    page[key].forEach((obj,i) => {
      const old = original[key][i];
      for (const field of ["id","kind","parent_id","child_ids","element_id","crop_ref","symbol_id","canonical_graphical_symbol_id"])
        same(obj[field],old[field],key+" "+field);
      const [x,y,right,bottom] = obj.bbox_xyxy;
      check(x < right && y < bottom && right <= page.image.width && bottom <= page.image.height,obj.id);
      if (key === "symbol_occurrences") same(obj.bbox_xyxy,elements.get(obj.element_id).bbox_xyxy,obj.id);
    });
  }
}

export async function importV1(state, inputs, store, tools, progress = () => {}) {
  const {unzip,hash,thumbnail,summary} = tools;
  const read = async file => new Uint8Array(await file.arrayBuffer());
  let batch, archive, files, pair;
  const zip = inputs.find(f => /\.zip$/i.test(f.name));
  if (zip) {
    archive = await read(zip);
    const header = unzip(archive, path => path === "dataset.json")["dataset.json"];
    if (!header || decode(header).schema_version !== "hcmp.dataset.v1") return null;
    check(inputs.length === 1,"choose a single ZIP");
    files = unzip(archive);
    batch = zip.name;
  } else {
    for (const file of inputs.filter(f => /\.json$/i.test(f.name))) {
      const bytes = await read(file);
      if (isV1(decode(bytes))) pair = bytes;
    }
    if (!pair) return null;
    check(inputs.length === 2 && inputs.some(f => /\.png$/i.test(f.name)),"choose a PNG and its JSON together");
  }
  const info = await release();
  let rows = info.manifest.pages;
  if (pair) {
    const id = decode(pair).page_id;
    rows = rows.filter(row => row.page_id === id);
    check(rows.length === 1, id);
    files = {[rows[0].annotation]:pair,[rows[0].image]:await read(inputs.find(f => /\.png$/i.test(f.name)))};
  } else {
    check(Object.keys(files).length === Object.keys(info.index).length,"ZIP members");
    for (const [name,digest] of Object.entries(info.index)) {
      check(files[name],name);
      if (!name.startsWith("annotations/")) check(await hash(files[name]) === digest,name);
    }
  }
  const next = structuredClone(state);
  const pending = [];
  for (const row of rows) {
    progress("Checking " + row.page_id);
    const image = files[row.image], bytes = files[row.annotation];
    check(await hash(image) === info.index[row.image],row.image);
    const doc = decode(bytes);
    await validateReview(doc,info,row);
    const existing = next.pages.find(p => p.namespace === "hcmp.annotation.v1" && p.pageId === row.page_id);
    if (existing) check(existing.layers[0].annotation.checksum === await hash(bytes) &&
      existing.image.checksum === info.index[row.image], row.page_id);
    pending.push({row,doc,image,bytes,existing});
  }
  // No writes occur until every record and file has passed validation.
  const source = next.sources.find(s => s.v1);
  if (batch && !source) {
    check(!next.sources.some(s => s.name === batch),batch);
    next.sources.push({name:batch,v1:true,blob:await store.put(archive)});
  }
  for (const {row,doc,image,bytes,existing} of pending) {
    if (existing) {
      if (batch) existing.layers[0].source = source?.name || batch;
      continue;
    }
    progress("Importing " + row.page_id);
    const thumb = await thumbnail(image);
    const layer = {path:row.annotation,annotation:await store.put(bytes),source:source?.name || batch};
    next.pages.push({id:"tranchedino-"+row.page_id,namespace:"hcmp.annotation.v1",pageId:row.page_id,
      kind:"key",sourceTitle:"Tranchedino · "+row.page_id,sourceStatus:doc.metadata.review_status,
      filename:row.image.split("/").pop(),split:row.split,keyId:row.physical_key_id,review:{},
      width:doc.image.width,height:doc.image.height,image:await store.put(image),
      thumbnail:await store.put(thumb.bytes),layers:[layer],activeLayer:row.annotation,summary:summary(editorView(doc))});
  }
  return next;
}
