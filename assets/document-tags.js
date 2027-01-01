// Tags are a set per document. A local change stores just the difference so
// newly published tags still reach readers who have their own collections.
export const tagName = value => String(value??"").normalize("NFC").trim().replace(/\s+/gu," ").toLowerCase();
export const uniqueTags = tags => [...new Set(tags.map(tagName).filter(Boolean))].sort();
export function tagsOf(doc,changes) {
  const change=changes?.[doc.id];
  return uniqueTags([...(doc.tags||[]).filter(tag=>!change?.remove?.includes(tag)),...change?.add||[]]);
}
export function editTags(docs,changes,tag,remove) {
  const result={...changes};
  tag=tagName(tag);
  if (!tag) return result;
  for (const doc of docs) {
    const current=new Set(tagsOf(doc,changes));
    if (remove) current.delete(tag);
    else current.add(tag);
    const original=new Set(doc.tags);
    const add=[...current].filter(t=>!original.has(t));
    const hidden=[...original].filter(t=>!current.has(t));
    if (!add.length&&!hidden.length) delete result[doc.id];
    else result[doc.id]={add,remove:hidden};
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

// Include labels on contributions beyond the first page of library results.
export function documentTags(catalog,userId) {
  const changes=loadTags(tagKey(userId));
  const map=new Map();
  for (const id of Object.keys(changes)) map.set(id,tagsOf({id},changes));
  for (const doc of catalog?.documents||[]) map.set(doc.id,tagsOf(doc,changes));
  return {options:uniqueTags([...map.values()].flat()),get:row=>map.get(row.id)||[]};
}
