"""Native half-open ink bounds for the second visual pass on Tranchedino."""
from pathlib import Path

import cv2
import numpy as np

from ink_bounds import ink_bounds


def regions():
    """Hand-separated windows and optional selection polygons in scan pixels."""
    data = {}
    for line in Path(__file__).with_name('tranchedino-025-regions.tsv').read_text().splitlines():
        key, *coords = line.split()
        eid = key.replace(':', '_refined_element_')
        if eid in data or len(coords) < 4 or len(coords) % 2:
            raise ValueError(key)
        coords = list(map(int, coords))
        data[eid] = (coords[:4], list(zip(coords[4::2], coords[5::2])))
    return data


def refine(gray, element, region=None):
    """Use a prior box to seed ink, including strokes extending beyond its edges."""
    if region:
        return ink_bounds(gray, *region)
    old = element['bbox_xyxy']
    if element['geometry_method'] == 'visual_roi_ink_extrema_v024':
        # These leaves were already measured on the native scans with
        # separation guides. Keep that measurement outside the reviewed ROIs.
        return old
    x, y, right, bottom = old
    left, top = max(x - 48, 0), max(y - 48, 0)
    raw = gray[top:bottom+48, left:right+48]
    inside = np.s_[y-top:bottom-top, x-left:right-left]
    smooth = cv2.GaussianBlur(raw, (3, 3), .8)
    ink, paper = np.percentile(smooth[inside], (2, 72))
    contrast = paper - ink
    core = smooth < paper - max(22, contrast * .5)
    fringe = smooth < paper - max(13, contrast * .30)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(fringe.astype('uint8'), connectivity=8)
    inner = labels[inside]
    inset = max(2, min(6, min(inner.shape) // 7))
    central = np.bincount(inner[inset:-inset, inset:-inset].ravel(), minlength=n)
    seeds = np.bincount(inner[core[inside]], minlength=n)
    area = np.bincount(inner.ravel(), minlength=n)
    l, t, w, h, total = stats.T
    l, t = l + left, t + top
    spill = np.maximum.reduce([x-l, y-t, l+w-right, t+h-bottom])

    # Require ink belonging to the target, retaining detached dots and accents.
    keep = (seeds >= 4) & (area >= 9) & ((area >= .5*total) | (central >= 10))
    keep[0] = False
    if not keep.any():
        raise ValueError('Check faded region ' + element['id'])
    keep &= ~((central == 0) & (area < min(55, .15*area[keep].max())) & (spill >= -1))
    # A large continuation may belong to a neighbouring line. Keep the prior
    # separation there unless a manually reviewed window supersedes it.
    overflow = (spill > 16) | (total > area*1.65)
    if right-x > 150:
        overflow |= (t < y-5) | (t+h > bottom+5)
    valid = keep[labels] & (raw < paper - max(11, contrast*.23))
    outside = overflow[labels]
    outside[inside] = False
    ys, xs = np.nonzero(valid & ~outside)
    if not len(xs):
        raise ValueError('Missing ink ' + element['id'])
    return [int(xs.min())+left, int(ys.min())+top, int(xs.max())+left+1, int(ys.max())+top+1]
