"""Verify ink edges, native RGB scans and the preserved historical releases."""
import io
import json
import zipfile
from hashlib import sha256
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from tranchedino_batch import NEW_PAGES, PAGES, PIXELS, RELEASE, SUPPLEMENTS, union

ROOT = Path(__file__).resolve().parents[1] / 'library/tranchedino'


def read(version, path):
    return json.loads((ROOT / version / path).read_bytes())


def check_leaf(pid):
    path = f'annotations/{pid}.json'
    page = read('v024', path)
    prior = {} if pid in NEW_PAGES else {e['id']: e for e in read('v023', path)['elements']}
    with Image.open(ROOT / page['image']['path']) as image:
        assert image.mode == 'RGB' and sha256(image.tobytes()).hexdigest() == PIXELS[pid], pid
        gray = np.asarray(image.convert('L'))
        archive = page['elements'][0]['crop_ref']['crop_archive']
        with zipfile.ZipFile(ROOT / archive) as crops:
            for element in page['elements']:
                eid = element['id']
                box = element['bbox_xyxy']
                x, y, r, b = box
                l, t, right, bottom = (v * 2 for v in element['reference_roi_xyxy'])
                assert l <= x < r <= right and t <= y < b <= bottom, eid
                if pid not in NEW_PAGES:
                    assert prior.pop(eid)['bbox_xyxy'] == [l, t, right, bottom], eid
                    assert (r-x)*(b-y) < (right-l)*(bottom-t), eid
                # Check raw edge pixels independently of the component detector.
                region = cv2.GaussianBlur(gray[t:bottom, l:right], (3, 3), 0.8)
                ink, paper = np.percentile(region, (2, 63))
                target = paper - max(11, (paper-ink) * .23)
                cut = gray[y:b, x:r]
                for edge in (cut[0], cut[-1], cut[:, 0], cut[:, -1]):
                    assert edge.min() < target, (eid, box)
                ref = element['crop_ref']
                assert ref['crop_archive'] == archive
                with Image.open(io.BytesIO(crops.read(ref['crop_member']))) as saved:
                    assert saved.mode == 'RGB' and saved.size == (r-x, b-y), eid
                    assert saved.tobytes() == image.crop(box).tobytes(), eid
    assert not prior, pid
    return len(page['elements'])


def check_review(pid):
    path = f'annotations/{pid}.json'
    page = read('v027', path)
    if RELEASE.get(pid) != '027':
        assert page == dict(read('v026', path), dataset_version='0.27'), pid
    fresh = pid in RELEASE
    if fresh:
        leaves = SUPPLEMENTS[RELEASE[pid]]
        number, folio, box, _ = leaves.PAGES[pid]
        assert page['metadata']['folio'] == folio
        meta = page['provenance']['source_annotation_metadata']
        assert meta['pdf_page'] == number and meta['crop_xyxy'] == list(box)
        assert page['image']['width'] == box[2]-box[0] and page['image']['height'] == box[3]-box[1]
        extent = union([s['bbox_xyxy'] for s in page['sections']])
        for space in (*extent[:2],page['image']['width']-extent[2],page['image']['height']-extent[3]):
            assert 0 < space <= 18, (pid,space)
    else:
        assert page == dict(read('v025', path), dataset_version='0.27'), pid
    prior = {} if fresh else {e['id']: e for e in read('v024', path)['elements']}
    archive = page['elements'][0]['crop_ref']['crop_archive']
    failures = []
    with Image.open(ROOT / page['image']['path']) as image, zipfile.ZipFile(ROOT / archive) as crops:
        gray = np.asarray(image.convert('L'))
        assert image.mode == 'RGB'
        if fresh:
            assert sha256(image.tobytes()).hexdigest() == leaves.PIXELS[pid]
        assert len(crops.infolist()) == len(page['elements'])
        for e in page['elements']:
            eid = e['id']
            x, y, r, b = box = e['bbox_xyxy']
            if fresh:
                l,t,right,bottom = (2*v for v in e['reference_roi_xyxy'])
                assert 0 <= l <= x < r <= right <= image.width, eid
                assert 0 <= t <= y < b <= bottom <= image.height, eid
            else:
                l, t, right, bottom = prior.pop(eid)['bbox_xyxy']
                assert x < right and y < bottom and r > l and b > t, eid
            ref = e['crop_ref']
            assert ref['crop_archive'] == archive
            with Image.open(io.BytesIO(crops.read(ref['crop_member']))) as saved:
                assert saved.size == (r-x, b-y) and saved.mode == 'RGB', eid
                assert image.crop(box).tobytes() == saved.tobytes(), eid
                assert sha256(saved.tobytes()).hexdigest() == ref['pixel_sha256'], eid
            # Estimate contrast from the immediate neighbourhood independently
            # of the seed selection, then test the native, unfiltered edges.
            patch = gray[max(y-4,0):b+4, max(x-4,0):r+4]
            ink, paper = np.percentile(patch, (2, 67))
            threshold = paper - max(8, (paper-ink)*.16)
            cut = gray[y:b, x:r]
            extrema = [int(edge.min()) for edge in (cut[0], cut[-1], cut[:,0], cut[:,-1])]
            if max(extrema) >= threshold:
                failures.append((eid, extrema, round(threshold, 1)))
    assert not prior, pid
    return failures


if __name__ == '__main__':
    count = sum(check_leaf(pid) for pid in PAGES)
    print(f'Checked all four ink edges and RGB crop pixels for {count} elements on {len(PAGES)} leaves.')
    dataset = read('v027', 'dataset.json')
    failures = [item for row in dataset['pages'] for item in check_review(row['page_id'])]
    assert not failures, (len(failures), failures[:30])
    print(f"Checked ink edges and RGB pixels for all {dataset['counts']['elements']} v0.27 elements.")
