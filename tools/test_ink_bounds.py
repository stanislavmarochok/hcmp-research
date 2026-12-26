"""Verify the full-leaf release against the native RGB scans and v0.23."""
import io
import json
import zipfile
from hashlib import sha256
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from tranchedino_batch import NEW_PAGES, PAGES, PIXELS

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


if __name__ == '__main__':
    count = sum(check_leaf(pid) for pid in PAGES)
    print(f'Checked all four ink edges and RGB crop pixels for {count} elements on {len(PAGES)} leaves.')
