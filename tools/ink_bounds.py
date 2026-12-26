"""Locate visible ink in an annotated region without adding a fixed margin."""
import cv2
import numpy as np


def ink_bounds(gray, roi, guide=None):
    """Return half-open extrema of connected ink. Never change the scan itself."""
    x, y, right, bottom = roi
    window = gray[y:bottom, x:right]
    if x < 0 or y < 0 or window.shape != (bottom-y, right-x):
        raise ValueError(f'Outside image: {roi}')
    # Estimate the paper and pen separately in each region to handle fading.
    # Require a dark core, but follow connected lighter pixels at stroke edges.
    raw = window
    window = cv2.GaussianBlur(window, (3, 3), 0.8)
    ink, paper = np.percentile(window, (2, 63))
    contrast = paper - ink
    core = window < paper - max(23, contrast * .49)
    fringe = window < paper - max(14, contrast * .30)
    if guide:
        mask = np.zeros_like(window)
        points = np.asarray(guide, dtype=np.int32) - np.array([x, y], dtype=np.int32)
        cv2.fillPoly(mask, [points], 1)
        fringe &= mask.astype(bool)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(fringe.astype('uint8'), connectivity=8)
    seeds = np.bincount(labels[core], minlength=len(stats))
    keep = (seeds >= 4) & (stats[:,cv2.CC_STAT_AREA] >= 9)
    keep[0] = False
    if not keep.any():
        raise ValueError(f'No ink in {roi}')
    # Exclude tiny fragments of adjacent rows entering through an ROI edge.
    l, t, w, h, area = stats.T
    edge = (l == 0) | (t == 0) | (l+w == right-x) | (t+h == bottom-y)
    thin = (w < min(13, .16*window.shape[1])) | (h < min(12, .17*window.shape[0]))
    sliver = ((l+w <= .18*window.shape[1]) | (l >= .82*window.shape[1]) |
              (t+h <= .18*window.shape[0]) | (t >= .82*window.shape[0]))
    reject = (edge & (area < np.minimum(72, area[keep].max() * .17))) | (thin & sliver & edge)
    if (keep & ~reject).any():
        keep &= ~reject
    # The outermost pixel must also contain ink on the unsmoothed scan.
    ys, xs = np.nonzero(keep[labels] & (raw < paper - max(11, contrast * .23)))
    return [x+int(xs.min()), y+int(ys.min()), x+int(xs.max())+1, y+int(ys.max())+1]
