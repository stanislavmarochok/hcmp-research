"""Full manuscript leaves from the specified 173-spread scan, HCMP v1."""
import io
import mmap
import re
import zipfile
from hashlib import sha256
from pathlib import Path
from PIL import Image
import numpy as np
if __package__:
    from .ink_bounds import ink_bounds
    from .tranchedino_guides import GUIDES
    from . import tranchedino_026, tranchedino_027, tranchedino_028, tranchedino_029, tranchedino_030, tranchedino_032, tranchedino_034, tranchedino_036, tranchedino_038
else:
    from ink_bounds import ink_bounds
    from tranchedino_guides import GUIDES
    import tranchedino_026, tranchedino_027, tranchedino_028, tranchedino_029, tranchedino_030, tranchedino_032, tranchedino_034, tranchedino_036, tranchedino_038

SUPPLEMENTS = {'026': tranchedino_026, '027': tranchedino_027, '028': tranchedino_028,
               '029': tranchedino_029, '030': tranchedino_030, '032': tranchedino_032, '034': tranchedino_034,
               '036': tranchedino_036, '038': tranchedino_038}
RELEASE = {pid: version for version, batch in SUPPLEMENTS.items() for pid in batch.PAGES}

PDF_SHA = "b8c4d906f8834bd4e204c8588ef911651490fe4526ea887e7054ced391775152"
# PDF page (one-based), leaf, folio, half-open full-resolution bounds after lossless CCW turn,
# and top-left corner of annotation reference (half-size, within the full crop).
PAGES = {
    's088_L': (88,'83v',(736,304,3344,4072),(20,0)),
    's088_R': (88,'84r',(3456,272,6096,4056),(80,0)),
    's091_L': (91,'86v',(712,300,3308,4072),(0,0)),
}
NEW_PAGES = {
    's084_L': (84, '79v', (720,284,3292,4068), (0,0)),
    's085_L': (85, '80v', (704,292,3292,4076), (0,0)),
    's086_L': (86, '81v', (644,292,3260,4076), (0,0)),
    's086_R': (86, '82r', (3492,292,6120,4076), (0,0)),
    's087_R': (87, '83r', (3440,268,6096,4068), (0,0)),
}
PAGES.update(NEW_PAGES)
PIXELS = {
    's084_L': '281912a3c3c50daa23d4ca521347dbd49e1196ebf605f1834dc1ec6b4f836e45',
    's085_L': '98a44e63c8323da2909acae587d4b4e61a0ab4a8dbe4e53c7d9a378755fb8b18',
    's086_L': '5ab41aabf89c2ad4f346eea352539169f0593cb091d845d79c60cf5807ec3621',
    's086_R': '08fb0e34aefd33436632c0a223c738fb3b3c27ace9f485924cf6330f66f0545a',
    's087_R': '29b640727c4fdf6f298b601e5f3bf34ee98e2f6ef98c34858f1f97fa19de3626',
    's088_L': '56c4d1dc18c9aeefae1260162baec033dfead8936c4d12f3866564261853b92b',
    's088_R': '09321d8f22caff88967e5ac74b4d4224efd2d9244542be2e11f6c226288ee0ed',
    's091_L': 'bc18f88cecbead383956e79edf97a744928d79c367ece768d2c5d5931be03994',
}


def batch_lines(suffix='', versions=('023', '024')):
    for version in versions:
        path = Path(__file__).with_name(f'tranchedino-{version}{suffix}.txt')
        yield from path.read_text(encoding='utf8').splitlines()


def extract(pdf, source):
    """Only for this byte-identical PDF, whose spreads have one DCT stream each."""
    with pdf.open('rb') as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as data:
        if sha256(data).hexdigest() != PDF_SHA:
            raise ValueError("Unexpected source PDF")
        streams = list(re.finditer(rb"/DCTDecode\n/Length (\d+)\n>>\nstream\n", data))
        scans, pixels = PAGES.copy(), PIXELS.copy()
        for batch in SUPPLEMENTS.values():
            scans.update(batch.PAGES)
            pixels.update(batch.PIXELS)
        def extract_leaf(pid, number, box, digest, directory):
            stream = streams[number - 1]
            raw = data[stream.end():stream.end()+int(stream[1])]
            with Image.open(io.BytesIO(raw)) as image:
                crop = image.transpose(Image.Transpose.ROTATE_90).crop(box)
            if sha256(crop.tobytes()).hexdigest() != digest:
                raise ValueError(pid)
            dest = directory / (pid + '.png')
            if not dest.exists():
                directory.mkdir(exist_ok=True, parents=True)
                crop.save(dest)

        for pid, (number, _, box, _) in scans.items():
            extract_leaf(pid, number, box, pixels[pid], source / 'images')
        for pid, box in tranchedino_028.RESTORED.items():
            extract_leaf(pid, scans[pid][0], box, tranchedino_028.RESTORED_PIXELS[pid],
                         source / 'images/v028')
        for pid, box in tranchedino_029.ADJUSTED.items():
            extract_leaf(pid, int(pid[1:4]), box, tranchedino_029.ADJUSTED_PIXELS[pid],
                         source / 'images/v029')


def union(boxes):
    return [fn(values) for fn, values in zip((min, min, max, max), zip(*boxes))]


def page_data(pid, lines, source, check, assignments):
    release = RELEASE.get(pid)
    batch = SUPPLEMENTS.get(release)
    number, folio, box, (dx, dy) = (batch.PAGES if batch else PAGES)[pid]
    pixels = (batch.PIXELS if batch else PIXELS)[pid]
    image_path = 'images/' + pid + '.png'
    image = Image.open(source / image_path)
    check(image.mode == 'RGB' and sha256(image.tobytes()).hexdigest() == pixels, pid)
    if batch:
        check(image.size == (box[2]-box[0], box[3]-box[1]), pid)
    gray = np.asarray(image.convert('L'))
    if hasattr(batch, 'detection_layer'):
        gray = batch.detection_layer(pid, gray)
    review_flags = getattr(batch, 'FLAGS', {}).get(pid, {}).copy()
    version = '0.' + release[1:] if batch else '0.24' if pid in NEW_PAGES else '0.23'
    status = 'ai_preliminary_visual_v' + version.replace('.', '')
    guides = (batch.GUIDES if batch else GUIDES).get(pid, {}).copy()
    extensions = getattr(batch, 'INK_EXTENSIONS', {}).get(pid, {}).copy()
    order = []
    sections, entries, elements, mappings = [], [], [], []
    subdir = 'v' + release if batch else 'v024'
    archive = f'refined_crops/{subdir}/{pid}_refined_crops.zip'
    buffer = io.BytesIO()

    def obj(kind, **kwargs):
        key = f'{pid}_refined_{kind}_{len(order)+1:04d}'
        order.append(key)
        return dict(id=key, kind=kind, status=status, **kwargs)

    with zipfile.ZipFile(buffer, 'w') as crops:
        for line in lines:
            if line.startswith('#'):
                name = line[1:]
                section = obj('section', section_type=name, reading_order=len(sections),
                              semantic_group='metadata' if name == 'heading' else name, child_ids=[])
                sections.append(section)
                continue
            tokens = line.split()
            paired = name in ('alphabet', 'ngram_doubled_letters', 'nomenclator_column', 'expressions') and not line.startswith('+')
            unfilled = paired and len(tokens) == 1
            if unfilled:
                blanks = {'s086_R': ('k','x'), 's094_L': ('K',), 's157_L': ('x','y')}
                check(tokens[0].split(':')[0] in blanks.get(pid, ()), line)
                paired = False
            check(len(tokens) > 1 if paired else len(tokens) == 1, line)
            entry_type = 'unfilled_plaintext_label' if unfilled else 'mapping' if paired else 'single'
            entry = obj('entry', parent_id=section['id'], child_ids=[], entry_type=entry_type)
            section['child_ids'].append(entry['id'])
            entries.append(entry)
            for i, token in enumerate(tokens):
                label, coords = token.split(':')
                roi = [int(v)+shift for v, shift in zip(coords.split(','), (dx,dy,dx,dy), strict=True)]
                guide = guides.pop(len(order)+1, None)
                bbox = ink_bounds(gray, [2*v for v in roi], guide)
                extension = extensions.pop(len(order)+1, None)
                if extension:
                    bbox = union([bbox, extension])
                crop = image.crop(bbox)
                if paired or unfilled:
                    role = 'ciphertext' if i else 'plaintext'
                elif label.startswith('+'):
                    role = 'section_heading'
                    label = label[1:]
                elif batch and name == 'unassigned_standalone':
                    role = 'unknown'
                else:
                    role = 'null_symbol' if name == 'null_symbols' and (pid not in NEW_PAGES or label.startswith('@')) else 'metadata'
                glyph = label.startswith('@')
                kind = 'symbol' if glyph else 'unknown' if label == '~' else 'readable'
                text = label.rstrip('*~').replace('_', ' ') if kind == 'readable' and label != '?' else None
                # @code=reading retains both labels on a single decorated sign.
                if glyph and '=' in label:
                    label, text = label.split('=', 1)
                    check(text and not text.startswith('@'), token)
                flags = list(review_flags.pop(len(order)+1, ()))
                if pid == 's160_R' and name == 'unassigned_standalone':
                    flags.append('cancelled_sign_review')
                if label.endswith('~') and label != '~':
                    flags.append('reading_review')
                if label.endswith('*'):
                    flags.append('modified_letter_or_digit_review')
                if label in ('?', '@?', '~'):
                    flags.append({'?':'reading_review','@?':'unresolved_visual_identity','~':'element_type_review'}[label])
                element = obj('element', parent_id=entry['id'], semantic_role=role, element_type=kind,
                    representation={'symbol':'special_symbol','readable':'handwritten_text','unknown':'unknown'}[kind],
                    transcription=text, symbol_id=None, review_flags=flags, bbox_xyxy=bbox,
                    semantic_annotation_status=status, semantic_verification_status='not_human_verified',
                    geometry_method='visual_roi_ink_extrema_'+subdir, reference_roi_xyxy=roi, reference_view_width=image.width//2)
                eid = element['id']
                if glyph and label != '@?':
                    assignments[eid] = f'SYM_{int(label[1:]):04d}'
                member = eid + '.png'
                png = io.BytesIO()
                crop.save(png, format='PNG')
                crops.writestr(zipfile.ZipInfo(member), png.getvalue())
                element['crop_ref'] = dict(crop_archive=archive, crop_member=member,
                    pixel_sha256=sha256(crop.tobytes()).hexdigest(), width=crop.width, height=crop.height)
                entry['child_ids'].append(eid)
                elements.append(element)
            entry['bbox_xyxy'] = union([e['bbox_xyxy'] for e in elements[-len(tokens):]])
            section['bbox_xyxy'] = union([section.get('bbox_xyxy',entry['bbox_xyxy']),entry['bbox_xyxy']])
            if paired:
                ids = entry['child_ids']
                # The note and its adjacent mark share one cell on folio 48v.
                joint = pid == 's053_L' and tokens[1].startswith('super_ut:')
                alternatives = [ids[1:]] if joint else [[key] for key in ids[1:]]
                mappings.append(dict(id=entry['id']+'_mapping', entry_id=entry['id'], status=status,
                    plaintext_element_ids=ids[:1], ciphertext_alternatives=alternatives,
                    mapping_type='one_to_many' if len(alternatives)>1 else 'one_to_one'))

    check(not extensions, f'Unused ink extensions for {pid}')
    check(not review_flags, f'Unused flags for {pid}')
    check(not guides, f'Unused separation guides for {pid}: {list(guides)}')
    (source / archive).parent.mkdir(parents=True, exist_ok=True)
    (source / archive).write_bytes(buffer.getvalue())
    # Replay old batches with their published metadata until the v0.31 migration.
    historical = not release or int(release) <= 30
    metadata = dict(physical_key_id=None, source_spread=number, folio=folio, primary=not historical,
        split='supplementary' if historical else 'unassigned',
        conservative_group_id=f'spread_{number}', visual_page_role='single_page_key_candidate',
        review_status='ai_preliminary_not_human_verified',
        notes=['Full facsimile leaf. Visible groups and associations are preliminary. Adjacent strokes may overlap.',
               'Separator dots and leaders excluded. Review marked readings and unclassified marks.'])
    groups = []
    if pid in getattr(batch, 'NOTES', {}):
        metadata['notes'].append(batch.NOTES[pid])
    if pid == 's096_L':
        metadata['conservative_group_id'] = 'nearby_spreads_096_097'
    if pid == 's160_R':
        metadata['notes'].append('A cancelled figure beside Non is recorded separately. Only the replacement 70 is paired with Non.')
    if pid == 's157_L':
        metadata['notes'].append('The x and y labels are unfilled. Review the grouping of the large marks beside S. Ludouico and An.')
    if pid == 's157_R':
        metadata['notes'].append('The alphabet at the top is the only clear recto text below the foliation. The reversed writing visible through the paper is excluded.')
    if release in ('026', '027'):
        metadata['notes'] = [
            'Native scan cropped to the written key, including folio, headings and any marginal text.',
            'Visual labels and associations are preliminary. Check faded ink, abbreviations and overlapping strokes.',
            'Interpuncts and leader lines are excluded unless part of a mark.']
    if pid == 's094_L':
        metadata['visual_page_role'] = 'multiple_local_keys_candidate'
        for i, block in enumerate((sections[:3], sections[3:]), 1):
            check(block[0]['section_type']=='heading', pid)
            groups.append(dict(key_scope_id=f'{pid}_local_key_{i:02d}', section_ids=[s['id'] for s in block],
                bbox_xyxy=union([s['bbox_xyxy'] for s in block]), status='ai_preliminary_local_layout',
                document_link_status='unresolved'))
    return dict(schema_version='hcmp.annotation.v1', dataset_id='tranchedino', document_type='cipher_key_page',
        page_id=pid, metadata=metadata, sections=sections, entries=entries, elements=elements,
        symbol_occurrences=[], mappings=mappings, local_key_groups=groups,
        image=dict(path=image_path, width=image.width, height=image.height,
                   coordinate_system='pixel_xyxy_half_open', rgb_pixel_sha256=pixels),
        provenance=dict(source_schema_version='hcmp.annotation.v1', source_dataset_version=version,
            source_annotation_metadata=dict(source='merged_ordered.pdf', pdf_sha256=PDF_SHA, pdf_page=number,
                orientation='90 degrees counterclockwise', spread_size=[6800,4400],
                crop_xyxy=list(box), status=status, folio=folio), source_object_order=order))


def append_batch(ds, pages, source, check, slug, release=None):
    assignments = {}
    groups = {}
    for line in batch_lines(versions=(release,) if release else ('023','024')):
        if line.startswith('!'):
            pid = line[1:]
            check(pid not in groups, pid)
            groups[pid] = []
        else:
            groups[pid].append(line)
    expected = SUPPLEMENTS[release].PAGES if release else PAGES
    check(groups.keys() == expected.keys(), 'Unexpected batch')
    for pid, lines in groups.items():
        check(all(p['page_id'] != pid for p in pages), pid)
        page = page_data(pid, lines, source, check, assignments)
        pages.append(page)
        meta = page['metadata']
        ds['pages'].append(dict(page_id=pid, image=page['image']['path'], annotation=f'annotations/{pid}.json',
            split=meta['split'], primary=meta['primary'], source_spread=meta['source_spread'], physical_key_id=None,
            counts={key:len(page[key]) for key in ('sections','entries','elements','mappings')}))
        with Image.open(source / page['image']['path']) as image:
            image.thumbnail((400,540))
            image.save(source.parent / (slug(pid)+'.webp'), quality=82)
    return assignments
