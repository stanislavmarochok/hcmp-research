"""Rebase v0.27 annotations onto native leaves and apply the v0.28 visual review."""
import io
import zipfile
from collections import Counter
from hashlib import sha256
from pathlib import Path

from PIL import Image

from symbol_catalog import add_classes
from tranchedino_028 import RESTORED, RESTORED_PIXELS
from tranchedino_batch import batch_lines
from tranchedino_review import tighten_parents


def decisions(field, parse):
    rows = {}
    path = Path(__file__).with_name(f'tranchedino-028-{field}.tsv')
    for line in path.read_text(encoding='utf8').splitlines():
        name, *values = line.split('\t')
        eid = name.replace(':', '_refined_element_')
        if eid in rows:
            raise ValueError(f'Duplicate {field} for {eid}')
        rows[eid] = parse(*values)
    return rows


def restore(page, row, source, files, check, slug):
    """Keep the original pixels and translate both native and half-size coordinates."""
    pid = row['page_id']
    if pid not in RESTORED:
        return 0, 0
    meta = page['provenance']['source_annotation_metadata']
    x, y, r, b = meta['crop_xyxy']
    left, top, right, bottom = RESTORED[pid]
    dx, dy = x-left, y-top
    check(left <= x < r <= right and top <= y < b <= bottom and not (dx%2 or dy%2), pid)
    path = f'images/v028/{pid}.png'
    files[path] = (source / path).read_bytes()
    with Image.open(io.BytesIO(files[path])) as image:
        check(image.mode == 'RGB' and image.size == (right-left, bottom-top), pid)
        region = image.crop((dx, dy, r-left, b-top))
        check(sha256(region.tobytes()).hexdigest() == page['image']['rgb_pixel_sha256'], pid)
        page['image'].update(path=path, width=image.width, height=image.height,
                             rgb_pixel_sha256=RESTORED_PIXELS[pid])
        image.thumbnail((400, 540))
        image.save(source.parent / (slug(pid)+'.webp'), quality=82)
    del files[row['image']]
    row['image'] = path
    meta['crop_xyxy'] = list(RESTORED[pid])
    page['metadata']['notes'][0] = 'Full facsimile leaf with the original margins and native pixel scale.'
    return dx, dy


def recrop(page, changed, samples, files, source):
    """Copy unchanged PNGs exactly. Encode only the reviewed, resized rectangles."""
    pid = page['page_id']
    name = f'refined_crops/v028/{pid}_refined_crops.zip'
    old = page['elements'][0]['crop_ref']['crop_archive']
    archive = io.BytesIO()
    with Image.open(source / page['image']['path']) as image, \
            zipfile.ZipFile(io.BytesIO(files.pop(old))) as before, zipfile.ZipFile(archive, 'w') as after:
        for element in page['elements']:
            ref = element['crop_ref']
            ref['crop_archive'] = name
            member = ref['crop_member']
            eid = element['id']
            if eid in changed:
                crop = image.crop(element['bbox_xyxy'])
                buf = io.BytesIO()
                crop.save(buf, 'PNG')
                data = buf.getvalue()
                ref.update(width=crop.width, height=crop.height, pixel_sha256=sha256(crop.tobytes()).hexdigest())
                if eid in samples:
                    path = 'symbol-crops/v028/' + member
                    target = source.parent / path
                    target.parent.mkdir(exist_ok=True, parents=True)
                    target.write_bytes(data)
                    samples[eid]['image'] = '/library/' + path
            else:
                data = before.read(member)
            after.writestr(zipfile.ZipInfo(member), data)
    files[name] = archive.getvalue()
    (source / name).parent.mkdir(exist_ok=True, parents=True)
    (source / name).write_bytes(files[name])


def review_leaves(ds, pages, shapes, files, source, check, slug):
    codes = {s['code']:s for s in shapes if s['status'] != 'unidentified'}
    new = set(codes)
    add_classes(codes, batch_lines('-review-shapes', ('028',)), check, slug)
    samples = {s['elementId']:s for shape in shapes for s in shape['samples']}
    boxes = decisions('bounds', lambda *v: list(map(int, v)))
    targets = decisions('symbols', lambda code: code)
    audit = dict(restored_pages={}, adjusted_boxes=dict(boxes), reassignments={}, retired_codes={},
                 new_review_classes=sorted(codes.keys()-new))
    for page, row in zip(pages, ds['pages'], strict=True):
        pid = page['page_id']
        dx, dy = restore(page, row, source, files, check, slug)
        if pid in RESTORED:
            audit['restored_pages'][pid] = dict(crop_xyxy=RESTORED[pid], offset_xy=[dx,dy])
        changed = set()
        occurrences = {o['element_id']:o for o in page['symbol_occurrences']}
        for e in page['elements']:
            eid = e['id']
            # The review table uses v0.27 image coordinates, before restoration.
            box = e['bbox_xyxy']
            if eid in boxes:
                reviewed = boxes.pop(eid)
                check(reviewed != box and len(reviewed) == 4, eid)
                box = reviewed
                changed.add(eid)
                e['geometry_method'] = 'reviewed_native_ink_extrema_v028'
            e['bbox_xyxy'] = [v+k for v,k in zip(box, (dx,dy,dx,dy))]
            if pid in RESTORED:
                e['reference_view_width'] = page['image']['width']//2
                e['reference_roi_xyxy'] = [v+k//2 for v,k in zip(e['reference_roi_xyxy'], (dx,dy,dx,dy))]
            if eid in changed and 'reference_roi_xyxy' in e:
                x,y,r,b = e['bbox_xyxy']
                e['reference_roi_xyxy'] = [x//2, y//2, (r+1)//2, (b+1)//2]
                e['reference_view_width'] = page['image']['width']//2
            if eid not in occurrences:
                continue
            occ = occurrences[eid]
            sample = samples[eid]
            sample['bbox'] = occ['bbox_xyxy'] = e['bbox_xyxy']
            if eid in targets:
                previous = e['symbol_id']
                code = targets.pop(eid)
                check(previous in codes and code in codes and previous != code, eid)
                codes[previous]['samples'].remove(sample)
                codes[code]['samples'].append(sample)
                e['symbol_id'] = occ['canonical_graphical_symbol_id'] = code
                e['visual_symbol_review_v028'] = dict(decision='provisional_match')
                occ['status'] = 'ai_visual_provisional_match_v028'
                audit['reassignments'][eid] = dict(previous=previous, symbol_id=code)
        if changed:
            recrop(page, changed, samples, files, source)
        tighten_parents(page, Counter())
    check(not boxes and not targets, 'Unused v0.28 decisions')
    for code, shape in codes.items():
        if not shape['samples']:
            destinations = {m['symbol_id'] for m in audit['reassignments'].values() if m['previous'] == code}
            check(len(destinations) == 1, code)
            target = destinations.pop()
            check(codes[target]['samples'], target)
            codes[target].setdefault('aliases', []).extend([shape['id'], *shape.get('aliases', [])])
            audit['retired_codes'][code] = target
    shapes[:] = [s for s in codes.values() if s['samples']] + [s for s in shapes if s['status'] == 'unidentified']
    return audit
