"""Validate, install and re-export the public Tranchedino v1 release."""
import argparse
import csv
import html
import io
import json
import re
import sys
import zipfile
from collections import Counter
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / ".hcmp-private"
sys.path.insert(0, str(PRIVATE / "packages"))
from jsonschema import Draft202012Validator
from PIL import Image
from symbol_catalog import append_samples, build_symbols
from tranchedino_review import review
from tranchedino_leaves import review_leaves
from tranchedino_035 import review_marks
from symbol_composition import build_graphs, catalog_bytes
from tranchedino_batch import PAGES, SUPPLEMENTS, append_batch
from research_credits import COPY, PROJECT, SOURCE as PUBLICATION, attribution, credits_markdown, write_module

LIB = ROOT / "library"
SOURCE = LIB / "tranchedino"
CATALOG = LIB / "catalog.json"
INDEX = SOURCE / "files.json"
SCHEMAS = {p.name.split(".")[0]: Draft202012Validator(json.loads(p.read_bytes()))
           for p in (ROOT / "schemas").glob("*.schema.json")}
ARRAYS = ("sections", "entries", "elements", "mappings", "symbol_occurrences")


def check(ok, message):
    if not ok:
        raise ValueError(message)


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2).encode() + b"\n"


def png(data, meta, digest="rgb_pixel_sha256"):
    with Image.open(io.BytesIO(data)) as im:
        check(im.format == "PNG" and im.size == (meta["width"], meta["height"]), "PNG dimensions")
        check(sha256(im.convert("RGB").tobytes()).hexdigest() == meta[digest], "RGB mismatch")


def read_zip(path):
    with zipfile.ZipFile(path) as archive:
        files = {}
        total = 0
        for member in archive.infolist():
            name = member.filename
            if member.is_dir():
                continue
            total += member.file_size
            check(total <= 512 * 1024**2 and len(files) < 10000, "ZIP exceeds limits")
            check(re.fullmatch(r"[\w./-]+", name) and not set(name.split("/")) & {"", "..", "."}
                  and name.casefold() not in files, name)
            files[name.casefold()] = (name, archive.read(member))
        return dict(files.values())


def validate(files, version="0.20"):
    ds = json.loads(files["dataset.json"])
    SCHEMAS["dataset"].validate(ds)
    symbols = json.loads(files[ds["symbol_library"]])
    SCHEMAS["symbol_library"].validate(symbols)
    splits = json.loads(files[ds["split_manifest"]])
    check((ds["dataset_id"], ds["dataset_version"]) == ("tranchedino", version), "Unexpected release")
    ids = set()

    def unique(key):
        check(key not in ids, f"Duplicate ID {key}")
        ids.add(key)

    def identity(obj):
        for k in ("dataset_id", "dataset_version"):
            check(obj[k] == ds[k], k)

    identity(symbols)
    classes = {}
    samples = {}
    for symbol in symbols["classes"]:
        sid = symbol["symbol_id"]
        unique(sid)
        classes[sid] = symbol
        for sample in symbol["samples"]:
            key = sample["sample_id"]
            check(key not in samples, key)
            png(files[sample["image_path"]], sample)
            samples[key] = (sid, sample)
    counts = Counter(pages=len(ds["pages"]), symbol_classes=len(classes), unresolved_symbol_occurrences=0)
    pages = []
    for row in ds["pages"]:
        p = json.loads(files[row["annotation"]])
        SCHEMAS["page"].validate(p)
        identity(p)
        pid = p["page_id"]
        unique(pid)
        check(pid == row["page_id"] and p["image"]["path"] == row["image"], pid)
        check(re.fullmatch(r"s\d+_[LR]", pid), pid)
        for k in ("split", "primary", "source_spread", "physical_key_id"):
            check(row[k] == p["metadata"][k], k)
        check(pid in splits["splits"][row["split"]], pid)
        png(files[row["image"]], p["image"])
        width, height = p["image"]["width"], p["image"]["height"]
        for field in ARRAYS:
            check(len(p[field]) == row["counts"][field], field)
            counts[field] += len(p[field])
            for obj in p[field]:
                unique(obj["id"])
        for obj in p["sections"] + p["entries"] + p["elements"] + p["symbol_occurrences"] + p["local_key_groups"]:
            x, y, right, bottom = obj["bbox_xyxy"]
            check(0 <= x < right <= width and 0 <= y < bottom <= height, pid + " bounds")
        order = p["provenance"]["source_object_order"]
        check(Counter(order) == Counter(x["id"] for k in ARRAYS[:3] for x in p[k]), "source order")
        for parent, child in (("sections", "entries"), ("entries", "elements")):
            links = Counter((x["id"], y) for x in p[parent] for y in x["child_ids"])
            check(links == Counter((x["parent_id"], x["id"]) for x in p[child]), "hierarchy")
        for group in p["local_key_groups"]:
            unique(group["key_scope_id"])
            check(set(group["section_ids"]) <= {x["id"] for x in p["sections"]}, "section link")
        entries = {x["id"]: x for x in p["entries"]}
        elements = {x["id"]: x for x in p["elements"]}
        for m in p["mappings"]:
            children = entries[m["entry_id"]]["child_ids"]
            for group in [m["plaintext_element_ids"], *m["ciphertext_alternatives"]]:
                check(set(group) <= set(children), m["id"])
        crops = {}
        for element in elements.values():
            check(element["symbol_id"] is None or element["symbol_id"] in classes, element["id"])
            counts["transcriptions"] += element["transcription"] is not None
            ref = element["crop_ref"]
            path = ref["crop_archive"]
            if path not in crops:
                crops[path] = read_zip(io.BytesIO(files[path]))
            png(crops[path][ref["crop_member"]], ref, "pixel_sha256")
            counts["verified_element_crops"] += 1
        for occ in p["symbol_occurrences"]:
            e = elements[occ["element_id"]]
            sid = occ["canonical_graphical_symbol_id"]
            check(sid == e["symbol_id"] and occ["bbox_xyxy"] == e["bbox_xyxy"], occ["id"])
            if sid is None:
                counts["unresolved_symbol_occurrences"] += 1
                continue
            counts["assigned_symbol_occurrences"] += 1
            cls, sample = samples.pop(occ["id"])
            check(cls == sid and sample["page_id"] == pid and sample["element_id"] == e["id"]
                  and sample["bbox_xyxy"] == occ["bbox_xyxy"], occ["id"])
        pages.append(p)
    check(not samples and counts == ds["counts"], str(counts))
    check(Counter(x for group in splits["splits"].values() for x in group) ==
          Counter(p["page_id"] for p in pages), "split membership")
    print(dict(counts))
    return ds, pages, symbols


def export(path):
    files = json.loads(INDEX.read_bytes())
    with zipfile.ZipFile(path, "x", zipfile.ZIP_DEFLATED) as out:
        for name, digest in files.items():
            data = (SOURCE / name).read_bytes()
            check(sha256(data).hexdigest() == digest, name)
            out.writestr(name, data)



def slug(value):
    return "tranchedino-" + value.lower().replace("_", "-")


def digitize(ds, pages, shapes):
    """Check the previous visual baseline before publishing the reviewed release."""
    version = "0.38"
    ds["dataset_version"] = version
    files = {path:(SOURCE / path).read_bytes() for path in json.loads(INDEX.read_bytes())
             if path.startswith("images/")}
    # Keep the original ZIP schemas immutable. From v0.31, pages outside the
    # pilot can use the same unassigned split as other HCMP exports.
    delta = {f"schemas/{name}.schema.json": dump(SCHEMAS[name].schema)
             for name in ("dataset", "page", "symbol_library")}
    readings = {}
    for line in Path(__file__).with_name("tranchedino-readings.tsv").read_text(encoding="utf8").splitlines():
        ref, text = line.split("\t")
        eid = ref.replace(":", "_refined_element_")
        check(text.strip() and eid not in readings, ref)
        readings[eid] = text
    elements = {}
    for page, row in zip(pages, ds["pages"]):
        page["dataset_version"] = "0.24"
        page["metadata"].update(attribution())
        if page['page_id'] in PAGES:
            files[row['image']] = (SOURCE / row['image']).read_bytes()
        for element in page["elements"]:
            eid = element["id"]
            if page['page_id'] in PAGES:
                check(element['element_type']=='symbol' or element['symbol_id'] is None, eid)
                check(not element['transcription'] or element['element_type']=='readable', eid)
            if eid in readings:
                check(not element["transcription"] and not element["symbol_id"], eid)
                element.update(transcription=readings.pop(eid), element_type="readable",
                               representation="handwritten_text", semantic_annotation_status="ai_visual_v021")
            elements[eid] = element
        previous = json.loads((SOURCE / 'v024' / row['annotation']).read_bytes())
        check(previous == page, 'Changed baseline: '+page['page_id'])
    check(not readings, str(readings))
    review(pages, shapes, files, SOURCE, check, slug)
    for page, row in zip(pages, ds['pages']):
        page['dataset_version'] = '0.25'
        check(page == json.loads((SOURCE / 'v025' / row['annotation']).read_bytes()), row['annotation'])
    reviewed = {}
    for release in SUPPLEMENTS:
        if release in ('028', '029', '030'):
            leaf_audit = review_leaves(ds, pages, shapes, files, SOURCE, check, slug, release)
            reviewed.update(dict.fromkeys(leaf_audit['reassignments'], 'v'+release))
        if release == '034':
            # The v0.33 corrections precede the new samples and retired IDs must stay retired.
            audit = review_leaves(ds, pages, shapes, files, SOURCE, check, slug, '033')
            reviewed.update(dict.fromkeys(audit['reassignments'], 'v033'))
            shapes.sort(key=lambda s: (s['status'] == 'unidentified', -len(s['samples'])))
            for page, row in zip(pages, ds['pages'], strict=True):
                page['dataset_version'] = '0.33'
                check(page == json.loads((SOURCE / 'v033' / row['annotation']).read_bytes()), row['annotation'])
        if release in ('036', '038'):
            review_release = f'{int(release)-1:03d}'
            check(batch_version == '0.' + str(int(release)-2), 'Unexpected leaf batch')
            marks = review_marks(pages, shapes, files, SOURCE, check, slug, review_release)
            reviewed.update(dict.fromkeys(marks['reassignments'], 'v'+review_release))
            batch_version = '0.' + review_release[1:]
            for page, row in zip(pages, ds['pages'], strict=True):
                page['dataset_version'] = batch_version
                archived = SOURCE / ('v'+review_release) / row['annotation']
                check(page == json.loads(archived.read_bytes()), row['annotation'])
            previous_codes = {s['code'] for s in shapes}
        first = len(pages)
        assignments = append_batch(ds, pages, SOURCE, check, slug, release)
        added = pages[first:]
        append_samples(added, shapes, assignments, SOURCE, check, slug, files, release)
        for page in added:
            page['metadata'].update(attribution())
            elements.update((e['id'], e) for e in page['elements'])
        if release == version.replace('.', ''):
            break
        batch_version = '0.' + release[1:]
        for page, row in zip(pages, ds['pages'], strict=True):
            # Apply the v0.31 page role migration before comparing the v0.32 archive.
            if release == '032' and not page['metadata']['primary']:
                check(page['metadata']['split'] == 'supplementary', page['page_id'])
                page['metadata'].update(primary=True, split='unassigned')
                row.update(primary=True, split='unassigned')
            page['dataset_version'] = batch_version
            archived = SOURCE / ('v' + release) / row['annotation']
            check(page == json.loads(archived.read_bytes()), row['annotation'])
    check(batch_version == '0.37', 'Unexpected annotation baseline')
    splits = json.loads((SOURCE / 'v037' / ds['split_manifest']).read_bytes())
    for page in added:
        pid = page['page_id']
        splits['splits']['unassigned'].append(pid)
        splits['page_group'][pid] = page['metadata']['conservative_group_id']
    audit = dict(added_pages=[p['page_id'] for p in added],
                 crop_bounds={p['page_id']:p['provenance']['source_annotation_metadata']['crop_xyxy'] for p in added},
                 new_classes=sorted({s['code'] for s in shapes} - previous_codes),
                 added_occurrences=sum(len(p['symbol_occurrences']) for p in added),
                 added_transcriptions=sum(bool(e['transcription']) for p in added for e in p['elements']),
                 added_pairs=sum(len(p['mappings']) for p in added),
                 review_flags={e['id']:e['review_flags'] for p in added for e in p['elements'] if e['review_flags']})
    splits['version'] = version
    for page, row in zip(pages, ds['pages'], strict=True):
        page['dataset_version'] = version
        row['counts']['symbol_occurrences'] = len(page['symbol_occurrences'])
        delta[row['annotation']] = dump(page)
    library = json.loads((SOURCE / "symbol_library.json").read_bytes())
    library.update(dataset_version=version, classes=[])
    for shape in shapes:
        if shape["status"] == "unidentified":
            continue
        check(shape["status"] == "provisional", shape["id"])
        samples = []
        code = shape["code"]
        for s in shape["samples"]:
            eid = s["elementId"]
            ref = elements[eid]["crop_ref"]
            path = s["image"].removeprefix("/library/").removeprefix("tranchedino/")
            if path.startswith("symbol-crops/"):
                files[path] = (LIB / path).read_bytes()
            samples.append(dict(sample_id=s["id"], page_id=eid.split("_refined_")[0], element_id=eid,
                                image_path=path, bbox_xyxy=s["bbox"], width=ref["width"], height=ref["height"],
                                rgb_pixel_sha256=ref["pixel_sha256"], status="ai_visual_provisional_match_"+
                                    reviewed.get(eid, path.split('/')[1])))
        library["classes"].append(dict(symbol_id=code, status="provisional", samples=samples))
    count = sum(len(s["samples"]) for s in library["classes"])
    ds["counts"].update({field:sum(len(page[field]) for page in pages) for field in ARRAYS})
    ds["counts"].update(pages=len(pages), verified_element_crops=len(elements), symbol_classes=len(library['classes']),
                        assigned_symbol_occurrences=count, unresolved_symbol_occurrences=ds['counts']['symbol_occurrences']-count,
                        transcriptions=sum(bool(e["transcription"]) for e in elements.values()))
    delta[ds["split_manifest"]] = dump(splits)
    delta[ds["symbol_library"]] = dump(library)
    delta["dataset.json"] = dump(ds)
    delta["conversion_audit.json"] = dump(dict(source_version=batch_version, dataset_version=version,
        status=ds["status"], counts=ds["counts"], **audit, split_policy=splits["split_policy"], **attribution()))
    report = io.StringIO(newline="")
    writer = csv.writer(report, lineterminator="\n")
    writer.writerow(["dataset_version","page_id","split","element_id","role","element_type",
                     "left","top","right","bottom","crop_archive","crop_member","document_link"])
    for page in pages:
        pid = page["page_id"]
        for element in page["elements"]:
            if element["transcription"] or element["symbol_id"]:
                continue
            ref = element["crop_ref"]
            writer.writerow([version,pid,page["metadata"]["split"],element["id"],element["semantic_role"],
                             element["element_type"],*element["bbox_xyxy"],ref["crop_archive"],ref["crop_member"],
                             f"https://stanislavmarochok.github.io/hcmp-research/library/documents/{slug(pid)}/?element={element['id']}"])
    delta["missing-readings.csv"] = report.getvalue().encode()
    delta["README.md"] = (f"# Tranchedino v{version}\n\n"
        f"All {len(pages)} manuscript pages belong to the primary collection. "
        f"The {len(splits['splits']['unassigned'])} pages outside the "
        "original pilot use the unassigned split. The eight training pages, two validation pages, "
        "two test pages and all cross-validation folds retain their original assignments. "
        "The visual page role records what appears on each leaf. For example, s121_R contains "
        "a table of 22 pairs and s159_R contains a cross-reference.\n\n"
        "This release adds folios 91v, 137r, 145v, 148r, 158r, 164v, 167r and 168r. "
        "The two crosses on 137r and the two small rings on 167r are unpaired. "
        "A compound sign can have both a literal transcription and a symbol ID. Count the "
        "element once even when both labels are present. A letter in the graphical model "
        "describes a visible shape. It does not establish a reading. See conversion_audit.json "
        "for crop coordinates, new classes and flags on the added elements.\n\n"
        "Every entry and section uses the "
        "union of its children. The right and bottom "
        "coordinates are exclusive. Crops preserve the original pixels, including overlapping ink. "
        "Review faint strokes, abbreviations and crowded lines before using labels as ground truth. "
        "Visual classes describe appearance only. "
        "The earlier releases remain available separately.\n" + credits_markdown()).encode()
    files.update(delta)
    validate(files, version)
    delta["files.json"] = dump({k:sha256(v).hexdigest() for k,v in files.items()})
    for name, data in delta.items():
        target = SOURCE / ("v" + version.replace(".", "")) / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def build_catalog(old, ds, pages):
    letters = [x for x in old["documents"] if x["kind"] == "ciphertext"]
    reference_file = LIB / "legacy-references.json"
    if reference_file.exists():
        legacy = json.loads(reference_file.read_bytes())
    else:
        legacy = old.get("legacy", {"documents": [x for x in old["documents"] if x["kind"] == "key"],
                                    "symbols": old["symbols"]})
    old_keys = {d["id"] for d in legacy["documents"]}
    old_symbols = {s["id"] for s in legacy["symbols"]}
    refs = {}
    for letter in letters:
        letter['tags'] = ['examples']
        body = json.dumps(letter)
        keys = set(re.findall(r"key-\d{4}", body))
        syms = set(re.findall(r'"symbolId": "([^"]+)"', body))
        check(keys <= old_keys and syms <= old_symbols, letter["id"])
        refs[letter["id"]] = dict(keys=sorted(keys), symbols=sorted(syms))
    (PRIVATE / "references.json").write_bytes(dump(refs))
    prefix = "/library/tranchedino/"
    batch = append_batch(ds, pages, SOURCE, check, slug)
    classes = build_symbols(pages, SOURCE, check, png, slug, batch)
    digitize(ds, pages, classes)
    keys = []
    for p, row in zip(pages, ds["pages"]):
        pid = p["page_id"]
        img = p["image"]
        keys.append(dict(id=slug(pid), kind="key", pageId=pid, tags=["tranchedino"], title=dict(en=f"Tranchedino · {pid}", sk=f"Tranchedino · {pid}"),
                         archiveReference=f"Tranchedino {ds['dataset_version']}", image=prefix + row["image"],
                         annotationV1=prefix + "v" + ds["dataset_version"].replace(".", "") + "/" + row["annotation"], primary=row["primary"], split=row["split"],
                         transcription=dict(status=p["metadata"]["review_status"], mappings=[]),
                         metadata=dict(archive="Tranchedino", collection=ds["name"], scan=pid, folio=p["metadata"].get("folio"),
                                       visualPageRole=p["metadata"]["visual_page_role"],
                                       sourceSize=[img["width"], img["height"]], annotations=row["counts"], **attribution())))
    check(not (old_keys | old_symbols) & {r["id"] for r in keys + classes}, "Legacy ID collision")
    if not reference_file.exists():
        reference_file.write_bytes(dump(legacy))
    return dict(schemaVersion=old["schemaVersion"], documents=keys + letters, symbols=classes,
                featuredKeys=[keys[0]["id"]], references="/library/legacy-references.json")


def static_pages(catalog, ds):
    sitemap = ROOT / "sitemap.xml"
    xml = sitemap.read_text(encoding="utf8")
    for lang in ("en", "sk"):
        prefix = "sk/" if lang == "sk" else ""
        base = "/hcmp-research/" + prefix
        public = "https://stanislavmarochok.github.io" + base

        def page(route, title, body, canonical=None):
            nonlocal xml
            dest = ROOT / prefix / route / "index.html"
            dest.parent.mkdir(parents=True, exist_ok=True)
            url = public + route + "/"
            if canonical:
                xml = xml.replace(f"  <url><loc>{url}</loc></url>\n", "")
                url = public + canonical + "/"
            elif f"<loc>{url}</loc>" not in xml:
                xml = xml.replace("</urlset>", f"  <url><loc>{url}</loc></url>\n</urlset>")
            dest.write_text(f"""<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fdfcf7"><meta name="hcmp-base" content="/hcmp-research/"><title>{title} — HCMP</title>
<link data-hcmp-seo rel="canonical" href="{url}">
<link rel="stylesheet" href="/hcmp-research/assets/index-D90Pf1XW.css?rev=3625c64de96a">
<script type="module" src="/hcmp-research/assets/index-CWRCWwTA.js?rev=3625c64de96a"></script></head>
<body><div id="root"><main class="site-wrap"><h1>{title}</h1>{body}</main></div></body></html>
""", encoding="utf8")

        dataset = "datasets/tranchedino"
        title = html.escape(ds["name"])
        link = f'<a href="{base}{dataset}/">{title}</a>'
        copy = COPY[lang]
        page("library/statistics", "Štatistiky" if lang == "sk" else "Statistics",
             f'<a href="{base}library/documents/">{"Dokumenty" if lang == "sk" else "Documents"}</a>')
        credits = (f'<p>{copy["projectLabel"]} · <strong>{PROJECT}</strong></p>'
                   f'<h2>{copy["ackTitle"]}</h2><p><em>{copy["ack"]}</em></p>'
                   f'<p><a href="{base}about/#research-attribution">{copy["footer"]}</a></p>')
        for kind in ("documents", "symbols"):
            links = []
            for item in catalog[kind]:
                route = f"library/{kind}/{item['id']}"
                name = html.escape(item["title"][lang])
                links.append(f'<li><a href="{base}{route}/">{name}</a></li>')
                if item.get("kind") != "ciphertext":
                    page(route, name, link + (credits if kind == "documents" else ""))
                if kind == "symbols":
                    # Preserve both former class links and old one-sample pages.
                    aliases = set(item.get("aliases", []))
                    for sample in item["samples"]:
                        number = int(sample["elementId"].rsplit("_", 1)[1])
                        aliases.add(f"{sample['sourceKey']}-element-{number}")
                    for alias in sorted(aliases - {item["id"]}):
                        old_route = f"library/symbols/{alias}"
                        if (ROOT / prefix / old_route / "index.html").is_file():
                            page(old_route, name, f'<a href="{base}{route}/">{name}</a>', canonical=route)
            path = ROOT / prefix / "library" / kind / "index.html"
            page_html = path.read_text(encoding="utf8")
            start = page_html.index("<ul>", page_html.index("<main>")) + 4
            path.write_text(page_html[:start] + "".join(links) + page_html[page_html.index("</ul>", start):], encoding="utf8")
            if kind == "documents":
                page(dataset, title, credits + f'<p>{html.escape(PUBLICATION)}</p><p>{copy["independence"]} {copy["contributions"]}</p>'
                     + "<ul>" + "".join(links[:len(ds["pages"])]) + "</ul>")
        path = ROOT / prefix / "datasets/index.html"
        content = path.read_text(encoding="utf8")
        if link not in content:
            path.write_text(content.replace("<ul>", f"<ul><li>{link}</li>", 1), encoding="utf8")
    sitemap.write_text(xml, encoding="utf8")


def install(files):
    ds, pages, symbols = validate(files)
    hashes = {name: sha256(data).hexdigest() for name, data in files.items()}
    check(not INDEX.exists() or json.loads(INDEX.read_bytes()) == hashes, "Conflicting release")
    for name in files:
        check(re.fullmatch(r"(?:images/[\w-]+\.png|annotations/[\w-]+\.json|refined_crops/[\w-]+\.zip|"
                           r"symbols/\w+/[\w-]+\.png|schemas/[\w.]+\.json|[\w-]+\.json|README\.md)", name)
              and name != "files.json", name)
        dest = SOURCE / name
        check(not dest.exists() or dest.read_bytes() == files[name], f"Conflicting content {name}")
    PRIVATE.mkdir(exist_ok=True)
    backup = PRIVATE / ("catalog-" + sha256(CATALOG.read_bytes()).hexdigest() + ".json")
    if not backup.exists():
        backup.write_bytes(CATALOG.read_bytes())
    for name, data in files.items():
        dest = SOURCE / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    for row in ds["pages"]:
        with Image.open(SOURCE / row["image"]) as image:
            image.thumbnail((400, 540))
            image.save(LIB / (slug(row["page_id"]) + ".webp"), quality=82)
    INDEX.write_bytes(dump(hashes))
    rebuild(json.loads(backup.read_bytes()), ds, pages)


def rebuild(old, ds, pages):
    catalog = build_catalog(old, ds, pages)
    write_module(ROOT)
    static_pages(catalog, ds)
    temp = PRIVATE / "catalog.next"
    temp.write_bytes(catalog_bytes(catalog, build_graphs()))
    temp.replace(CATALOG)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("action", choices=["validate", "install-public", "export", "rebuild-symbols"])
    cli.add_argument("archive", type=Path, nargs="?")
    args = cli.parse_args()
    if args.action == "rebuild-symbols":
        files = {}
        for name, digest in json.loads(INDEX.read_bytes()).items():
            files[name] = (SOURCE / name).read_bytes()
            check(sha256(files[name]).hexdigest() == digest, name)
        ds, pages, _ = validate(files)
        PRIVATE.mkdir(exist_ok=True)
        old = CATALOG.read_bytes()
        (PRIVATE / ("catalog-" + sha256(old).hexdigest() + ".json")).write_bytes(old)
        rebuild(json.loads(old), ds, pages)
    elif not args.archive:
        cli.error("archive required")
    elif args.action == "export":
        export(args.archive)
    else:
        (install if args.action == "install-public" else validate)(read_zip(args.archive))
