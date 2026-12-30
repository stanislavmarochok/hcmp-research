"""Build the public visual index without modifying the v0.20 annotations."""
import csv
import re
import zipfile
from pathlib import Path
from tranchedino_batch import NEW_PAGES, PAGES, batch_lines


def add_classes(shapes, lines, check, slug):
    for line in lines:
        number, en, sk = line.split('|')
        code = f'SYM_{int(number):04d}'
        check(code not in shapes and en and sk, code)
        shapes[code] = dict(id=slug(code), code=code, status='provisional', samples=[],
                            title=dict(en=en, sk=sk), description=dict(en=en+'.', sk=sk+'.'))


def append_samples(pages, shapes, assignments, source, check, slug, files, release):
    """Keep the original samples and reference drawings of the reviewed classes."""
    by_code = {s['code']: s for s in shapes if s['status'] != 'unidentified'}
    pending = [s for s in shapes if s['status'] == 'unidentified']
    add_classes(by_code, batch_lines('-shapes', (release,)), check, slug)
    folder = 'symbol-crops/v' + release
    directory = source.parent / folder
    directory.mkdir(exist_ok=True, parents=True)
    for page in pages:
        pid = page['page_id']
        path = page['elements'][0]['crop_ref']['crop_archive']
        files[path] = (source / path).read_bytes()
        files[page['image']['path']] = (source / page['image']['path']).read_bytes()
        with zipfile.ZipFile(source / path) as crops:
            for element in page['elements']:
                if element['element_type'] != 'symbol':
                    continue
                eid = element['id']
                code = assignments.pop(eid, None)
                check(code in by_code, eid)
                member = element['crop_ref']['crop_member']
                (directory / member).write_bytes(crops.read(member))
                box = element['bbox_xyxy']
                occ = eid + '_occ'
                element['symbol_id'] = code
                element['visual_symbol_review_v'+release] = dict(decision='provisional_match')
                page['symbol_occurrences'].append(dict(id=occ, element_id=eid, bbox_xyxy=box,
                    canonical_graphical_symbol_id=code, status='ai_visual_provisional_match_v'+release))
                by_code[code]['samples'].append(dict(id=occ, image='/library/'+folder+'/'+member,
                    sourceKey=slug(pid), elementId=eid, bbox=box, sourceSymbolId=None))
    check(not assignments and all(s['samples'] for s in by_code.values()), 'Unused samples or classes in v'+release)
    shapes[:] = sorted(by_code.values(), key=lambda s: -len(s['samples'])) + pending


def build_symbols(pages, source, check, png, slug, batch):
    shapes = {}
    assignments = {}
    with Path(__file__).with_name("tranchedino-shapes.tsv").open(encoding="utf8") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            code = row["code"]
            check(re.fullmatch(r"SYM_\d{4}", code) and code not in shapes, code)
            description = {lang: row["description_" + lang].strip() for lang in ("en", "sk")}
            check(all(description.values()), f"Missing description for {code}")
            shapes[code] = dict(id=slug(code), code=code, status="provisional",
                                title=dict(en=row["en"], sk=row["sk"]), samples=[],
                                description=description)
            for ref in row["samples"].split():
                element = ref.replace(":", "_refined_element_")
                check(element not in assignments, f"Duplicate assignment {ref}")
                assignments[element] = code

    add_classes(shapes, batch_lines('-shapes'), check, slug)
    check(not assignments.keys() & batch.keys(), 'Existing ID reassignment')
    assignments.update(batch)
    unidentified = []
    seen = set()
    directory = source.parent / "symbol-crops"
    directory.mkdir(exist_ok=True)
    for page in pages:
        pid = page["page_id"]
        elements = {e["id"]: e for e in page["elements"] if e["element_type"] == "symbol" or e["id"] in assignments}
        occurrences = page["symbol_occurrences"]
        recorded = {o["element_id"] for o in occurrences}
        for eid, element in elements.items():
            if eid not in recorded:
                check(not element["transcription"] and not element["symbol_id"], eid)
                element.update(element_type="symbol", representation="special_symbol")
                occurrences.append(dict(element_id=eid, id=eid+"_occ", bbox_xyxy=element["bbox_xyxy"]))
        check(set(elements) == {o["element_id"] for o in occurrences}, pid)
        if not occurrences:
            continue
        subdir = 'v024/' if pid in PAGES else ''
        archive = f"refined_crops/{subdir}{pid}_refined_crops.zip"
        (directory / subdir).mkdir(exist_ok=True)
        version = 'v024' if pid in NEW_PAGES else 'v023' if pid in PAGES else 'v021'
        with zipfile.ZipFile(source / archive) as crops:
            for occurrence in occurrences:
                eid = occurrence["element_id"]
                element = elements[eid]
                check(eid not in seen and eid.startswith(pid + "_refined_element_"), eid)
                seen.add(eid)
                ref = element["crop_ref"]
                check(ref["crop_archive"] == archive and ref["crop_member"] == eid + ".png", eid)
                data = crops.read(ref["crop_member"])
                png(data, ref, "pixel_sha256")
                code = assignments.pop(eid, None)
                original = element["symbol_id"]
                check(not original or original == code, f"Conflicting source label {eid}")
                if original:
                    image = f"/library/tranchedino/symbols/{code}/{eid}.png"
                    png((source.parent.parent / image.lstrip("/")).read_bytes(), ref, "pixel_sha256")
                else:
                    image = f"/library/symbol-crops/{subdir}{eid}.png"
                    (directory / subdir / (eid + ".png")).write_bytes(data)
                sample = dict(id=occurrence["id"], image=image, sourceKey=slug(pid),
                              elementId=eid, bbox=occurrence["bbox_xyxy"], sourceSymbolId=original)
                if code:
                    shapes[code]["samples"].append(sample)
                    element['symbol_id'] = code
                    element['visual_symbol_review_'+version] = {"decision":"provisional_match"}
                    occurrence.update(canonical_graphical_symbol_id=code, status="ai_visual_provisional_match_"+version)
                else:
                    occurrence.update(canonical_graphical_symbol_id=None, status="ai_preliminary_unresolved_"+version)
                    # Individual records have a page reference, never a new class ID.
                    number = int(eid.rsplit("_", 1)[1])
                    unidentified.append(dict(id=slug(f"{pid}-element-{number}"), code=f"{pid} #{number}",
                                             status="unidentified", samples=[sample],
                                             title=dict(en="Unidentified", sk="Neurčený znak"),
                                             description=dict(
                                                 en=f"Element {number} on page {pid}. No reliable visual match yet.",
                                                 sk=f"Prvok {number} na strane {pid}. Zatiaľ bez spoľahlivej vizuálnej zhody.")))
    check(not assignments and all(s["samples"] for s in shapes.values()), str(assignments))
    return sorted(shapes.values(), key=lambda s: -len(s["samples"])) + unidentified
