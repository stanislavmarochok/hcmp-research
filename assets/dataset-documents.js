import { r as React, S as Link, d as documentsPath, Z as useLibrary } from "./index-CWRCWwTA.js";

const el = React.createElement;
const { useState } = React;
const fold = value => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const button = (label, action, disabled, primary = false) =>
  el("button", { type: "button", className: "button button-" + (primary ? "primary" : "secondary"), onClick: action, disabled }, label);

export function DatasetList({ language, items, href, user, busy, create }) {
  const [name, rename] = useState("");
  const sk = language === "sk";
  const title = sk ? "Názov dátového súboru" : "Dataset title";
  return el("div", { className: "ds-index" },
    el("h2", null, sk ? "Zbierky dokumentov" : "Document collections"),
    el("p", null, user
      ? sk ? "Vytvorte súkromnú zbierku a vyberte dokumenty z knižnice." : "Create a private dataset, then select documents from the library."
      : sk ? "Prihláste sa a vytvorte vlastnú zbierku dokumentov." : "Sign in to create your own document collection."),
    user && el("form", { className: "ds-bar", onSubmit: event => {
      event.preventDefault();
      if (name.trim() && !busy) create(name.trim());
    } },
      el("input", { placeholder: title, "aria-label": title, value: name, onChange: e => rename(e.target.value) }),
      el("button", { className: "button button-primary", disabled: busy || !name.trim() }, sk ? "Vytvoriť dátový súbor" : "Create dataset")),
    items.length > 0 && el("div", { className: "ds-grid" }, items.map(item =>
      el(Link, { key: item.id, className: "ds-tile", href: href(item.id, item.version) },
        el("small", null, item.version ? (sk ? "Publikované" : "Published") : (sk ? "Moja zbierka" : "My collection")),
        el("strong", null, item.title), el("span", { "aria-hidden": true }, "→")))));
}

export function Documents({ state, catalog, language, user, editable, busy, save }) {
  const sk = language === "sk";
  const t = (en, slovak) => sk ? slovak : en;
  const [draft, setDraft] = useState(null);
  const [query, search] = useState("");
  const [kind, filter] = useState("");
  const [selectedOnly, restrict] = useState(false);
  const [limit, expand] = useState(30);
  const editing = draft !== null;
  // Older datasets can also contain archival pages with a document link.
  const archived = new Set(state.pages.map(p => p.documentId).filter(Boolean));
  const saved = new Set([...(state.documentIds || []), ...archived]);
  const selected = draft ?? saved;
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
    setDraft(next);
  }
  const changed = selected.size !== saved.size || [...selected].some(id => !saved.has(id));
  const controls = editing || saved.size > 6;
  return el("section", { className: "ds-docs" },
    el("div", { className: "ds-bar" },
      el("h2", null, editing ? t("Select documents", "Vyberte dokumenty") : t("Documents", "Dokumenty"),
        el("small", { "aria-live": "polite" }, selected.size)),
      editable && !editing && button(saved.size ? t("Manage documents", "Spravovať dokumenty") : t("Add documents", "Pridať dokumenty"), () => reset(saved), busy, true)),
    editing && el("p", null, t("Select documents to include. Clear a selection to remove only the link. Document access stays unchanged.",
      "Vyberte dokumenty do zbierky. Zrušením výberu odstránite iba odkaz. Prístup k dokumentom sa nezmení.")),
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
          editing && el("input", { type: "checkbox", checked: selected.has(id), disabled: pinned || busy, onChange: () => toggle(id) }),
          doc?.image && el("img", { loading: "lazy", src: doc.preview || doc.image, alt: "" }), content,
          !editing && el("span", { "aria-hidden": true }, "→")),
        editing && doc && el(Link, { ...link, target: "_blank", rel: "noopener", "aria-label": t("Preview ", "Náhľad ") + title }, "↗"));
    }), rows.length > limit && button(t("Show more", "Zobraziť viac"), () => expand(limit + 30))),
    editing && el("div", { className: "ds-bar ds-save" },
      button(t("Cancel", "Zrušiť"), () => reset(null), busy),
      button(t("Save selection", "Uložiť výber") + " (" + selected.size + ")", () => save([...selected].filter(id => !archived.has(id))), busy || !changed, true)));
}
