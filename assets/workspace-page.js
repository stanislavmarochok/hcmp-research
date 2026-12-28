// Workspace boxes stay normalized in storage. Build a view model for the
// shared hierarchy and transcription components without modifying the upload.
export function workspacePage(annotations,width,height,roles,labels){
  const objects=annotations.map((box,index)=>{
    const {x,y,w,h,type,id,caption,parent}=box;
    const readings=box.tokenKind==="untranscribed"?[]:box.variants?.filter(Boolean)||[];
    const symbol=box.symbol||(box.elementType==="symbol"?readings.join(" / "):"");
    return {id,number:index+1,kind:type,parent_id:parent,child_ids:[],caption,
      bbox_xyxy:[x*width,y*height,(x+w)*width,(y+h)*height],
      section_type:type==="section"?caption||labels.section:undefined,
      element_type:box.elementType,semantic_role:roles.get(id),
      symbol_id:symbol,transcription:symbol?"":box.tokenKind==="space"?labels.literalSpace:readings.join(" / ")};
  });
  const byId=new Map(objects.map(o=>[o.id,o]));
  for(const obj of objects)byId.get(obj.parent_id)?.child_ids.push(obj.id);
  const elements=objects.filter(o=>o.kind==="element");
  const sections=objects.filter(o=>o.kind==="section");
  const entries=objects.filter(o=>o.kind==="pair"||o.kind==="line");
  const mappings=[];
  for(const entry of entries){
    if(entry.kind!=="pair")continue;
    const plain=entry.child_ids.filter(id=>roles.get(id)==="plaintext");
    if(plain.length)mappings.push({entry_id:entry.id,plaintext_element_ids:plain,
      ciphertext_alternatives:entry.child_ids.filter(id=>!plain.includes(id)).map(id=>[id])});
  }
  // An ungrouped element still needs a selectable transcription row.
  const groups=new Set(entries.map(o=>o.id));
  for(const element of elements)if(!groups.has(element.parent_id))
    entries.push({id:element.id,child_ids:[element.id],parent_id:element.parent_id});
  return {objects,elements,sections,entries,mappings,workspace:true};
}
