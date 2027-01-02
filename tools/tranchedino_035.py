"""Review the form of a mark independently of its literal transcription."""
import io
import zipfile
from collections import Counter

from symbol_catalog import add_classes
from tranchedino_batch import batch_lines
from tranchedino_leaves import decisions, recrop
from tranchedino_review import tighten_parents


def review_marks(pages, shapes, files, source, check, slug, release='035'):
    codes = {s['code']: s for s in shapes if s['status'] != 'unidentified'}
    pending = {s['samples'][0]['elementId']: s for s in shapes if s['status'] == 'unidentified'}
    samples = {s['elementId']: s for shape in shapes for s in shape['samples']}
    previous = set(codes)
    audit = dict(reviewed_pages=len(pages), reviewed_classes=len(codes), reviewed_samples=len(samples),
                 adjusted_readings={}, adjusted_boxes={}, reassignments={}, retired_codes={})
    add_classes(codes, batch_lines('-review-shapes', (release,)), check, slug)
    audit['new_review_classes'] = sorted(codes.keys() - previous)
    revised = {}
    add_classes(revised, batch_lines('-titles', (release,)), check, slug)
    for code, fields in revised.items():
        check(code in previous, code)
        codes[code].update(title=fields['title'], description=fields['description'])
    audit['revised_titles'] = sorted(revised)
    boxes = decisions('bounds', lambda *v: list(map(int, v)), release)
    matches = decisions('symbols', lambda before, after, reason: (before, after, reason), release)
    readings = decisions('readings', lambda before, after: (before, after), release) if release == '035' else {}
    for page in pages:
        pid = page['page_id']
        occurrences = {o['element_id']: o for o in page['symbol_occurrences']}
        changed, added = set(), []
        for e in page['elements']:
            eid = e['id']
            if eid in boxes:
                box = boxes.pop(eid)
                check(len(box) == 4 and box != e['bbox_xyxy'], eid)
                audit['adjusted_boxes'][eid] = box
                e.update(bbox_xyxy=box, geometry_method='reviewed_native_ink_extrema_v'+release)
                if 'reference_roi_xyxy' in e:
                    x, y, r, b = box
                    e['reference_roi_xyxy'] = [x//2, y//2, (r+1)//2, (b+1)//2]
                if eid in occurrences:
                    samples[eid]['bbox'] = occurrences[eid]['bbox_xyxy'] = box
                changed.add(eid)
            if eid in readings:
                before, after = readings.pop(eid)
                check((e['transcription'] or '-') == before and after.strip() and before != after, eid)
                audit['adjusted_readings'][eid] = dict(previous=e['transcription'], transcription=after)
                e.update(transcription=after, semantic_annotation_status='ai_preliminary_visual_v'+release)
                if 'reading_review' not in e['review_flags']:
                    e['review_flags'].append('reading_review')
            if eid not in matches:
                continue
            expected, code, reason = matches.pop(eid)
            old = e['symbol_id']
            check(code in codes and code != old and reason.strip(), eid)
            check(expected == (old or e['transcription'] or '-'), eid)
            if eid in occurrences:
                sample = samples[eid]
                if old:
                    codes[old]['samples'].remove(sample)
                else:
                    alias = pending.pop(eid)['id']
                    codes[code].setdefault('aliases', []).append(alias)
                    e['review_flags'].remove('unresolved_visual_identity')
            else:
                # Decorated letters can have both a reading and a graphical class.
                check(e['element_type'] == 'readable' and e['transcription'] and
                      e['semantic_role'] in ('ciphertext', 'null_symbol'), eid)
                e.update(element_type='symbol', representation='special_symbol')
                occ = dict(id=eid+'_occ', element_id=eid, bbox_xyxy=e['bbox_xyxy'])
                page['symbol_occurrences'].append(occ)
                occurrences[eid] = occ
                sample = samples[eid] = dict(id=occ['id'], sourceKey=slug(pid), elementId=eid,
                                             bbox=e['bbox_xyxy'], sourceSymbolId=None)
                added.append(e)
            codes[code]['samples'].append(sample)
            e['symbol_id'] = code
            e['visual_symbol_review_v'+release] = dict(decision='provisional_match')
            occurrences[eid].update(canonical_graphical_symbol_id=code, status='ai_visual_provisional_match_v'+release)
            audit['reassignments'][eid] = dict(previous=old, symbol_id=code, reason=reason)
        if changed:
            recrop(page, changed, samples, files, source, release)
            tighten_parents(page, Counter())
        if added:
            folder = source.parent / f'symbol-crops/v{release}'
            folder.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(io.BytesIO(files[added[0]['crop_ref']['crop_archive']])) as archive:
                for e in added:
                    member = e['crop_ref']['crop_member']
                    (folder / member).write_bytes(archive.read(member))
                    samples[e['id']]['image'] = f'/library/symbol-crops/v{release}/' + member
    check(not boxes and not readings and not matches, f'Unused v{release} decisions')
    for code, shape in codes.items():
        if shape['samples']:
            continue
        destinations = {m['symbol_id'] for m in audit['reassignments'].values() if m['previous'] == code}
        check(code in previous and len(destinations) == 1, code)
        target = destinations.pop()
        check(codes[target]['samples'], target)
        codes[target].setdefault('aliases', []).extend([shape['id'], *shape.get('aliases', [])])
        audit['retired_codes'][code] = target
    shapes[:] = sorted((s for s in codes.values() if s['samples']), key=lambda s: -len(s['samples']))
    shapes.extend(pending.values())
    return audit
