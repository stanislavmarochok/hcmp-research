"""Validate, install and re-export the public Tranchedino v1 release."""
import argparse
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
from symbol_catalog import build_symbols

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


def validate(files):
    ds = json.loads(files["dataset.json"])
    SCHEMAS["dataset"].validate(ds)
    symbols = json.loads(files[ds["symbol_library"]])
    SCHEMAS["symbol_library"].validate(symbols)
    splits = json.loads(files[ds["split_manifest"]])
    check((ds["dataset_id"], ds["dataset_version"]) == ("tranchedino", "0.20"), "Unexpected release")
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
    counts = Counter(pages=len(ds["pages"]), symbol_classes=len(classes))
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
        body = json.dumps(letter)
        keys = set(re.findall(r"key-\d{4}", body))
        syms = set(re.findall(r'"symbolId": "([^"]+)"', body))
        check(keys <= old_keys and syms <= old_symbols, letter["id"])
        refs[letter["id"]] = dict(keys=sorted(keys), symbols=sorted(syms))
    (PRIVATE / "references.json").write_bytes(dump(refs))
    prefix = "/library/tranchedino/"
    keys = []
    for p, row in zip(pages, ds["pages"]):
        pid = p["page_id"]
        img = p["image"]
        keys.append(dict(id=slug(pid), kind="key", pageId=pid, title=dict(en=f"Tranchedino · {pid}", sk=f"Tranchedino · {pid}"),
                         archiveReference=f"Tranchedino 0.20 · {row['split']}", image=prefix + row["image"],
                         annotationV1=prefix + row["annotation"], primary=row["primary"], split=row["split"],
                         transcription=dict(status=p["metadata"]["review_status"], mappings=[]),
                         metadata=dict(archive="Tranchedino", collection=ds["name"], scan=pid,
                                       sourceSize=[img["width"], img["height"]], annotations=row["counts"])))
    classes = build_symbols(pages, SOURCE, check, png, slug)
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

        def page(route, title, body):
            nonlocal xml
            dest = ROOT / prefix / route / "index.html"
            dest.parent.mkdir(parents=True, exist_ok=True)
            url = public + route + "/"
            if f"<loc>{url}</loc>" not in xml:
                xml = xml.replace("</urlset>", f"  <url><loc>{url}</loc></url>\n</urlset>")
            dest.write_text(f"""<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fdfcf7"><meta name="hcmp-base" content="/hcmp-research/"><title>{title} — HCMP</title>
<link data-hcmp-seo rel="canonical" href="{url}">
<link rel="stylesheet" href="/hcmp-research/assets/index-D90Pf1XW.css?rev=107acfcfb04a">
<script type="module" src="/hcmp-research/assets/index-CWRCWwTA.js?rev=107acfcfb04a"></script></head>
<body><div id="root"><main class="site-wrap"><h1>{title}</h1>{body}</main></div></body></html>
""", encoding="utf8")

        dataset = "datasets/tranchedino"
        title = html.escape(ds["name"])
        link = f'<a href="{base}{dataset}/">{title}</a>'
        for kind in ("documents", "symbols"):
            links = []
            for item in catalog[kind]:
                route = f"library/{kind}/{item['id']}"
                name = html.escape(item["title"][lang])
                links.append(f'<li><a href="{base}{route}/">{name}</a></li>')
                if item.get("kind") != "ciphertext":
                    page(route, name, link)
            path = ROOT / prefix / "library" / kind / "index.html"
            page_html = path.read_text(encoding="utf8")
            start = page_html.index("<ul>", page_html.index("<main>")) + 4
            path.write_text(page_html[:start] + "".join(links) + page_html[page_html.index("</ul>", start):], encoding="utf8")
            if kind == "documents":
                page(dataset, title, "<ul>" + "".join(links[:len(ds["pages"])]) + "</ul>")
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
    static_pages(catalog, ds)
    temp = PRIVATE / "catalog.next"
    temp.write_bytes(dump(catalog))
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
