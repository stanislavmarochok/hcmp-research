// Document labels travel with the published record. Personal changes are a
// per-profile difference, so future shared additions still reach the reader.
export const tagName = value => String(value??"").normalize("NFC").trim().replace(/^#+\s*/u,"").replace(/\s+/gu," ").toLowerCase();
export const uniqueTags = tags => [...new Set((Array.isArray(tags)?tags:[]).filter(t=>typeof t==="string").map(tagName).filter(Boolean))].sort();
export function tagsOf(doc,changes) {
  const change=changes?.[doc.id];
  return uniqueTags([...uniqueTags(doc.tags).filter(tag=>!change?.remove?.includes(tag)),...change?.add||[]]);
}
export function setTags(doc,changes,tags) {
  const result={...changes},current=new Set(uniqueTags(tags)),original=new Set(uniqueTags(doc.tags));
  const add=[...current].filter(t=>!original.has(t));
  const remove=[...original].filter(t=>!current.has(t));
  if (!add.length&&!remove.length) delete result[doc.id];
  else result[doc.id]={add,remove};
  return result;
}
export function editTags(docs,changes,tag,remove) {
  const result={...changes};
  tag=tagName(tag);
  if (!tag) return result;
  for (const doc of docs) {
    const current=new Set(tagsOf(doc,changes));
    if (remove) current.delete(tag);
    else current.add(tag);
    const diff=setTags(doc,{},[...current]);
    if (diff[doc.id]) result[doc.id]=diff[doc.id];
    else delete result[doc.id];
  }
  return result;
}

export const tagKey=userId=>"hcmp.document-tags.v1."+(userId||"guest");
export function loadTags(key) {
  try {
    const value=JSON.parse(localStorage.getItem(key));
    if (value&&typeof value==="object"&&Object.values(value).every(row=>[row?.add,row?.remove].every(Array.isArray))) return value;
  } catch {}
  return {};
}
export function saveTags(key,value) {
  localStorage.setItem(key,JSON.stringify(value));
  window.dispatchEvent(new CustomEvent("hcmp:tags",{detail:key}));
}
export function watchTags(key,notify) {
  const sync=e=>{if (e.type==="storage"?(!e.key||e.key===key):e.detail===key) notify(loadTags(key))};
  window.addEventListener("storage",sync);
  window.addEventListener("hcmp:tags",sync);
  return ()=>{
    window.removeEventListener("storage",sync);
    window.removeEventListener("hcmp:tags",sync);
  };
}

// Workspace rows carry labels directly, even when they are paginated separately.
export function documentTags(catalog,userId,changes=loadTags(tagKey(userId))) {
  const map=new Map();
  for (const id of Object.keys(changes)) map.set(id,tagsOf({id},changes));
  for (const doc of catalog?.documents||[]) map.set(doc.id,tagsOf(doc,changes));
  return {options:uniqueTags([...map.values()].flat()),get:row=>Array.isArray(row.tags)?tagsOf(row,changes):map.get(row.id)||[]};
}
