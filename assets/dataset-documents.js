import { r as React, S as Link, d as documentsPath, Z as useLibrary } from "./index-CWRCWwTA.js?rev=ae35c367c30d";

const el = React.createElement;
const { useState } = React;
const fold = value => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const button = (label, action, disabled, primary = false) =>
  el("button", { type: "button", className: "button button-" + (primary ? "primary" : "secondary"), onClick: action, disabled }, label);

const draftKey = "hcmp.dataset.guestDraft";
function readDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey));
    if (typeof draft?.title === "string" && Array.isArray(draft.documentIds) &&
        draft.documentIds.every(id => typeof id === "string")) return draft;
  } catch {}
  return {title:"", documentIds:[]};
}
function discardDraft() {
  try { sessionStorage.removeItem(draftKey); } catch {}
}

export function DatasetBuilder({language, catalog, account, busy, error, create}) {
  const sk = language === "sk";
  const t = (en,slovak) => sk ? slovak : en;
  const [draft,setDraft] = useState(readDraft);
  const [storageError,setStorageError] = useState(false);
  const {user,google,loading,pending,failed,signIn} = account;
  const blocked = busy || !!pending || loading;
  const update = next => {
    setDraft(next);
    if (!user && !loading) {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(next));
        setStorageError(false);
      } catch { setStorageError(true); }
    }
  };
  const cancel = el(Link,{className:"text-link",href:"#/datasets",onClick:discardDraft},t("Cancel","Zrušiť"));
  const save = () => {
    if (blocked || !draft.title.trim()) return;
    if (user) create(draft.title.trim(),draft.documentIds,discardDraft);
    else if (google && !storageError) signIn();
  };
  const action = user ? t("Create private dataset","Vytvoriť súkromný dátový súbor")
    : t("Continue with Google","Pokračovať cez Google");
  return el("div",{className:"ds-builder"},
    el(Link,{className:"text-link",href:"#/datasets"},t("← All datasets","← Všetky dátové súbory")),
    el("section",{className:"document-surface ds-panel"},
      el("header",null,
        el("h1",null,t("New dataset","Nový dátový súbor")),
        el("p",null,user
          ? t("Only you can see this dataset until you share it.","Dátový súbor uvidíte iba vy, kým ho nezdieľate.")
          : t("Choose documents now. Your draft stays in this tab while you sign in to save it privately.",
              "Vyberte dokumenty. Návrh zostane na tejto karte, kým sa prihlásite a uložíte ho ako súkromný."))),
      el("label",{className:"ds-title"},t("Dataset title","Názov dátového súboru"),
        el("input",{value:draft.title,disabled:blocked,required:true,placeholder:t("e.g. Milan correspondence, 1490","Napr. Milánska korešpondencia, 1490"),
          onChange:event=>update({...draft,title:event.target.value})})),
      el(Documents,{state:{pages:[]},catalog,language,user,busy:blocked,
        selection:draft.documentIds,onSelect:documentIds=>update({...draft,documentIds})}),
      storageError && el("p",{role:"alert"},t("Allow tab storage to keep this draft through sign-in.","Povoľte úložisko karty, aby sa návrh počas prihlásenia zachoval.")),
      !user && google===false && el("p",{role:"alert"},t("Google sign-in is unavailable. Reload to try again.","Prihlásenie cez Google nie je dostupné. Obnovte stránku.")),
      (failed || error) && el("p",{role:"alert"},error || t("Sign-in failed. Please try again.","Prihlásenie zlyhalo. Skúste to znova.")),
      el("div",{className:"ds-builder-actions"},
        el("strong",{"aria-live":"polite"},t("Selected","Vybrané")," · ",draft.documentIds.length),
        cancel,button(blocked?t("Please wait…","Čakajte…"):action,save,
          blocked || !draft.title.trim() || (!user && (!google || storageError)),true))));
}

export function DatasetList({ language, items, href }) {
  if (!items.length) return null;
  const sk = language === "sk";
  return el("section", { className: "ds-index" },
    el("h3", null, sk ? "Ďalšie zbierky" : "More collections"),
    el("div", { className: "ds-grid" }, items.map(item =>
      el(Link, { key: item.id, className: "ds-tile", href: href(item.id, item.version) },
        el("small", null, item.version ? (sk ? "Publikované" : "Published") : (sk ? "Moja zbierka" : "My collection")),
        el("strong", null, item.title), el("span", { "aria-hidden": true }, "→")))));
}

export function Documents({ state, catalog, language, user, editable, busy, save, selection, onSelect }) {
  const sk = language === "sk";
  const t = (en, slovak) => sk ? slovak : en;
  const [draft, setDraft] = useState(null);
  const [query, search] = useState("");
  const [kind, filter] = useState("");
  const [selectedOnly, restrict] = useState(false);
  const [limit, expand] = useState(30);
  const editing = !!onSelect || draft !== null;
  // Older datasets can also contain archival pages with a document link.
  const archived = new Set(state.pages.map(p => p.documentId).filter(Boolean));
  const saved = new Set([...(state.documentIds || []), ...archived]);
  const selected = onSelect ? new Set(selection) : draft ?? saved;
  const records = new Map((catalog || []).map(doc => [doc.id, doc]));
  const needed = [...saved].filter(id => !records.has(id));
  const remote = useLibrary({
    enabled: editing || needed.length > 0, userId: user?.id,
    required: editing ? Infinity : needed.length,
    filterDocument: doc => editing || saved.has(doc.id)
  });
  for (const doc of remote.rows) records.set(doc.id, doc);
  const loading = catalog === undefined || remote.pending;
  const candidates = editing && !selectedOnly ? [...records.keys(), ...[...selected].filter(id => !records.has(id))] : [...selected];
  const rows = candidates.map(id => {
    const doc = records.get(id);
    const title = doc?.title?.[language] || doc?.title?.en || doc?.title ||
      (loading ? t("Loading…", "Načítava sa…") : t("Document unavailable", "Dokument nie je dostupný"));
    const type = !doc ? "" : doc.kind === "key" ? t("Key", "Kľúč") : t("Ciphertext", "Šifrový text");
    const archive = doc ? doc.archiveReference || doc.archive : id;
    return { id, doc, title, type, archive };
  }).filter(row => (!kind || row.type === kind) &&
    fold([row.title, row.archive, row.id].join(" ")).includes(fold(query.trim())));

  function reset(next) {
    setDraft(next);
    search("");
    filter("");
    restrict(false);
    expand(30);
  }
  function toggle(id) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    if (onSelect) onSelect([...next]);
    else setDraft(next);
  }
  const changed = selected.size !== saved.size || [...selected].some(id => !saved.has(id));
  const removed=[...archived].filter(id=>!selected.has(id));
  function applySelection() {
    if (removed.length && !confirm(t(
      "Remove the linked archival pages and their annotations from this collection? The original documents stay in the library.",
      "Odstrániť prepojené archívne strany aj ich anotácie zo zbierky? Pôvodné dokumenty zostanú v knižnici."))) return;
    save([...selected].filter(id=>!archived.has(id)),removed);
  }
  const controls = editing || saved.size > 6;
  return el("section", { className: "ds-docs" },
    el("div", { className: "ds-bar" },
      el("h2", null, editing ? t("Select documents", "Vyberte dokumenty") : t("Documents", "Dokumenty"),
        el("small", { "aria-live": "polite" }, selected.size)),
      editable && !editing && button(saved.size ? t("Add or remove documents", "Pridať alebo odstrániť dokumenty") : t("Add documents", "Pridať dokumenty"), () => reset(saved), busy, true)),
    editing && !onSelect && el("p", null, t("Select documents to include. Deselect to remove from this dataset. Originals remain in the library.",
      "Vyberte dokumenty do zbierky. Zrušením výberu ich odstránite zo zbierky. Originály zostanú v knižnici.")),
    !editing && !saved.size && el("p", { className: "ds-empty" }, t("No documents linked yet.", "Zatiaľ nie sú pripojené žiadne dokumenty.")),
    controls && el("div", { className: "ds-bar" },
      el("input", { type: "search", placeholder: t("Search by title, archive or ID", "Hľadať podľa názvu, archívu alebo ID"),
        "aria-label": t("Search documents", "Hľadať dokumenty"), value: query, onChange: e => search(e.target.value) }),
      el("select", { "aria-label": t("Document type", "Typ dokumentu"), value: kind, onChange: e => filter(e.target.value) },
        el("option", { value: "" }, t("All types", "Všetky typy")),
        el("option", null, t("Key", "Kľúč")), el("option", null, t("Ciphertext", "Šifrový text"))),
      editing && el("label", null, el("input", { type: "checkbox", checked: selectedOnly, onChange: e => restrict(e.target.checked) }), t(" Selected only", " Iba vybrané"))),
    (editing || saved.size > 0) && catalog === null && el("p", { role: "alert" }, t("Library catalog unavailable. Reload to retry.", "Katalóg nie je dostupný. Obnovte stránku.")),
    remote.failed && el("div", { role: "alert" }, t("Some documents could not be loaded. ", "Niektoré dokumenty sa nepodarilo načítať. "), button(t("Retry", "Skúsiť znova"), remote.retry)),
    loading && (editing || needed.length > 0) && el("p", { role: "status" }, t("Loading documents…", "Načítavajú sa dokumenty…")),
    controls && !loading && !rows.length && el("p", { className: "ds-empty" }, t("No matching documents", "Žiadne zodpovedajúce dokumenty")),
    rows.length > 0 && el("div", { className: editing ? "ds-scroll" : "" }, rows.slice(0, limit).map(({ id, doc, title, type, archive }) => {
      const pinned = archived.has(id);
      const content = el("span", { className: "ds-caption" },
        el("small", null, [type, archive, pinned && t("Linked by archival page", "Odkaz z archívnej strany")].filter(Boolean).join(" · ")),
        el("strong", null, title));
      const link = { href: documentsPath + "/" + encodeURIComponent(id) };
      return el("div", { key: id, className: "ds-row", "data-selected": editing && selected.has(id) },
        el(editing ? "label" : Link, editing ? {} : link,
          editing && el("input", { type: "checkbox", checked: selected.has(id), disabled: busy, onChange: () => toggle(id) }),
          doc?.image && el("img", { loading: "lazy", src: doc.preview || doc.image, alt: "" }), content,
          !editing && el("span", { "aria-hidden": true }, "→")),
        editable && !editing && button(t("Remove","Odstrániť"),()=>{
          const next=new Set(saved);
          next.delete(id);
          reset(next);
          restrict(true);
        },busy),
        editing && doc && el(Link, { ...link, target: "_blank", rel: "noopener", "aria-label": t("Preview ", "Náhľad ") + title }, "↗"));
    }), rows.length > limit && button(t("Show more", "Zobraziť viac"), () => expand(limit + 30))),
    editing && !onSelect && el("div", { className: "ds-bar ds-save" },
      button(t("Cancel", "Zrušiť"), () => reset(null), busy),
      button(t("Save selection", "Uložiť výber") + " (" + selected.size + ")", applySelection, busy || !changed, true)));
}
