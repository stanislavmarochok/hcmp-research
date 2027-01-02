// The immutable release index is generated only after full schema and pixel validation.
export const root = new URL("../library/tranchedino/", import.meta.url);
export const url = path => new URL(path, root).href;
const versions = ["0.21","0.22","0.23","0.24","0.25","0.26","0.27","0.28","0.29","0.30","0.31","0.32","0.33","0.34","0.35","0.36","0.37","0.38"];
export const activeVersion = versions.at(-1);
export function releaseSince(version,first="0.21") {
  const start = versions.indexOf(first);
  return start >= 0 && versions.includes(version,start);
}
export const releasePath = (path,version=activeVersion) => {
  if (!releaseSince(version) || /^(images|symbols|refined_crops)\//.test(path)) return path;
  if (path.startsWith("schemas/") && !releaseSince(version,"0.31")) return path;
  return path.startsWith("symbol-crops/")?"../"+path:"v"+version.replace(".","")+"/"+path;
};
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
// Render published corrections separately from the checksummed release.
export function reviewBytes(bytes,edits) {
  if(!edits)return bytes;
  const page=editorView(decode(bytes));
  // Older reviews saved the entire metadata object, including release-owned fields.
  if(edits.metadata) {
    const {primary,split}=page.metadata;
    page.metadata={...page.metadata,...edits.metadata,primary,split};
  }
  page.objects=page.objects.map(item=>({...item,...edits[item.id]}));
  return new TextEncoder().encode(editorText(page));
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
  source.symbol_occurrences = page.symbol_occurrences.filter(o=>
    byId.get(o.element_id)?.element_type!=="readable" || page.elements.find(e=>e.id===o.element_id)?.element_type==="readable"
  ).map(o => {
    const element = byId.get(o.element_id);
    return {...o, bbox_xyxy:element.bbox_xyxy, canonical_graphical_symbol_id:element.symbol_id,
      ...(o.canonical_graphical_symbol_id!==element.symbol_id?{status:element.symbol_id?"human_draft":"unresolved"}:{})};
  });
  const known=new Set(source.symbol_occurrences.map(o=>o.element_id));
  for(const item of source.elements)if(item.symbol_id&&!known.has(item.id)){
    source.symbol_occurrences.push({id:item.id+"_occ",element_id:item.id,bbox_xyxy:item.bbox_xyxy,
      canonical_graphical_symbol_id:item.symbol_id,status:"human_draft"});
  }
  return JSON.stringify(source, null, 2);
}

// Validate edits against the correct baseline for each installed release.
// Resolve samples and crops against the original release, including on loose pair upload.
async function release(version) {
  const [index, manifest, schema] = await Promise.all(
    ["files.json","dataset.json","schemas/page.schema.json"].map(async path => decode(await fetchBytes(releasePath(path,version??"0.20")))));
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

export async function validateReview(page, info, row, custom=false, review=false) {
  info ||= await release(page.dataset_version);
  if (custom) {
    validate(page, info.schema, page.page_id);
    check(/^[\w-]{1,100}$/.test(page.page_id), "page_id");
    const all=new Map();
    for (const key of [...arrays,"symbol_occurrences"]) for (const item of page[key]) {
      check(!all.has(item.id),item.id);
      all.set(item.id,item);
      const [x,y,right,bottom]=item.bbox_xyxy;
      check(x>=0 && y>=0 && x<right && y<bottom && right<=page.image.width && bottom<=page.image.height,item.id);
    }
    for (const [parents,children] of [["sections","entries"],["entries","elements"]]) {
      const remaining=new Map(page[children].map(e=>[e.id,e.parent_id]));
      for (const p of page[parents]) for (const id of p.child_ids) {
        check(remaining.get(id)===p.id,id);
        remaining.delete(id);
      }
      check(!remaining.size,children);
    }
    for (const m of page.mappings) {
      const entry=all.get(m.entry_id);
      check(entry?.kind==="entry" && [...m.plaintext_element_ids,...m.ciphertext_alternatives.flat()]
        .every(id=>entry.child_ids.includes(id)),m.id);
    }
    for (const occ of page.symbol_occurrences) {
      const element=all.get(occ.element_id);
      check(element?.kind==="element" && occ.canonical_graphical_symbol_id===element.symbol_id &&
        JSON.stringify(occ.bbox_xyxy)===JSON.stringify(element.bbox_xyxy),occ.id);
    }
    return;
  }
  row ||= info.manifest.pages.find(r => r.page_id === page.page_id);
  check(row,page.page_id);
  validate(page, info.schema, row.annotation);
  const original = decode(await fetchBytes(releasePath(row.annotation,info.manifest.dataset_version)));
  const same = (a,b,where) => check(JSON.stringify(a) === JSON.stringify(b),where);
  for (const key of ["page_id","dataset_id","dataset_version","image","provenance","local_key_groups","mappings"])
    same(page[key],original[key],key);
  for (const key of ["split","primary","physical_key_id","source_spread"]) same(page.metadata[key],row[key],key);
  const elements = new Map(page.elements.map(e => [e.id,e]));
  if(review){
    const seen=new Set();
    for(const o of page.symbol_occurrences){
      const element=elements.get(o.element_id);
      check(element&&!seen.has(o.element_id)&&element.symbol_id===o.canonical_graphical_symbol_id,o.id);
      same(o.bbox_xyxy,element.bbox_xyxy,o.id);
      seen.add(o.element_id);
    }
    for(const element of page.elements)if(element.symbol_id)check(seen.has(element.id)&&element.element_type==="symbol",element.id);
  }
  for (const key of [...arrays,"symbol_occurrences"]) {
    if(review&&key==="symbol_occurrences")continue;
    check(page[key].length === original[key].length,key);
    page[key].forEach((obj,i) => {
      const old = original[key][i];
      for (const field of ["id","kind","parent_id","child_ids","element_id","crop_ref","symbol_id","canonical_graphical_symbol_id"])
        if(!review||field!=="symbol_id")same(obj[field],old[field],key+" "+field);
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
  const info = await release(decode(pair || files["dataset.json"]).dataset_version);
  let rows = info.manifest.pages;
  if (pair) {
    const page=decode(pair), id=page.page_id;
    rows = rows.filter(row => row.page_id === id);
    if (!rows.length && tools.allowNewPages) {
      await validateReview(page,info,null,true);
      const file=inputs.find(f=>/\.png$/i.test(f.name));
      const data=await read(file);
      check(data[0]===137 && data[1]===80 && data[2]===78 && data[3]===71,file.name);
      const thumb=await thumbnail(data);
      check(thumb.width===page.image.width && thumb.height===page.image.height,file.name);
      const bitmap=await createImageBitmap(file,{colorSpaceConversion:"none"});
      const canvas=document.createElement("canvas");
      canvas.width=bitmap.width;canvas.height=bitmap.height;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(bitmap,0,0);
      bitmap.close();
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const rgb=new Uint8Array(canvas.width*canvas.height*3);
      for (let i=0,j=0;i<rgba.length;i+=4) {
        rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2];
      }
      check(await hash(rgb)===page.image.rgb_pixel_sha256,"PNG pixels · "+file.name);
      const old=state.pages.find(p=>p.pageId===id);
      if (old) {
        check(old.image?.checksum===await hash(data) && old.layers[0]?.annotation.checksum===await hash(pair),id);
        return state;
      }
      const layer={path:file.name.replace(/\.png$/i,".json"),annotation:await store.put(pair)};
      const record={id:crypto.randomUUID(),namespace:"hcmp.annotation.v1",custom:true,pageId:id,
        kind:"key",filename:file.name,sourceStatus:page.metadata.review_status,split:page.metadata.split,
        keyId:page.metadata.physical_key_id,review:{},width:thumb.width,height:thumb.height,
        thumbnail:await store.put(thumb.bytes),image:await store.put(data),layers:[layer],
        activeLayer:layer.path,summary:summary(editorView(page))};
      return {...state,pages:[...state.pages,record]};
    }
    check(rows.length === 1, id);
    files = {[rows[0].annotation]:pair,[rows[0].image]:await read(inputs.find(f => /\.png$/i.test(f.name)))};
  } else {
    // Previously downloaded ZIPs must still match their original metadata checksums.
    const previousMetadata = {
      "0.23": {
        "README.md": "237efcb5caf9d07ff359fdbaa47cdaa2180eaba16a949792d9f190a1dae44d34",
        "visual_families.json": "0bb8eae2a9373719275c98f80abf178f3acbc37e49f2e5ebccc501a5ad6bdc19"
      },
      "0.24": {
        "README.md": "cc0a70f81b48d23126d89b1ecf79e6d150c8c8083e4aa9e8fdccf9e291e14a25",
        "visual_families.json": "95fc17c2292b219a5fc04b02cfd0412e0ee9962b182fa0128b43b2590aa88900"
      }
    }[info.manifest.dataset_version];
    if(previousMetadata && files["visual_families.json"]) {
      info.index = {...info.index,...previousMetadata};
    }
    // Task ZIPs may carry a complete release plus derivative labels and crops.
    // Only the verified original members belong in an archival source.
    if (files["manifest.json"]) {
      const report=decode(files["manifest.json"]);
      check(report.dataset_id===info.manifest.dataset_id &&
        report.dataset_version===info.manifest.dataset_version &&
        Array.isArray(report.tasks) && report.tasks.includes("complete"),"task manifest");
      for (const name of Object.keys(files)) if (!Object.hasOwn(info.index,name)) {
        check(/^(?:manifest\.json|data\.yaml|(?:train|val|test|supplementary|unassigned)\.txt|symbols\/compositions\.json|(?:htr|types|symbols)\/labels\.json|coco\/instances_\w+\.json|labels\/[\w-]+\.txt|crops\/\w+\/[\w-]+\/\d+\.png)$/.test(name),name);
        delete files[name];
      }
      archive=tools.zip(files);
    }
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
    await validateReview(doc,info,row,false,releaseSince(doc.dataset_version,"0.24")&&!!tools.allowNewPages);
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
