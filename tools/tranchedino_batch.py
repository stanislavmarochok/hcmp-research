"""Full manuscript leaves from the specified 173-spread scan, HCMP v1."""
import io
import mmap
import re
import zipfile
from hashlib import sha256
from pathlib import Path
from PIL import Image

PDF_SHA = "b8c4d906f8834bd4e204c8588ef911651490fe4526ea887e7054ced391775152"
# PDF page (one-based), leaf, folio, half-open full-resolution bounds after lossless CCW turn,
# and top-left corner of annotation reference (half-size, within the full crop).
PAGES = {
    's088_L': (88,'83v',(736,304,3344,4072),(20,0)),
    's088_R': (88,'84r',(3456,272,6096,4056),(80,0)),
    's091_L': (91,'86v',(712,300,3308,4072),(0,0)),
}
PIXELS = {
    's088_L': '56c4d1dc18c9aeefae1260162baec033dfead8936c4d12f3866564261853b92b',
    's088_R': '09321d8f22caff88967e5ac74b4d4224efd2d9244542be2e11f6c226288ee0ed',
    's091_L': 'bc18f88cecbead383956e79edf97a744928d79c367ece768d2c5d5931be03994',
}
STATUS = 'ai_preliminary_visual_v023'


def extract(pdf, source):
    """Only for this byte-identical PDF, whose spreads have one DCT stream each."""
    with pdf.open('rb') as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as data:
        if sha256(data).hexdigest() != PDF_SHA:
            raise ValueError("Unexpected source PDF")
        streams = list(re.finditer(rb"/DCTDecode\n/Length (\d+)\n>>\nstream\n", data))
        for pid, (number, _, box, _) in PAGES.items():
            stream = streams[number - 1]
            raw = data[stream.end():stream.end()+int(stream[1])]
            with Image.open(io.BytesIO(raw)) as image:
                crop = image.transpose(Image.Transpose.ROTATE_90).crop(box)
            if sha256(crop.tobytes()).hexdigest() != PIXELS[pid]:
                raise ValueError(pid)
            dest = source / 'images' / (pid + '.png')
            if not dest.exists():
                crop.save(dest)


def union(boxes):
    return [fn(values) for fn, values in zip((min, min, max, max), zip(*boxes))]


def page_data(pid, lines, source, check, assignments):
    number, folio, box, (dx, dy) = PAGES[pid]
    image_path = 'images/' + pid + '.png'
    image = Image.open(source / image_path)
    check(image.mode == 'RGB' and sha256(image.tobytes()).hexdigest() == PIXELS[pid], pid)
    order = []
    sections, entries, elements, mappings = [], [], [], []
    archive = f'refined_crops/{pid}_refined_crops.zip'
    buffer = io.BytesIO()

    def obj(kind, **kwargs):
        key = f'{pid}_refined_{kind}_{len(order)+1:04d}'
        order.append(key)
        return dict(id=key, kind=kind, status=STATUS, **kwargs)

    with zipfile.ZipFile(buffer, 'w') as crops:
        for line in lines:
            if line.startswith('#'):
                name = line[1:]
                section = obj('section', section_type=name, reading_order=len(sections),
                              semantic_group='metadata' if name == 'heading' else name, child_ids=[])
                sections.append(section)
                continue
            tokens = line.split()
            paired = name in ('alphabet', 'ngram_doubled_letters', 'nomenclator_column') and not line.startswith('+')
            check(len(tokens) > 1 if paired else len(tokens) == 1, line)
            entry = obj('entry', parent_id=section['id'], child_ids=[], entry_type='mapping' if paired else 'single')
            section['child_ids'].append(entry['id'])
            entries.append(entry)
            for i, token in enumerate(tokens):
                label, coords = token.split(':')
                roi = [int(v)+shift for v, shift in zip(coords.split(','), (dx,dy,dx,dy), strict=True)]
                bbox = [2*v for v in roi]
                crop = image.crop(bbox)
                if paired:
                    role = 'ciphertext' if i else 'plaintext'
                elif label.startswith('+'):
                    role = 'section_heading'
                    label = label[1:]
                else:
                    role = 'null_symbol' if name == 'null_symbols' else 'metadata'
                glyph = label.startswith('@')
                kind = 'symbol' if glyph else 'unknown' if label == '~' else 'readable'
                text = label.rstrip('*').replace('_', ' ') if kind == 'readable' and label != '?' else None
                flags = []
                if label.endswith('*'):
                    flags.append('modified_letter_or_digit_review')
                if label in ('?', '@?', '~'):
                    flags.append({'?':'reading_review','@?':'unresolved_visual_identity','~':'element_type_review'}[label])
                element = obj('element', parent_id=entry['id'], semantic_role=role, element_type=kind,
                    representation={'symbol':'special_symbol','readable':'handwritten_text','unknown':'unknown'}[kind],
                    transcription=text, symbol_id=None, review_flags=flags, bbox_xyxy=bbox,
                    semantic_annotation_status=STATUS, semantic_verification_status='not_human_verified',
                    geometry_method='visual_roi', reference_roi_xyxy=roi, reference_view_width=image.width//2)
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
                mappings.append(dict(id=entry['id']+'_mapping', entry_id=entry['id'], status=STATUS,
                    plaintext_element_ids=ids[:1], ciphertext_alternatives=[[key] for key in ids[1:]],
                    mapping_type='one_to_many' if len(ids)>2 else 'one_to_one'))

    (source / archive).write_bytes(buffer.getvalue())
    metadata = dict(physical_key_id=None, source_spread=number, folio=folio, primary=False, split='supplementary',
        conservative_group_id=f'spread_{number}', visual_page_role='single_page_key_candidate',
        review_status='ai_preliminary_not_human_verified',
        notes=['Full facsimile leaf. Visible groups and associations are preliminary. Adjacent strokes may overlap.',
               'Separator dots and leaders excluded. Review marked readings and unclassified marks.'])
    return dict(schema_version='hcmp.annotation.v1', dataset_id='tranchedino', document_type='cipher_key_page',
        page_id=pid, metadata=metadata, sections=sections, entries=entries, elements=elements,
        symbol_occurrences=[], mappings=mappings, local_key_groups=[],
        image=dict(path=image_path, width=image.width, height=image.height,
                   coordinate_system='pixel_xyxy_half_open', rgb_pixel_sha256=PIXELS[pid]),
        provenance=dict(source_schema_version='hcmp.annotation.v1', source_dataset_version='0.23',
            source_annotation_metadata=dict(source='merged_ordered.pdf', pdf_sha256=PDF_SHA, pdf_page=number,
                orientation='90 degrees counterclockwise', spread_size=[6800,4400],
                crop_xyxy=list(box), status=STATUS, folio=folio), source_object_order=order))


def append_batch(ds, pages, source, check, slug):
    assignments = {}
    groups = {}
    for line in Path(__file__).with_name('tranchedino-023.txt').read_text(encoding='utf8').splitlines():
        if line.startswith('!'):
            pid = line[1:]
            check(pid not in groups, pid)
            groups[pid] = []
        else:
            groups[pid].append(line)
    check(groups.keys() == PAGES.keys(), 'Unexpected batch')
    for pid, lines in groups.items():
        check(all(p['page_id'] != pid for p in pages), pid)
        page = page_data(pid, lines, source, check, assignments)
        pages.append(page)
        meta = page['metadata']
        ds['pages'].append(dict(page_id=pid, image=page['image']['path'], annotation=f'annotations/{pid}.json',
            split=meta['split'], primary=False, source_spread=meta['source_spread'], physical_key_id=None,
            counts={key:len(page[key]) for key in ('sections','entries','elements','mappings')}))
        with Image.open(source / page['image']['path']) as image:
            image.thumbnail((400,540))
            image.save(source.parent / (slug(pid)+'.webp'), quality=82)
    return assignments
