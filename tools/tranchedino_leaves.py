"""Apply versioned visual reviews without resampling the original scans."""
import io
import zipfile
from collections import Counter
from hashlib import sha256
from pathlib import Path

from PIL import Image

from symbol_catalog import add_classes
from tranchedino_028 import RESTORED, RESTORED_PIXELS
from tranchedino_029 import PREVIOUS_BOUNDS, ADJUSTED, ADJUSTED_PIXELS
from tranchedino_batch import batch_lines
from tranchedino_review import tighten_parents


def decisions(field, parse, release):
    rows = {}
    path = Path(__file__).with_name(f'tranchedino-{release}-{field}.tsv')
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


def adjust_border(page, row, source, files, check, slug):
    """Keep the ink intact when extending the top or trimming the printed caption."""
    pid = row['page_id']
    left, top, right, bottom = ADJUSTED[pid]
    x, y, r, b = PREVIOUS_BOUNDS[pid]
    dy = y-top
    check((left, right) == (x, r) and dy in (0, 12) and bottom <= b, pid)
    path = f'images/v029/{pid}.png'
    files[path] = (source / path).read_bytes()
    with Image.open(io.BytesIO(files.pop(row['image']))) as before, Image.open(source / path) as after:
        check(after.mode == 'RGB' and after.size == (right-left, bottom-top), pid)
        check(after.crop((0, dy, after.width, after.height)).tobytes() ==
              before.crop((0, 0, before.width, bottom-y)).tobytes(), pid)
        page['image'].update(path=path, width=after.width, height=after.height,
                             rgb_pixel_sha256=ADJUSTED_PIXELS[pid])
        after.thumbnail((400, 540))
        after.save(source.parent / (slug(pid)+'.webp'), quality=82)
    row['image'] = path
    meta = page['provenance']['source_annotation_metadata']
    if 'crop_xyxy' in meta:
        check(meta['crop_xyxy'] == list(PREVIOUS_BOUNDS[pid]), pid)
        meta['crop_xyxy'] = list(ADJUSTED[pid])
    return 0, dy


def recrop(page, changed, samples, files, source, release):
    """Copy unchanged PNGs exactly. Encode only the reviewed, resized rectangles."""
    pid = page['page_id']
    name = f'refined_crops/v{release}/{pid}_refined_crops.zip'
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
                    path = f'symbol-crops/v{release}/' + member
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


def review_leaves(ds, pages, shapes, files, source, check, slug, release):
    codes = {s['code']:s for s in shapes if s['status'] != 'unidentified'}
    new = set(codes)
    add_classes(codes, batch_lines('-review-shapes', (release,)), check, slug)
    samples = {s['elementId']:s for shape in shapes for s in shape['samples']}
    boxes = decisions('bounds', lambda *v: list(map(int, v)), release)
    audit = dict(restored_pages={}, adjusted_boxes=dict(boxes), reassignments={}, retired_codes={},
                 new_review_classes=sorted(codes.keys()-new))
    if release == '033':
        # Record what was actually compared. A change of source class needs a new review.
        comparisons = decisions('symbols', lambda before, after, reason: (before, after, reason), release)
        targets = {eid:after for eid, (_, after, _) in comparisons.items()}
        audit.update(reviewed_samples=len(samples), reviewed_classes=len(new), reviewed_pages=len(pages))
        revised = {}
        add_classes(revised, batch_lines('-titles', (release,)), check, slug)
        for code, item in revised.items():
            check(code in new, code)
            codes[code].update(title=item['title'], description=item['description'])
        audit['revised_titles'] = sorted(revised)
    else:
        targets = decisions('symbols', lambda code: None if code == '-' else code, release)
    readings = {}
    if release == '030':
        readings = decisions('readings', str, release)
        audit['adjusted_readings'] = {}
    if release == '029':
        check(set(PREVIOUS_BOUNDS) == {p['page_id'] for p in pages}, 'Incomplete source review')
        audit['reviewed_source_bounds'] = {**PREVIOUS_BOUNDS, **ADJUSTED}
        audit['adjusted_pages'] = {}
        title = dict(en='Small a and u on a crossed arm', sk='Malé a a u na prekríženom ramene')
        codes['SYM_0896'].update(title=title, description={k:v+'.' for k,v in title.items()})
    for page, row in zip(pages, ds['pages'], strict=True):
        pid = page['page_id']
        dx = dy = 0
        if release == '028' and pid in RESTORED:
            dx, dy = restore(page, row, source, files, check, slug)
            audit['restored_pages'][pid] = dict(crop_xyxy=RESTORED[pid], offset_xy=[dx,dy])
        if release == '029' and pid in ADJUSTED:
            dx, dy = adjust_border(page, row, source, files, check, slug)
            audit['adjusted_pages'][pid] = dict(crop_xyxy=ADJUSTED[pid], offset_xy=[dx,dy])
        changed = set()
        occurrences = {o['element_id']:o for o in page['symbol_occurrences']}
        for e in page['elements']:
            eid = e['id']
            if eid in readings:
                text = readings.pop(eid)
                check(e['element_type'] == 'readable' and text.strip() and text != e['transcription'], eid)
                audit['adjusted_readings'][eid] = dict(previous=e['transcription'], transcription=text)
                e['transcription'] = text
                e['semantic_annotation_status'] = 'ai_preliminary_visual_v' + release
                if 'reading_review' not in e['review_flags']:
                    e['review_flags'].append('reading_review')
            # Review tables are in the preceding release's native coordinates.
            box = e['bbox_xyxy']
            if eid in boxes:
                reviewed = boxes.pop(eid)
                check(reviewed != box and len(reviewed) == 4, eid)
                box = reviewed
                changed.add(eid)
                e['geometry_method'] = 'reviewed_native_ink_extrema_v'+release
            e['bbox_xyxy'] = [v+k for v,k in zip(box, (dx,dy,dx,dy))]
            if release == '028' and pid in RESTORED:
                e['reference_view_width'] = page['image']['width']//2
                e['reference_roi_xyxy'] = [v+k//2 for v,k in zip(e['reference_roi_xyxy'], (dx,dy,dx,dy))]
            if (eid in changed or (dy and release == '029')) and 'reference_roi_xyxy' in e:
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
                check(previous in codes and (code is None or code in codes) and previous != code, eid)
                codes[previous]['samples'].remove(sample)
                e['symbol_id'] = occ['canonical_graphical_symbol_id'] = code
                if code is not None:
                    codes[code]['samples'].append(sample)
                    e['visual_symbol_review_v'+release] = dict(decision='provisional_match')
                    occ['status'] = 'ai_visual_provisional_match_v'+release
                else:
                    number = int(eid.rsplit('_', 1)[1])
                    e.setdefault('review_flags', []).append('unresolved_visual_identity')
                    e['visual_symbol_review_v'+release] = dict(decision='unresolved')
                    occ['status'] = 'ai_preliminary_unresolved_v'+release
                    shapes.append(dict(id=slug(f'{pid}-element-{number}'), code=f'{pid} #{number}',
                        status='unidentified', samples=[sample], title=dict(en='Unidentified', sk='Neurčený znak'),
                        description=dict(en=f'Element {number} on page {pid}. Check faint or overlapping ink.',
                                         sk=f'Prvok {number} na strane {pid}. Skontrolujte slabé alebo prekrývajúce sa ťahy.')))
                audit['reassignments'][eid] = dict(previous=previous, symbol_id=code)
                if release == '033':
                    expected, _, reason = comparisons[eid]
                    check(previous == expected and reason.strip(), eid)
                    audit['reassignments'][eid]['reason'] = reason
        if changed:
            recrop(page, changed, samples, files, source, release)
        tighten_parents(page, Counter())
    check(not boxes and not targets and not readings, 'Unused decisions for v'+release)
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
