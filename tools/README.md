# Tranchedino v0.38

Select **Complete dataset** for the current HCMP v1 release. The original ZIP button and CLI export still provide v0.20. Earlier releases remain available at their original paths.

The [release record](../library/tranchedino/v038/conversion_audit.json) lists eight new full leaves, their source rectangles and every flagged element. The 68 earlier annotations retain their readings, mappings, boxes and symbol IDs. The 76-page collection contains 9,318 elements, 3,388 mappings and 1,457 provisional visual classes. The new leaves are unassigned to a pilot split. The new verso on spread 96 shares the existing group for spreads 96 and 97.

| Leaf | Folio | Pairs | Elements | Readings | Symbols | Flagged readings | All flagged elements |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| s096_L | 91v | 64 | 175 | 131 | 50 | 19 | 23 |
| s141_R | 137r | 35 | 73 | 71 | 2 | 18 | 20 |
| s150_L | 145v | 24 | 48 | 38 | 14 | 13 | 16 |
| s152_R | 148r | 21 | 43 | 43 | 1 | 13 | 13 |
| s162_R | 158r | 21 | 43 | 41 | 2 | 7 | 8 |
| s169_L | 164v | 17 | 34 | 31 | 5 | 19 | 21 |
| s171_R | 167r | 8 | 19 | 17 | 8 | 4 | 9 |
| s172_R | 168r | 21 | 43 | 40 | 7 | 13 | 13 |
| Total | | 211 | 478 | 412 | 89 | 106 | 123 |

The [source labels](tranchedino-038.txt) use a trailing `~` for tentative text. A sign such as `@540=pp` carries a class and a transcription. There are 23 such elements. Of 89 graphical occurrences, 40 reuse earlier classes and 49 belong to 47 [new classes](tranchedino-038-shapes.txt) with bilingual titles and [geometric traces](symbol-traces.txt). All readings and visual groupings are preliminary and await human review.

The [leaf definitions](tranchedino_038.py) contain the native bounds, RGB checksums, stroke guides and additional flags for ambiguous marks and readings. The detector estimates the paper tone near the binding on 137r and 148r. The archived crops keep the original RGB pixels. Two marginal crosses on 137r and two small rings between rows on 167r remain unpaired. The question mark within B?f on 158r stands for an obscured character. Inspect the element flags and page notes before using these data as ground truth.

## Tranchedino v0.37

The [review record](../library/tranchedino/v037/conversion_audit.json) covers all 68 leaves. We [tightened 58 boxes](tranchedino-037-bounds.tsv) on 37 leaves, recomputed their parent bounds and replaced the affected crops with the corresponding scan pixels. The [nine reassigned marks](tranchedino-037-symbols.tsv) distinguish rings, crossbars and stroke direction. The [new classes](tranchedino-037-review-shapes.txt) and [revised names](tranchedino-037-titles.txt) bring the total to 1,410 provisional classes. All readings and pairs are unchanged.

## Statistics and source locations

**Elements** counts a whole annotated box once. For example, “Re ferrando” contributes one element and two words. Counts use NFC normalization. The case and review filters apply to textual readings. A symbol with both a class and a transcription is listed by its transcription under **Elements** and by its class under **Symbols**. Lines supplied without a box can contribute words but have no scan position.

Expand a frequency row for document totals and links to the individual boxes. A multiplier on a box means that the same word, letter or sequence occurs more than once inside the reading. **Occurrences CSV** includes all matching source locations across all result pages. **Export CSV** gives the summary for each result.

The web fonts in `assets/fonts` are the Latin and extended Latin variable files from Fontsource, Source Sans 3 (6.0.2) and Source Serif 4 (6.0.3). The licenses are included with the fonts.

## Document tags

On a document, select a tag to open statistics for the matching records. **Edit tags** on the viewer changes personal tags for the current browser and profile. **Reset to document tags** restores the shared labels when saved. To change tags for the document itself, open the editor, add or remove labels in **Tags** and save the document. These tags follow the document's access settings. Tags on a copy belong to that copy.

## Tranchedino v0.36

The [release record](../library/tranchedino/v036/conversion_audit.json) adds four full leaves with 79 mapped pairs, four folio numbers and one separately recorded cancelled sign. All 163 new elements have a transcription, a visual class or both. The collection now contains 68 primary pages, 3,177 pairs, 8,840 elements and 1,401 provisional classes. The 64 earlier annotations are unchanged apart from their release number. The new leaves belong to the unassigned split.

| Page | Folio | Pairs | Elements | Readings | Marks | Tentative readings |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| s140_R | 136r | 21 | 43 | 43 | 0 | 10 |
| s160_R | 156r | 28 | 58 | 52 | 12 | 7 |
| s166_R | 162r | 12 | 25 | 25 | 0 | 4 |
| s167_R | 163r | 18 | 37 | 34 | 3 | 11 |

In [the source labels](tranchedino-036.txt), `~` marks a tentative reading. The form `@1699=xᵒ` keeps a visual assignment and a reading together. Six elements have both labels. The x forms on folio 156r preserve the positions of their smaller o components. The cancelled figure next to *Non* is indexed as SYM_1804 and excluded from the mapping. The replacement 70 is paired with *Non*. All readings and assignments are preliminary.

[Stroke guides](tranchedino_036.py) separate touching lines and include two faint stroke extensions. The crop archive stores the original RGB pixels inside each rectangle. The [new classes](tranchedino-036-shapes.txt) have bilingual names and [geometric traces](symbol-traces.txt). Nine occurrences reuse previous classes.

## Tranchedino v0.35

The [review record](../library/tranchedino/v035/conversion_audit.json) covers the 64 manuscript pages and the 2,757 previously indexed marks. The review changed 31 element boxes, revised five readings and consolidated five duplicate classes. Six previously unidentified signs received provisional assignments. The remaining unidentified sign is s087_R element 75. Other gaps in transcription, including missing text, are listed in [missing-readings.csv](../library/tranchedino/v035/missing-readings.csv).

A decorated letter can carry a literal transcription and a graphical class on one element. For example, the sign attached to *pertanto* on s125_R is transcribed as Dᵒ and indexed as SYM_1654. The geometry contains a D and a smaller o. This release adds graphical labels to 297 transcribed signs. The 3,054 occurrences include 3,053 samples across 1,395 provisional classes. The original scans, 3,098 mappings and split assignments are unchanged.

The [assignments](tranchedino-035-symbols.tsv), [bounds](tranchedino-035-bounds.tsv) and [readings](tranchedino-035-readings.tsv) use stable page and element identifiers. The [class list](tranchedino-035-review-shapes.txt), [revised names](tranchedino-035-titles.txt) and [traces](symbol-traces.txt) define the graphical records. A graphical component describes the visible ink and does not by itself establish a transcription.

## Library statistics and tags

Open **Libraries → Statistics**. Choose all accessible documents, a tag or individual records. Use **Manage tags** for the selection or the tag button in **By document** for one record. The public catalog gives the manuscript pages the `tranchedino` tag and generated letters the `examples` tag. Personal edits are stored in the browser separately for each signed-in account and for guests. A curator can explicitly publish a tag change for public catalog records through the existing library revision workflow. Private selections stay out of public URLs.

The browser reads annotation files with published corrections, supplied message readings and accessible workspace records. It counts only explicit text, ignoring arbitrary token IDs and inferred shape names. A word is a run of Unicode letters with attached combining marks. Text uses NFC normalization and defaults to lowercase. Letter n-grams overlap within a word. Word n-grams overlap within one reading or plaintext line. A class assignment and a written reading contribute to their respective inventories once each. Shares use the full selected category before filtering the table. The CSV contains the filtered rows across all result pages.

The overview separates plaintext, ciphertext, nulls and other elements. Structure covers all selected records independently of the text filter. Entry counts include standalone items. A mapped pair is one explicit mapping with any number of alternatives. For workspace keys, only pairs with both sides present count as mapped. Supplied plaintext lines contribute readings without adding annotation boxes. Averages divide aggregate counts by the relevant document, line or word count. A dash indicates a zero denominator. The overview CSV includes the layer breakdown and the structural totals for each document type.

Run `node tools/test-statistics.mjs` to check tag selection, Unicode handling, document boundaries, review overlays and the counts against the active release. The geometry, annotation, ink and task export tests also cover the dual labels.

## Earlier additions in v0.34

The collection now has 64 primary pages. The eight additions retain the full manuscript margins. The [release record](../library/tranchedino/v034/conversion_audit.json) lists their crop boundaries and new class IDs. Pages outside the 12-page pilot remain unassigned to a split.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Tentative readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s014_L | 9v | 5 | 63 | 41 | 132 | 83 | 49 | 9 |
| s017_L | 12v | 6 | 80 | 53 | 161 | 119 | 42 | 14 |
| s044_L | 39v | 5 | 67 | 44 | 164 | 71 | 93 | 8 |
| s069_R | 65r | 7 | 77 | 59 | 164 | 81 | 83 | 5 |
| s080_R | 76r | 6 | 72 | 53 | 153 | 87 | 66 | 5 |
| s115_L | 110v | 5 | 72 | 43 | 144 | 84 | 60 | 5 |
| s157_L | 152v | 4 | 38 | 24 | 107 | 60 | 46 | 4 |
| s157_R | 153r | 2 | 25 | 23 | 48 | 38 | 10 | 1 |
| Total | | 40 | 494 | 340 | 1,073 | 623 | 449 | 51 |

Of the new symbol samples, 261 join earlier classes and 188 belong to 172 new provisional classes. Each new class has English and Slovak names and a geometric trace. All 56 previous pages retain their annotations.

In [the source annotations](tranchedino-034.txt), a trailing `~` marks a tentative reading and `*` marks a modified letter or digit. On folio 152v the obscured mark next to the folio number has an element box and a review flag. A lone `~` records its unknown type. The x and y labels on this leaf have no visible counterparts. On 153r only the foliation and two alphabet rows are legible on the recto. The reversed writing visible through the paper is excluded.

## Symbol review in v0.33

The visual review covered all 2,308 occurrences on 56 primary pages. Of the 95 samples that moved, 52 came from 36 duplicate classes, 33 moved to other existing classes and 10 were separated into nine new classes. The v0.33 library contains 2,301 samples in 1,075 provisional classes. Seven earlier marks remain unidentified.

The [review record](../library/tranchedino/v033/conversion_audit.json) links old codes to surviving classes and gives the reason for each reassignment. For example, the arm of the ring on folio 6r, element 55, extends to the left. The sample moved from SYM_0007 to SYM_0008. Two crops on folio 111v now include previously clipped strokes. The original scans, 5,228 transcriptions and 2,758 mappings are unchanged.

Each row in [the review table](tranchedino-033-symbols.tsv) lists the element, original class, revised class and distinguishing visual feature. Former class URLs remain usable. The groupings describe visual form only and remain subject to expert review.

## Earlier additions in v0.32

All 56 pages are primary. The three new full leaves retain the manuscript margins. Their [release record](../library/tranchedino/v032/conversion_audit.json) lists the source bounds and new class IDs. Pages outside the 12-page pilot remain unassigned to a split.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Flagged readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s052_R | 48r | 6 | 77 | 71 | 198 | 151 | 47 | 11 |
| s071_L | 66v | 7 | 77 | 57 | 161 | 89 | 72 | 9 |
| s128_R | 124r | 6 | 83 | 63 | 173 | 122 | 51 | 15 |

In `tranchedino-032.txt`, `~` marks a tentative reading and `*` marks a modified letter or digit. Of the 170 symbol samples, 106 join earlier classes and 64 belong to 62 new provisional classes. Each new class has English and Slovak names and a geometric trace. All 53 previous pages retain their annotations.

## Earlier changes in v0.31

All 53 manuscript pages belong to the primary collection. The [release record](../library/tranchedino/v031/conversion_audit.json) lists the 41 reclassified pages. The original 12 pilot pages keep their training, validation and test assignments. The remaining pages use `split: "unassigned"` in the current export. The [split manifest](../library/tranchedino/v031/splits.json) preserves the pilot folds and spread groups. The versioned schemas accept the new split while the archived ZIPs retain their original schemas.

The page role describes the contents of the scan independently of its split. For example, s121_R has a table of 22 pairs and s159_R has a cross-reference. All images, readings, bounding boxes, symbol links and review flags are unchanged from v0.30.

## Earlier additions in v0.30

The three scans include the full manuscript margins. The [release record](../library/tranchedino/v030/conversion_audit.json) lists their native source bounds and changes to previously published annotations. The first 50 images are unchanged.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Flagged readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s010_R | 6r | 3 | 49 | 23 | 114 | 74 | 40 | 1 |
| s116_L | 111v | 7 | 73 | 53 | 153 | 100 | 53 | 12 |
| s142_L | 137v | 6 | 78 | 57 | 179 | 124 | 55 | 15 |

In `tranchedino-030.txt`, a trailing `~` marks a tentative reading and `*` marks a modified letter or digit. The 148 symbol samples include 93 assigned to earlier classes and 55 assigned new provisional classes. Each new class has a bilingual description and a geometric trace. All visual groupings are provisional.

The review of earlier pages adds 27 readings, changes four and adjusts five boxes. All 31 readings in `tranchedino-030-readings.tsv` require expert review. The previous readings remain available in the audit. Nine sample assignments changed. Three former class URLs now point to their merged records, and three classes distinguish forms previously grouped together.

## Earlier additions in v0.29

The six supplementary pages retain the full manuscript margins. All 50 scans match their recorded regions in the rotated source spreads. The [release record](../library/tranchedino/v029/conversion_audit.json) lists the earlier 44 regions under `reviewed_source_bounds` and the six additions under `crop_bounds`.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Flagged readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s015_L | 10v | 6 | 56 | 33 | 116 | 78 | 38 | 15 |
| s016_L | 11v | 6 | 64 | 46 | 137 | 78 | 59 | 18 |
| s029_R | 25r | 5 | 62 | 51 | 138 | 80 | 58 | 13 |
| s030_L | 25v | 6 | 66 | 46 | 136 | 56 | 80 | 4 |
| s099_R | 95r | 4 | 59 | 43 | 130 | 77 | 53 | 18 |
| s155_L | 150v | 5 | 57 | 41 | 124 | 101 | 23 | 17 |
| Total | | 32 | 364 | 260 | 781 | 470 | 311 | 85 |

In `tranchedino-029.txt`, 47 tentative readings end in `~` and 38 modified letters or digits end in `*`. A number prefixed with `@` identifies a provisional graphical class. Each page has an annotation JSON, a full PNG, a thumbnail and an archive of native element crops. The class labels and geometric traces are visual interpretations pending expert review.

The visual review of earlier pages changed 16 boxes, moved 52 samples and withdrew six uncertain matches. A dash in `tranchedino-029-symbols.tsv` keeps the sample in an individual unidentified record. Five former class links resolve to the merged classes. The review introduced 21 classes for distinct forms in older pages. A further 118 classes describe new forms on the six additions.

Apply `tranchedino-029-bounds.tsv` in v0.28 coordinates before translating the annotations. Four scans gained 12 pixels along the top. On s159_R the crop ends above the printed caption. Only those five images use `images/v029/`. The page offsets appear in `adjusted_pages`. Native bounds, pixel checksums and polygons separating adjacent strokes are in `tranchedino_029.py`.

## Earlier additions in v0.28

The four new supplementary scans and the 18 restored scans show the full facsimile leaf, including its blank margins. The previous 22 scans and all existing page splits, element IDs and transcriptions are preserved. The [release record](../library/tranchedino/v028/conversion_audit.json) lists source bounds, translations, reviewed boxes, symbol moves and former class IDs.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Flagged readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s046_L | 41v | 6 | 70 | 51 | 132 | 71 | 61 | 15 |
| s073_R | 69r | 6 | 62 | 47 | 139 | 75 | 64 | 22 |
| s074_R | 70r | 6 | 80 | 55 | 161 | 123 | 38 | 29 |
| s075_L | 70v | 6 | 53 | 35 | 126 | 122 | 4 | 13 |
| Total |  | 24 | 265 | 188 | 558 | 391 | 167 | 79 |

The document, entry and element coordinates use native half-open pixel bounds. The two tables `tranchedino-028-bounds.tsv` and `tranchedino-028-symbols.tsv` record visual corrections to the v0.27 data by element ID. Apply the corrected native boxes in the former page coordinates first. Add the page offset to both corners of every box, then recompute the unions for entries, sections and local groups. Restored scans live under `images/v028/` so that older annotation files still match their original PNGs.

`tranchedino_028.py` records the source coordinates, native pixel hashes and selection polygons. In `tranchedino-028.txt`, a trailing `~` flags a tentative reading and `*` flags a modified character. Original ink can overlap other strokes in the rectangular samples. All visual matches are provisional. The two v0.28 shape lists describe classes introduced during review and on the additional pages. Their drawings are in `symbol-traces.txt`.

## Earlier additions in v0.27

The ten new pages are supplementary. The previous 30 annotations, scans and split assignments are unchanged. Of the 375 new samples, 285 match existing visual classes and 90 are in 83 new provisional classes. The [release record](../library/tranchedino/v027/conversion_audit.json) lists the new codes and bounds in the rotated source spreads.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Flagged readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s055_R | 51r | 7 | 94 | 71 | 193 | 174 | 19 | 14 |
| s072_R | 68r | 4 | 47 | 42 | 89 | 77 | 12 | 8 |
| s076_R | 72r | 5 | 60 | 44 | 126 | 86 | 40 | 13 |
| s078_L | 73v | 6 | 74 | 63 | 162 | 126 | 36 | 27 |
| s090_R | 86r | 5 | 52 | 36 | 117 | 68 | 49 | 12 |
| s101_R | 97r | 6 | 60 | 55 | 147 | 116 | 31 | 12 |
| s110_R | 106r | 6 | 65 | 50 | 120 | 66 | 54 | 16 |
| s114_R | 110r | 5 | 73 | 52 | 152 | 109 | 43 | 12 |
| s125_R | 121r | 6 | 74 | 59 | 138 | 103 | 35 | 20 |
| s126_L | 121v | 6 | 90 | 68 | 185 | 129 | 56 | 44 |
| Total |  | 56 | 689 | 540 | 1,429 | 1,054 | 375 | 178 |

The transcription file `tranchedino-027.txt` flags 72 uncertain readings with a trailing `~` and 106 embellished letters or digits with a trailing `*`. Inspect these on the original scans. Strokes from adjacent rows sometimes overlap. An isolated cross in the right margin of folio 86r is recorded separately from the entries.

The page bounds, RGB checksums and polygons used to separate adjacent marks are in `tranchedino_027.py`. The English and Slovak names in `tranchedino-027-shapes.txt` correspond to the drawings in `symbol-traces.txt`. The builder replays supplements in order and verifies each previous version against its archived annotations.

## Earlier additions in v0.26

The eight additions are supplementary. The previous 22 scans, split assignments, annotations and element IDs are unchanged. Each crop includes the heading, folio number and any marginal notes. Folio 89v has two separate groups on the same scan. The [release record](../library/tranchedino/v026/conversion_audit.json) lists the crop coordinates and 62 new visual classes.

| Page | Folio | Sections | Entries | Mappings | Elements | Readings | Symbol samples | Flagged readings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| s036_R | 32r | 6 | 77 | 58 | 135 | 111 | 23 | 32 |
| s053_L | 48v | 6 | 65 | 50 | 136 | 100 | 36 | 7 |
| s056_L | 51v | 5 | 74 | 50 | 151 | 124 | 27 | 9 |
| s057_L | 52v | 6 | 72 | 49 | 166 | 132 | 34 | 19 |
| s094_L | 89v | 5 | 60 | 41 | 102 | 76 | 26 | 8 |
| s100_R | 96r | 4 | 61 | 55 | 121 | 89 | 32 | 27 |
| s102_L | 97v | 8 | 72 | 55 | 131 | 85 | 46 | 11 |
| s124_L | 119v | 7 | 68 | 56 | 129 | 109 | 20 | 13 |
| Total | | 47 | 549 | 414 | 1,071 | 826 | 244 | 126 |

`tranchedino_026.py` records native scan bounds after the quarter turn, RGB checksums and polygons that separate nearby strokes. `tranchedino-026.txt` uses coordinates at half the native size, relative to each crop. A trailing `~` flags a tentative reading (77 cases), and a trailing `*` flags an embellished letter or digit (49 cases). The `?` on folio 32r marks an unread stroke after “Amico”. See the [review list](../library/tranchedino/v026/missing-readings.csv) for all elements without a reading or a symbol ID. `tranchedino-026-shapes.txt` lists English and Slovak names for new shapes.

Run `python tools/tranchedino.py rebuild-symbols` to validate the earlier releases, apply the review and regenerate the crops, annotations, catalog, compositions and static pages.

## Earlier review in v0.25

The visual review assigns 892 samples to 608 provisional classes. One mark on s087_R remains unidentified. The 1,800 text readings include 99 additions, 62 of which carry a `reading_review` flag. The [change log](../library/tranchedino/v025/conversion_audit.json) records the affected symbol assignments and old codes. The [review list](../library/tranchedino/v025/missing-readings.csv) links to elements that still lack both a transcription and a symbol ID.

The review inputs use a page ID and four-digit element number such as `s086_L:0106`.

- `tranchedino-025-symbols.tsv` lists the target code, sample references and English and Slovak names. A dash retains the prior name. An empty sample list changes the name only. Retired codes link to the class of their first sample. The samples from SYM_0523 split between SYM_0753 and SYM_0815.
- `tranchedino-025-regions.tsv` gives native pixel windows and optional selection polygons for crowded or faint marks. `tranchedino_bounds.py` measures visible ink with no added margin. Right and bottom coordinates are exclusive. Entries, sections and local groups take the exact union of their children.
- `tranchedino-025-readings.tsv` gives the literal reading and either `preliminary` or `review`. Inspect flagged readings and overlapping strokes on the scans before treating them as training labels.

## Earlier full leaves in v0.23 and v0.24

The 14 earlier pages retained their split assignments. The five new full facsimile leaves and the three from v0.23 are supplementary pending human review. See `library/tranchedino/v024/` for the previous release index, annotations, split manifest and review list.

| Page | Folio | Elements | Readings | Assigned glyphs | Unassigned glyphs |
|---|---|---:|---:|---:|---:|
| s084_L | 79v | 109 | 56 | 28 | 13 |
| s085_L | 80v | 146 | 94 | 25 | 15 |
| s086_L | 81v | 148 | 84 | 30 | 18 |
| s086_R | 82r | 115 | 71 | 14 | 21 |
| s087_R | 83r | 175 | 123 | 27 | 18 |
| s088_L | 83v | 173 | 106 | 36 | 10 |
| s088_R | 84r | 107 | 58 | 26 | 8 |
| s091_L | 86v | 106 | 63 | 21 | 7 |

On these eight leaves, readable letters and digits remain text wherever they appear. The five added in v0.24 have 45 text crops without a confident reading and 11 marks of uncertain type. The entire release contains 1,701 readings and 774 assigned samples in 535 provisional visual classes. Inspect the flags and source scans before using these as training labels. Some tightly spaced entries have overlapping strokes.

## Reproducing the new leaves

`tools/tranchedino_batch.py` records the SHA-256 digest of the supplied PDF, orientation, full-resolution bounds and SHA-256 digests of the cropped RGB pixel arrays. The repository includes the resulting PNGs. To reproduce them from the byte-identical PDF in an empty directory containing an `images` subdirectory, use `tools.tranchedino_batch.extract(pdf_path, directory)` with pathlib paths. This extraction uses the original JPEG streams and a quarter turn with no resampling. Only the WebP thumbnails are reduced.

`tools/tranchedino-023.txt` and `tools/tranchedino-024.txt` contain manual regions and labels. The page and section markers are ! and #. A row is an entry. Each item gives the text and half-open rectangle in the half-size reference view specified by PAGES. Underscores indicate spaces, + marks a section heading, and * flags an embellished reading. ? is unread text, ~ an unresolved type, @? an unresolved glyph and @ followed by a number a visually assigned glyph ID. The bilingual names of new classes are in `tools/tranchedino-023-shapes.txt` and `tools/tranchedino-024-shapes.txt`.

For the eight full leaves, `tools/ink_bounds.py` measures connected ink in the native grayscale scan inside each reference region. Local paper and stroke intensities set the thresholds. For crowded lines, `tools/tranchedino_guides.py` selects which strokes determine the extent. Each coordinate uses the first or last detected ink pixel with no extra margin. The right and bottom coordinates are exclusive. Parents use the union of their children. Every rectangular crop retains all original RGB pixels, including any overlapping handwriting. The method is an estimate on faint, textured paper. Review flagged cases before using them as ground truth.

Run `python tools/tranchedino.py rebuild-symbols` with Python 3.12, NumPy, Pillow, opencv-python and jsonschema. Then run `python tools/test_ink_bounds.py`, `python tools/version-assets.py`, `node tools/test-annotation-v1.mjs`, `node tools/test-task-export.mjs` and `node tools/test-document-credits.mjs`. The builder verifies the original v0.22 annotations before writing the new release.

## Symbol composition

The English and Slovak symbol pages use a provisional graphical model of the first reference sample. All eight counts, part attributes and pair relationships are stored under `composition` in the downloadable public catalog and in the legacy reference records. The versioned manuscript annotation packages remain unchanged. The diagram is a normalized interpretation of a sample. Handwriting, small marks and the distinction between an oval and a returning stroke need human review.

Letter and digit components use one case-sensitive Unicode letter or one ASCII digit. The first point gives the centre, the second the positive half-width and half-height. Each occurrence has a separate ID. Repeated values in search require at least that many occurrences. Add relationship filters to constrain position. A character is a visual component and carries no transcription.

The trace tokens `a:6211` and `7:4811` illustrate the two character types. For a drawing saved in the editor a trace row may instead contain the JSON array of parts to preserve fractional coordinates and control points. Earlier interpretations of SYM_0821, SYM_0822, SYM_0824 and SYM_0826 are preserved in [the reference archive](../library/composition-history-v1.json).

The inline editor exports JSON. It also accepts a matching symbol from a catalog or the `symbols/compositions.json` included in symbol and complete task exports. It recalculates statistics and relationships before saving. The [composition schema](../schemas/composition.schema.json) accepts both graph versions. New catalog edits store ordered parts in the existing JSONB manifest. The [additional database check](../supabase/migrations/20261228000000_symbol_components.sql) validates version 2 component lists on writes.

Apply [workspace controls](../supabase/migrations/20261228000001_workspace_controls.sql) after the component check and before publishing the updated site. It permits owner deletion under the existing row policy, exposes the signed-in user's symbols through `hcmp_my_symbols()`, and accepts curves with 4–16 control points. Run `node tools/test-workspace-page.mjs` to check the shared hierarchy and transcription view.

The stable catalog ID starts each row of `tools/symbol-traces.txt`. Coordinates use a small square grid with positive y down. Each digit pair gives x and y. Four digits specify the ends of a line. A prefix of `p` joins successive points with lines, `d` marks a point, `a` gives a quadratic arc and `c` a Bézier curve with 4–16 control points. The prefixes `r` and `l` specify the centre and the two radii of a ring (including older narrow ovals). Add a row when publishing a new catalog entry. Run `python tools/symbol_composition.py` with Node.js available and check `node tools/test-geometry.mjs`. The catalog rebuild also regenerates these graphs.

Each pair has a direction from source to target. Search handles reversed relationships, so a dot inside a ring can also be found by looking for a ring containing a dot. The angular relation of two lines uses their acute angle. A gap of at most 0.48 grid units counts as contact. Relative sizes within a factor of 1.22 are similar. The drawing tool estimates paths from pen strokes after clearing or erasing. One stroke per part works best. Search combines the overlap of the eight counts with overlap of typed relationships and orientations. Scores rank suggestions for visual review. Searching never changes an assignment.

Anyone can search the library by drawing. Creating and saving sample drawings requires sign-in. Saved drawings still use the browser's local drawing collection and ZIP backup. The document importer displays the complete editor and archival schemas directly from the same JSON files as the download links.

## Attribution and document metadata

The idea of storing historical cipher keys in a common management system originated in [VEGA 2/0054/24](https://uim.fei.stuba.sk/vyskum/). Stanislav Marochok built HCMP for his doctoral research at UIM FEI STU. He independently designed and implemented every step of digitization and used his own software and resources to build HCMP and the Tranchedino dataset. He used no VEGA project materials for either.

The acquisition project for all 50 Tranchedino pages is 23-03-12-A. The public copy and export metadata are defined in `tools/research_credits.py`. Release v0.22 added project metadata and acknowledgements to v0.21 without changing its annotations or splits. The complete package includes the credit in its README. Every task ZIP includes page credits in the manifest.

Account documents use the existing moderated notes field to persist optional credits. The editor separates it into notes, acquisition project and acknowledgements and displays the remaining character budget. Archival and editor JSON use `metadata.acquisition_project` and `metadata.acknowledgements`.

## Acknowledgements

*This research was supported by the Early Stage Grant of the Faculty of Electrical Engineering and Information Technology, Slovak University of Technology in Bratislava, under project No. 23-03-12-A.*

## Independent symbol drawings

Use **Draw samples** on a symbol or in the library. Press Enter on the pad to save a sample and start the next one. Select a saved drawing to edit it on the page. The sample belongs to the selected symbol even when it has no source document. The original scan thumbnails are references.

Each signed-in account has its own IndexedDB collection in this browser profile. Open a symbol to edit a sample or delete it. Editing keeps the same sample ID. Earlier browser collections have no owner field and remain separate. Use **Export all drawings** for a backup and **Restore ZIP** on another device. A symbol detail page also offers a ZIP of that symbol alone. Restoration skips previously imported IDs. The ZIP contains cropped PNG files under `drawings/<code>/` and an `hcmp.drawings.v1` manifest at `symbols/labels.json`. Each item has a unique ID, symbol ID, code in `label`, name, path, pixel dimensions, creation time, `source: "hand_drawn"` and `document_id: null`. These drawings are separate from the published dataset and its evaluation splits.

## Editing library records

Sign in and choose **Edit a copy** on a Tranchedino page. Saving opens a new private dataset with the scan and the edited HCMP layer. For new scans, use **Upload document** in the document library, then add the saved document from the dataset editor. Select a symbol field to search by code, name or drawing. A choice applies only after you select the thumbnail.

The library administrator can use **Edit original** on a catalog document. On a Tranchedino symbol page, **Edit shapes** recalculates relationships as strokes move. **Remove sample** clears the assignment on the source element while preserving its box and the original scan.

Public corrections use the existing archive snapshot and publication functions. The website reads the latest published revision with the curator's marker in the database-validated asset list. The archive trigger restricts each asset path to the authenticated owner's UUID. Keep this check and the dataset owner policies in place. The library editor has no access to other accounts' private datasets. Released files and their checksums stay unchanged.

## Import and task exports

The document library accepts a scan followed by editor JSON, COCO, or a single HCMP v1 key page. Download the editor schema and examples from the upload form. Editor coordinates are normalized XYWH. The importer converts HCMP pixel boxes and sends only the workspace representation to the document editor. Imported symbol codes are discarded and the scan crops are compared with library samples. Check the linked symbols and any unresolved boxes before saving.

Use **Import pages** in your dataset for original PNG and HCMP v1 pairs. New page IDs are checked against the page schema, hierarchy, dimensions and RGB hash. Existing release pages retain the stricter review checks. Use **Restore an HCMP dataset ZIP** in an empty collection for a workspace backup.

The task selector produces one ZIP with `manifest.json`, source IDs, dataset version, split and skipped records. YOLO uses `data.yaml`, split lists and one label file per scan. COCO has a JSON file per split. Classification, HTR and symbol identification each have a separate `labels.json` pointing to shared PNG crops. Unidentified symbol labels are null. Multiple candidate transcriptions retain the alternatives. Complete exports also include the original release files or a restorable collection snapshot including linked documents accessible to the exporting user. Run `node tools/test-task-export.mjs` to check conversions and task labels.

## Public symbol index

Run `python tools/tranchedino.py rebuild-symbols` to rebuild the public catalog from the installed release. Run `python tools/version-assets.py` after site changes, then `node tools/test-annotation-v1.mjs`. The rebuild backs up the previous catalog in .hcmp-private and checks the release, source labels, crop hashes and page links.

The public index covers every annotated symbol occurrence. The bilingual visual identifications live in `tools/tranchedino-shapes.tsv`. Each sample reference gives the source page and element number, e.g. `s052_L:0097`. Review the original ink, including orientation, loops, dots and crossings, before adding a sample to a group. Keep existing group codes stable. A distinctive shape may have one sample. Omitted occurrences appear individually as unidentified with a page reference. All groups are provisional and describe handwriting only.

The public catalog records the source document, element, box and original ID for each crop. The v0.38 annotations, viewer, task exports and `library/catalog.json` share the same codes. Existing links to formerly unidentified symbols resolve to the corresponding shape.

## Source release

The public release is the supplied HCMP v1 package. Its manifest retains the source visibility value for compatibility. The public catalog is separate from signed-in workspace records. Never use the public installer for a private package.

Install Python 3.12 with Pillow and jsonschema 4.x. Run these commands at the repository root.

```
python tools/tranchedino.py validate path/to/tranchedino_hcmp_import_v1.zip
python tools/tranchedino.py install-public path/to/tranchedino_hcmp_import_v1.zip
python tools/tranchedino.py export new-output.zip
node tools/test-annotation-v1.mjs
```

The installer validates the trusted schemas, hierarchy, identifiers, page splits, counts, coordinates, sample links and pixel hashes before replacing the catalog. It backs up the old catalog under .hcmp-private and rejects conflicting release content. Keep a full repository snapshot before installing. The compatibility file library/legacy-references.json resolves old links and the existing letter examples. Public slugs use lowercase with underscores converted to hyphens and a tranchedino- prefix. pageId, code, sample IDs and the original JSON retain the source identifiers.

Use **Import and review** on the public dataset page for a temporary preview. Select a PNG and its JSON together or the entire ZIP. Sign in to edit and save a page before exporting. The public preview accepts the installed release and reviews of its existing records. It verifies immutable files against the published checksums. Structural changes and reassignment of source identities require a new version. Use the source ZIP export to retain the package layout. Use a private dataset to store new archival pages and workspace backups.
