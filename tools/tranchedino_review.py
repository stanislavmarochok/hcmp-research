"""Apply the visual and transcription review to the immutable v0.24 baseline."""
import csv
import io
import re
import zipfile
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image

from tranchedino_batch import union
from tranchedino_bounds import refine, regions

HERE = Path(__file__).parent


def corrections(shapes, check, slug):
    targets = {}
    codes = {s['code']: s for s in shapes if s['status'] != 'unidentified'}
    with (HERE / 'tranchedino-025-symbols.tsv').open(encoding='utf8') as file:
        for row in csv.DictReader(file, delimiter='\t'):
            code = row['code']
            check(re.fullmatch(r'SYM_\d{4}', code), code)
            if row['en'] != '-':
                title = {lang: row[lang] for lang in ('en', 'sk')}
                check(all(s and s != '-' for s in title.values()), code)
                if code not in codes:
                    codes[code] = dict(id=slug(code), code=code, status='provisional', samples=[])
                codes[code].update(title=title, description={k: v + '.' for k, v in title.items()})
            check(code in codes, code)
            for ref in row['samples'].split():
                eid = ref.replace(':', '_refined_element_')
                check(eid not in targets, ref)
                targets[eid] = code
    readings = {}
    for line in (HERE / 'tranchedino-025-readings.tsv').read_text(encoding='utf8').splitlines():
        ref, text, status = line.split('\t')
        eid = ref.replace(':', '_refined_element_')
        check(eid not in readings and eid not in targets and text.strip(), ref)
        check(status in ('review', 'preliminary'), ref)
        readings[eid] = (text, status)
    return codes, targets, readings


def tighten_parents(page, counts):
    by_id = {obj['id']: obj for key in ('elements', 'entries', 'sections') for obj in page[key]}
    for kind in ('entries', 'sections', 'local_key_groups'):
        for obj in page[kind]:
            ids = obj['section_ids' if kind == 'local_key_groups' else 'child_ids']
            box = union([by_id[key]['bbox_xyxy'] for key in ids])
            counts[kind] += box != obj['bbox_xyxy']
            obj['bbox_xyxy'] = box


def review(pages, shapes, files, source, check, slug):
    codes, targets, readings = corrections(shapes, check, slug)
    windows = regions()
    old = {a['elementId']: (s, a) for s in shapes for a in s['samples']}
    prior = {s['code']: s['samples'] for s in shapes}
    for s in shapes:
        s['samples'] = []
    moved = {}
    adjusted = Counter()
    audit = dict(changed_boxes=adjusted, added_transcriptions=len(readings),
                 selection_regions=len(windows), reassignments=moved)
    for page in pages:
        pid = page['page_id']
        occurrences = {o['element_id']: o for o in page['symbol_occurrences']}
        page['symbol_occurrences'] = []
        path = f'refined_crops/v025/{pid}_refined_crops.zip'
        archive = io.BytesIO()
        with Image.open(source / page['image']['path']) as image, zipfile.ZipFile(archive, 'w') as crops:
            gray = np.asarray(image.convert('L'))
            for e in page['elements']:
                eid = e['id']
                box = refine(gray, e, windows.pop(eid, None))
                if box != e['bbox_xyxy']:
                    adjusted['elements'] += 1
                    e.update(bbox_xyxy=box, geometry_method='native_ink_extrema_v025')
                crop = image.crop(box)
                buffer = io.BytesIO()
                crop.save(buffer, 'PNG')
                data = buffer.getvalue()
                member = eid + '.png'
                crops.writestr(zipfile.ZipInfo(member), data)
                e['crop_ref'] = dict(crop_archive=path, crop_member=member, width=crop.width,
                                     height=crop.height, pixel_sha256=sha256(crop.tobytes()).hexdigest())

                previous = e['symbol_id']
                occ = occurrences.pop(eid, None)
                if eid in readings or eid in targets:
                    check(e['transcription'] is None, eid)
                    e['review_flags'] = [flag for flag in e['review_flags'] if flag not in
                                         ('unresolved_visual_identity', 'element_type_review', 'reading_review')]
                    e['semantic_annotation_status'] = 'ai_preliminary_visual_v025'
                if eid in readings:
                    text, status = readings.pop(eid)
                    e.update(element_type='readable', representation='handwritten_text',
                             transcription=text, symbol_id=None)
                    if status == 'review':
                        e['review_flags'].append('reading_review')
                    if occ:
                        moved[eid] = dict(previous=previous, transcription=text)
                    continue
                if eid in targets:
                    code = targets.pop(eid)
                    check(code != previous, eid)
                    moved[eid] = dict(previous=previous, symbol_id=code)
                    e.update(element_type='symbol', representation='special_symbol', symbol_id=code)
                if e['element_type'] != 'symbol':
                    check(not occ and not e['symbol_id'], eid)
                    continue
                code = e['symbol_id']
                if not occ:
                    occ = dict(id=eid + '_occ', element_id=eid)
                e['visual_symbol_review_v025'] = dict(decision='provisional_match' if code else 'unresolved')
                occ.update(bbox_xyxy=box, canonical_graphical_symbol_id=code,
                           status='ai_visual_provisional_match_v025' if code else 'ai_preliminary_unresolved_v025')
                page['symbol_occurrences'].append(occ)
                original, sample = old.get(eid, (None, {}))
                shape = codes[code] if code else original
                check(shape and (code or shape['status'] == 'unidentified'), eid)
                relative = 'symbol-crops/v025/' + member
                target = source.parent / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
                shape['samples'].append(dict(id=occ['id'], image='/library/' + relative,
                                             sourceKey=slug(pid), elementId=eid, bbox=box,
                                             sourceSymbolId=sample.get('sourceSymbolId')))
        target = source / path
        target.parent.mkdir(parents=True, exist_ok=True)
        files[path] = archive.getvalue()
        target.write_bytes(files[path])
        check(not occurrences, pid)
        tighten_parents(page, adjusted)
    check(not windows and not readings and not targets, 'Unused visual corrections')

    # Retain reference samples and old URLs even when the class order changes.
    retired = {}
    for code, shape in codes.items():
        rank = {a['elementId']: i for i, a in enumerate(prior.get(code, []))}
        shape['samples'].sort(key=lambda s: rank.get(s['elementId'], len(rank)))
        if not shape['samples']:
            first = prior[code][0]['elementId']
            dest = moved[first]['symbol_id']
            check(codes[dest]['samples'], code)
            codes[dest].setdefault('aliases', []).append(shape['id'])
            retired[code] = dest
    audit['retired_codes'] = retired
    pending = [s for s in shapes if s['status'] == 'unidentified' and s['samples']]
    shapes[:] = sorted((s for s in codes.values() if s['samples']), key=lambda s: -len(s['samples'])) + pending
    return audit
