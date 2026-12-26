# Tranchedino v0.22

The active dataset uses HCMP v1. The v0.20 and v0.21 files are retained unchanged. Run `python tools/tranchedino.py rebuild-symbols` to validate the original, apply the visual labels and readings, check every crop and build the derived release. Only changed release files are stored under `library/tranchedino/v022/`. The exporter assembles the ZIP using the versioned file index, shared scans and crop archives. All 14 pages retain their original train, validation, test and supplementary assignments.

This release contains 567 symbol samples in 432 provisional shapes. The visual pass covers all 280 original symbol occurrences plus 287 other elements. The 1,046 transcriptions include 40 new readings from `tools/tranchedino-readings.tsv`. Superscripts and overlines indicate visible abbreviation marks. `missing-readings.csv` lists the 95 remaining blanks with crop paths, coordinates and document links. These labels await human verification. Some crops touch adjacent strokes or clip a mark. Use review flags and inspect the source before treating a sample as a reference. Many shapes have only one sample, so check training coverage before evaluating a classifier.

Run `node tools/test-task-export.mjs` and `node tools/test-annotation-v1.mjs` after rebuilding. The original CLI export and original ZIP button continue to export v0.20. Select Complete dataset for v0.22.

## Attribution and document metadata

The idea of storing historical cipher keys in a common management system originated in [VEGA 2/0054/24](https://uim.fei.stuba.sk/vyskum/). Stanislav Marochok built HCMP for his doctoral research at UIM FEI STU. He independently designed and implemented every step of digitization and used his own software and resources to build HCMP and the Tranchedino dataset. He used no VEGA project materials for either.

The acquisition project for all 14 Tranchedino pages is 23-03-12-A. The public copy and export metadata are defined in `tools/research_credits.py`. The current release adds project metadata and acknowledgements to v0.21 without changing its annotations or splits. The complete package includes the credit in its README. Every task ZIP includes page credits in the manifest.

Account documents use the existing moderated notes field to persist optional credits. The editor separates it into notes, acquisition project and acknowledgements and displays the remaining character budget. Archival and editor JSON use `metadata.acquisition_project` and `metadata.acknowledgements`.

## Acknowledgements

*This research was supported by the Early Stage Grant of the Faculty of Electrical Engineering and Information Technology, Slovak University of Technology in Bratislava, under project No. 23-03-12-A.*

## Independent symbol drawings

Use **Draw samples** on a symbol or in the library. Press Enter on the pad to save a sample and start the next one. Numbers in the symbol picker show personal counts. The sample belongs to the selected symbol even when it has no source document. The original scan thumbnails are references.

The browser stores these images in IndexedDB for the site, shared across sessions in that browser profile. Use **Export all drawings** for a backup and **Restore ZIP** on another device. A symbol detail page also offers a ZIP of that symbol alone. Restoration skips previously imported IDs. The ZIP contains cropped PNG files under `drawings/<code>/` and an `hcmp.drawings.v1` manifest at `symbols/labels.json`. Each item has a unique ID, symbol ID, code in `label`, name, path, pixel dimensions, creation time, `source: "hand_drawn"` and `document_id: null`. These drawings are separate from the published dataset and its evaluation splits.

## Import and task exports

The document library accepts a scan followed by editor JSON, COCO, or a single HCMP v1 key page. Download the editor schema and examples from the upload form. Editor coordinates are normalized XYWH. The importer converts HCMP pixel boxes and sends only the workspace representation to the document editor. Imported symbol codes are discarded and the scan crops are compared with library samples. Check the linked symbols and any unresolved boxes before saving.

Use **Import pages** in your dataset for original PNG and HCMP v1 pairs. New page IDs are checked against the page schema, hierarchy, dimensions and RGB hash. Existing release pages retain the stricter review checks. Use **Restore an HCMP dataset ZIP** in an empty collection for a workspace backup.

The task selector produces one ZIP with `manifest.json`, source IDs, dataset version, split and skipped records. YOLO uses `data.yaml`, split lists and one label file per scan. COCO has a JSON file per split. Classification, HTR and symbol identification each have a separate `labels.json` pointing to shared PNG crops. Unidentified symbol labels are null. Multiple candidate transcriptions retain the alternatives. Complete exports also include the original release files or a restorable collection snapshot including linked documents accessible to the exporting user. Run `node tools/test-task-export.mjs` to check conversions and task labels.

## Public symbol index

Run `python tools/tranchedino.py rebuild-symbols` to rebuild the public catalog from the installed release. Run `python tools/version-assets.py` after site changes, then `node tools/test-annotation-v1.mjs`. The rebuild backs up the previous catalog in .hcmp-private and checks the release, source labels, crop hashes and page links.

The public index covers every annotated symbol occurrence. The bilingual visual identifications live in `tools/tranchedino-shapes.tsv`. Each sample reference gives the source page and element number, e.g. `s052_L:0097`. Review the original ink, including orientation, loops, dots and crossings, before adding a sample to a group. Keep existing group codes stable. A distinctive shape may have one sample. Omitted occurrences appear individually as unidentified with a page reference. All groups are provisional and describe handwriting only.

The public catalog records the source document, element, box and original ID for each crop. The v0.22 annotations, viewer, task exports and `library/catalog.json` share the same codes. Existing links to formerly unidentified symbols resolve to the corresponding shape.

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

Use **Import and review** on the public dataset page for a temporary preview. Select a PNG and its JSON together or the entire ZIP. Save each page before exporting. The public preview accepts the installed release and reviews of its existing records. It verifies immutable files against the published checksums. Structural changes and reassignment of source identities require a new version. Use the source ZIP export to retain the package layout. Use a private dataset to store new archival pages and workspace backups.
