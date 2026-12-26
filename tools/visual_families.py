"""Visual attributes and review neighbours. Neither is used to assign an ID."""
import numpy as np
from PIL import Image, ImageFilter

# Optional, overlapping, hand-selected attributes. Numbers refer to stable SYM codes.
FAMILIES = {
    'loops': ('Loops & rings', 'Slučky a krúžky',
        '7 8 10 27 28 33 41 50 60 126 129 153 221 228 229 230 309 310 311 315 316 317 318 320 321 322 324 330 335 340 345 346 349 350 352 358 361 366 371 376 377 378 379 381 385 386 389 390 391 393 394 407 408 409 412 414 415 416 418 419 420 421 422 423 424 425 426 428 430 431 433 435 436 438 439 442 446 447 448 449 451 454 457 458 459 460 461 464 466 472 481 482 483 484 485 486 491 492 494 495 496 497 498 500 502 503 505 509 510 511 513 515 516 517 519 520 521 522 523 524 525 528 530 531 533 537 538 539 540 541 543 544 545 546 547 549 550 552 556 558 559 560 561 562 567 568 569 571 572 573 577 581 582 584 585 586 587 588 589 590 592 593 595 596 597 601 602 604 607-609 651-655 660 681-692 703-710 725-729 737 740 744 745 750 751 753 756 758 759 760 762 764 766 767 771 772 773 777 778 779 780 782 786 788-796 800-802 805-808 812 813 815-817 821-827 830 832 833 834 837-840 842-853'),
    'crossed': ('Crossings', 'Kríženia',
        '4 10 24 41 50 60 126 129 153 221 233 301 308 310 315 316 319 320 322 324 331 343 344 345 349 355 358 359 360 361 370 371 372 376 379 388 394 396 397 398 404 408 410 411 412 414 416 418 421 423 425 428 429 432 434 438 440 441 442 446 447 449 452 454 456 457 459 460 465 468 469 481 496 498 499 500 501 503 504 506 508 509 510 511 512 513 514 517 523 530 532 533 534 536 537 540 548 558 563 568 569 575 576 583 584 585 586 588 589 592 603 606 609 651-655 703-705 751 752 753 756 757 761-765 767 770 771 774-777 780 781 783 784 787 790-795 799 812-814 831 832 834 836 838-844 845 846 853'),
    'dots': ('Dots', 'Bodky',
        '39 229 323 333 334 336 337 344 347 348 353 354 356 357 362 363 380 437 438 470 473 474 489 514 535 541 543 551 554 555 574 578 579 582 584 591 601 752 754 755 761 763 768 769 770 771 772 773 784 796 798 800 801 802 811 828 829 831 836 838 852'),
    'bars': ('Parallel strokes', 'Rovnobežné čiary',
        '4 24 129 170 174 233 302-309 319 323 325 327 338 339 349 354 355 358 359 369 373 375 392 397 398 403 408 410 413 434 440 441 444 449 456 457 465 469 478 493 497 514 518 523 532 553 564 589 753 756 784 793 807 808 813 814 816 817 819 820 825 826 828 834 841 845 851'),
    'angles': ('Angles & forks', 'Uhly a vidlice',
        '39 88 174 312 313 326 329 333 336 340 341 342 343 348 374 391 395-398 400-403 407 426 429 440 443 452 462 463 464 467 471 479 480 499 504 551 554 555 557 562 563 564 566 570 583 592 594 597 599 600 605 606 676-680 693-702 711-724 731 741-743 749 757 764 774 775 778 785 786 788 797 804 821 822 835 836 840 841 847'),
    'curves': ('Arcs & waves', 'Oblúky a vlny',
        '312 314 326 328 332 340 341 342 343 351 356 357 359 360 367 372 380 382 383 386 387 388 389 391 407 411 417 432 435 437 450 475 476 477 480 488 493 506 508 512 513 514 526 527 529 535 536 542 548 553 565 574 575 587 593 650 656-659 661-666 671-675 706-710 732 733 735 736 738 739 762 765 766 767 770 772 774 776 777 781 783 798 799 803-814 818-827 829 833 835 837 839 846'),
    'modifiers': ('Detached marks', 'Oddelené značky',
        '327 340 341 342 391 403 407 415 419 426 470 473-477 479 483 489 490 510 514 516 521 527 529 550 551 553 570 573 578 580 590 592 602 604 605 606 607 608 609 650-729 740-750 809-811 821-827 847-852'),
}


def memberships():
    result = {}
    for family, (_, _, values) in FAMILIES.items():
        for token in values.split():
            limits = list(map(int, token.split('-')))
            for value in range(limits[0], limits[-1]+1):
                result.setdefault(f'SYM_{value:04d}', []).append(family)
    return result


def descriptor(path):
    # Work on an in-memory copy. Keep orientation and aspect ratio, soften minor pen variation.
    with Image.open(path) as image:
        gray = np.asarray(image.convert('L'), dtype=float)
    background = np.percentile(gray, 80)
    strength = max(18, background - np.percentile(gray, 2))
    ink = Image.fromarray(np.uint8(np.clip((background-gray)/strength*1.6-.42, 0, 1)*255))
    ink = ink.crop(ink.getbbox())
    w, h = ink.size
    size = tuple(max(1, round(32*s/max(w,h))) for s in (w,h))
    patch = Image.new('L', (40,40))
    patch.paste(ink.resize(size, Image.Resampling.LANCZOS), tuple((40-s)//2 for s in size))
    features = []
    for radius in (1, 2.5):
        a = np.asarray(patch.filter(ImageFilter.GaussianBlur(radius)), dtype=float).flatten()
        features.append(a/max(np.linalg.norm(a),1))
    return np.concatenate(features)


def visual_index(shapes, root):
    families = memberships()
    codes = {s['code'] for s in shapes if s['status']=='provisional'}
    if families.keys() - codes:
        raise ValueError(families.keys() - codes)
    descriptors, owners = [], []
    for i, shape in enumerate(shapes):
        shape['families'] = families.get(shape['code'], [])
        for sample in shape['samples']:
            descriptors.append(descriptor(root / sample['image'].lstrip('/')))
            owners.append(i)
    vectors = np.stack(descriptors)
    # Display the query's first scan beside the closest available sample per candidate.
    first = np.unique(owners, return_index=True)[1]
    affinity = vectors[first] @ vectors.T
    scores = np.zeros((len(shapes),len(shapes)))
    np.maximum.at(scores, (np.arange(len(shapes))[:,None], np.array(owners)), affinity)
    # Prefer shared visual structure when silhouettes alone are ambiguous.
    tagged = np.array([[family in s['families'] for family in FAMILIES] for s in shapes], dtype=float)
    shared = tagged @ tagged.T
    sizes = tagged.sum(axis=1)
    scores += .42 * shared / np.maximum(1, sizes[:,None]+sizes-shared)
    offsets = np.r_[first, len(owners)]
    for i, shape in enumerate(shapes):
        order = np.argsort(-scores[i], kind='stable')
        candidates = [j for j in order if j != i and shapes[j]['status']=='provisional'][:10]
        shape['similar'] = [shapes[j]['id'] for j in candidates]
        shape['similarSamples'] = [int(np.argmax(affinity[i,offsets[j]:offsets[j+1]])) for j in candidates]
    labels = {key:dict(en=en, sk=sk) for key,(en,sk,_) in FAMILIES.items()}
    return dict(families=labels, symbols={s['code']:s['families'] for s in shapes if s['code'] in codes})
