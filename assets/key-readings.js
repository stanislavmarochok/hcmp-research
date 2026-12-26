// Read only the relationships in the source page. Physical order is not a mapping.
export function readingIssue(element) {
  if (element.kind !== "element") return "";
  const text = element.transcription?.trim();
  const symbol = element.symbol_id?.trim();
  if (element.element_type === "symbol" && !symbol) return "symbol";
  if (element.element_type === "readable" && !text) return "text";
  if (!text && !symbol) return "empty";
  if (element.element_type === "unknown" || /[?�]/u.test(text || "") ||
      Object.values(element.hcmp_review || {}).includes("uncertain") ||
      /uncertain|provisional|unresolved/i.test(element.status || "") ||
      element.review_flags?.some(flag => /review|uncertain|requires_reference|possible_|no_visible_ciphertext/.test(flag))) {
    return "uncertain";
  }
  if (element.libraryMatch || symbol && Object.entries(element).some(([field,review]) =>
    field.startsWith("visual_symbol_review_") && review?.decision === "provisional_match")) return "provisional";
  return "";
}

export function readingRows(page) {
  const elements = new Map(page.elements.map(e => [e.id,e]));
  const resolve = ids => ids.map(id => elements.get(id)).filter(Boolean);
  const entries = new Map(page.entries.map(e => [e.id,e]));
  const pairs = page.mappings.map(mapping => ({
    id:mapping.entry_id, section:entries.get(mapping.entry_id)?.parent_id,
    plain:resolve(mapping.plaintext_element_ids),
    alternatives:mapping.ciphertext_alternatives.map(resolve)
  }));
  const mapped = new Set(pairs.map(p => p.id));
  const other = page.entries.filter(e => !mapped.has(e.id)).map(entry => ({
    id:entry.id, section:entry.parent_id, single:resolve(entry.child_ids)
  }));
  return [...pairs,...other];
}

const sectionLabels = {
  heading:["Heading","Nadpis"], alphabet:["Alphabet","Abeceda"],
  ngram_doubled_letters:["N-grams","N-gramy"], null_symbols:["Nulls","Nulové symboly"],
  expressions:["Expressions","Výrazy"], nomenclator_column:["Codebook","Nomenklátor"],
  cross_reference_note:["Cross-reference","Odkaz"], unassigned_standalone:["Other","Ostatné"]
};

export function readingSections(page,sk=false) {
  const rows=new Map(readingRows(page).map(row=>[row.id,row]));
  const ordered=[...page.sections].sort((a,b)=>a.reading_order-b.reading_order);
  const groups=ordered.map(section=>{
    const type=section.section_type;
    const name=sectionLabels[type]?.[Number(sk)] || type.replaceAll("_"," ");
    const same=ordered.filter(s=>s.section_type===type);
    const title=same.length>1 ? name+" "+(same.indexOf(section)+1) : name;
    const entries=[];
    for (const id of section.child_ids) {
      if (rows.has(id)) entries.push(rows.get(id));
      rows.delete(id);
    }
    return {id:section.id,title,entries};
  });
  if (rows.size) groups.push({id:"other",title:sk?"Ostatné":"Other",entries:[...rows.values()]});
  return groups;
}
