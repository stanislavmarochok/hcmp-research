# Tranchedino v0.20

## Import and task exports

The document library accepts a scan followed by editor JSON, COCO, or a single HCMP v1 key page. Download the editor schema and examples from the upload form. Editor coordinates are normalized XYWH. The importer converts HCMP pixel boxes and sends only the workspace representation to the document editor. Imported symbol codes are discarded and the scan crops are compared with library samples. Check the linked symbols and any unresolved boxes before saving.

Use **Import pages** in your dataset for original PNG and HCMP v1 pairs. New page IDs are checked against the page schema, hierarchy, dimensions and RGB hash. Existing release pages retain the stricter review checks. Use **Restore an HCMP dataset ZIP** in an empty collection for a workspace backup.

The task selector produces one ZIP with `manifest.json`, source IDs, dataset version, split and skipped records. YOLO uses `data.yaml`, split lists and one label file per scan. COCO has a JSON file per split. Classification, HTR and symbol identification each have a separate `labels.json` pointing to shared PNG crops. Unidentified symbol labels are null. Multiple candidate transcriptions retain the alternatives. Complete exports also include the original release files or a restorable collection snapshot including linked documents accessible to the exporting user. Run `node tools/test-task-export.mjs` to check conversions and task labels.

## Public symbol index

Run `python tools/tranchedino.py rebuild-symbols` to rebuild the public catalog from the installed release. Run `python tools/version-assets.py` after site changes, then `node tools/test-annotation-v1.mjs`. The rebuild backs up the previous catalog in .hcmp-private and checks the release, source labels, crop hashes and page links.

The public index covers every annotated symbol occurrence. The bilingual visual identifications live in `tools/tranchedino-shapes.tsv`. Each sample reference gives the source page and element number, e.g. `s052_L:0097`. Review the original ink, including orientation, loops, dots and crossings, before adding a sample to a group. Keep existing group codes stable. A distinctive shape may have one sample. Omitted occurrences appear individually as unidentified with a page reference. All groups are provisional and describe handwriting only.

The public catalog records the source document, element, box and original ID for each crop. The source ZIP, JSON and review exports retain the original v0.20 assignments. The derived labels are visible in the public viewer and available in `library/catalog.json`.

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
