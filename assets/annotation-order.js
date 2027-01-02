const terms = {
  heading:"Nadpis",alphabet:"Abeceda",null_symbols:"Nulové prvky",expressions:"Výrazy",
  nomenclator_column:"Stĺpec nomenklátora",ngram_doubled_letters:"Zdvojené písmená",
  unassigned_standalone:"Nezaradené",cross_reference_note:"Odkaz",metadata:"Metadáta",
  plaintext:"Otvorený text",ciphertext:"Šifrový text",section_heading:"Nadpis",
  null_symbol:"Nulový prvok",unknown:"Neznáme",line:"Riadok",section:"Sekcia",entry:"Položka",
  pair:"Dvojica",element:"Prvok",symbol:"Symbol",readable:"Text"
};
export const fold=value=>value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
const text=(name,sk)=>sk && terms[name] || (name==="null_symbols"?"Nulls":name==="null_symbol"?"Null":
  name.replaceAll("_"," ").replace(/^./,s=>s.toUpperCase()));
const reading=e=>e?.transcription || e?.symbol_id || "—";

// Keep source child order. Older working layers sometimes only specify the parent.
export function hierarchy(page,sk) {
  const nodes=new Map(page.objects.map(obj=>[obj.id,{obj,children:[]}]));
  const roots=[];
  function attach(parent,child) {
    if (!parent || !child || child.parent) return;
    for (let ancestor=parent;ancestor;ancestor=ancestor.parent) if (ancestor===child) return;
    child.parent=parent;
    parent.children.push(child);
  }
  for (const n of nodes.values()) for (const id of n.obj.child_ids || []) attach(n,nodes.get(id));
  for (const n of nodes.values()) attach(nodes.get(n.obj.parent_id),n);
  for (const n of nodes.values()) if (!n.parent) roots.push(n);
  const mappings=new Map((page.mappings || []).map(m=>[m.entry_id,m]));
  const sequence=[];
  const describe=ids=>ids.map(id=>reading(nodes.get(id)?.obj)).join(" ");
  function visit(n) {
    const o=n.obj,m=mappings.get(o.id);
    n.kind=o.kind==="section"?"section":o.kind==="element"?"element":"pair";
    n.name=text(o.kind || "element",sk);
    if (n.kind==="section") n.name=text(o.section_type || o.semantic_group || "section",sk);
    else if (m) {
      n.name=describe(m.plaintext_element_ids)+" → "+m.ciphertext_alternatives.map(describe).join(" / ");
    } else if (n.kind==="element") {
      n.name=text(o.semantic_role || o.element_type || "element",sk);
      n.value=reading(o);
    } else if (n.children.length) {
      n.name=n.children.map(c=>reading(c.obj)).join(" · ");
      if (n.name==="—") n.name=text(n.children[0].obj.semantic_role || "entry",sk);
    }
    if(o.caption&&o.kind!=="section")n.name=o.caption;
    n.number=page.workspace?o.number:Number(o.id.match(/_(\d+)$/)?.[1]) || sequence.length+1;
    n.search=fold([o.id,n.name,n.value,o.kind,o.entry_type,o.section_type,o.semantic_role,o.element_type,
      o.symbol_id,o.transcription,"#"+n.number].join(" "));
    sequence.push(o);
    n.children.forEach(visit);
  }
  roots.sort((a,b)=>(a.obj.reading_order??Infinity)-(b.obj.reading_order??Infinity)).forEach(visit);
  return {nodes,roots,sequence};
}
