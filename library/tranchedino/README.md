# HCMP import contract v1 — Tranchedino v0.20

This ZIP is a private import package containing 14 cropped page PNGs and their converted annotations. The files are AI-assisted preliminary proposals, not human-verified ground truth. Twelve pages form the primary pilot and two are supplementary (continuation, metadata-only). Import all 14 for review; do not treat them as independent physical keys. Physical-key IDs are unknown and intentionally null.

## Files
- dataset.json: collection metadata, pages, split assignments, paths and counts.
- images/<page_id>.png: original cropped page pixels, unchanged.
- annotations/<page_id>.json: HCMP annotation v1 for one page.
- symbol_library.json and symbols/<symbol_id>/*.png: 23 provisional classes / 44 labeled samples, referenced by existing element symbol IDs. These classes are scoped to this dataset initially. Unknown symbols have null IDs; do not create or merge classes for them.
- refined_crops/: original per-page crop archives referenced by crop_ref.
- schemas/: JSON Schema Draft 2020-12, for dataset, page and symbol library.
- splits.json: preserved experimental partitions.
- conversion_audit.json: verification results.

## Page model

Each page specifies schema_version hcmp.annotation.v1, page_id, dataset_id, dataset_version, image (relative path, dimensions, raw RGB SHA-256), metadata and separate arrays sections, entries, elements, mappings and symbol_occurrences. Each array's records retain the original stable ID, category (kind), bounding box and status. The source annotation metadata and ordering are preserved in provenance, allowing exact reconstruction of the pre-conversion JSON. local_key_groups are proposals within a page; they do not prove physical-key identity.

Coordinates are absolute integers [x_min, y_min, x_max, y_max], zero-based, half-open, on the cropped PNG. Width=x_max-x_min, height=y_max-y_min. Do not normalize these values in stored source data or modify image pixels. If existing HCMP internally uses normalized coordinates, convert for the UI and preserve exact pixel coordinates in exported JSON.

Section: section_type, semantic_group, reading_order, child_ids.
Entry: parent_id (section), entry_type (mapping, single, unfilled_plaintext_label), child_ids (elements). Keep all entry types.
Element: parent_id (entry), semantic_role, element_type, representation, transcription (Unicode string or null), symbol_id (string or null), review_flags, crop_ref and verification/provenance fields. Semantic role and element type are independent. Structured correspondence records are described in mappings with entry_id, plaintext_element_ids, ciphertext_alternatives (list of alternative lists of element IDs), mapping_type and status. Keep roles and relationships explicitly rather than inferring them from location. symbol_occurrences represent graphical-symbol instances with element_id, bbox, canonical_graphical_symbol_id or null and status. Preserve all optional/source fields and unknown values.
 
Import symbol_library.json first, then image/annotation pairs. Match references using source IDs, not generated database IDs. If internal IDs differ, keep a reversible mapping. Do not assign new identities to unresolved symbols. Load the collection privately, display page links and use the existing editor. Validate schemas, unique IDs, image dimensions, bbox bounds and references before committing. A second import of the same version should not duplicate pages, symbols or samples; reject conflicting IDs. Preserve existing permission checks for images, annotations and exports. Keep backup of existing libraries before replacing them. Do not clear existing data automatically during import. 

The contract does not claim compatibility with the current HCMP implementation: the importer must be implemented and an import/export cycle tested. Numerical confidence scores and ranked reading alternatives are absent in the source; do not invent them.

Provenance: the input archive's 14 page JSONs can be reconstructed as follows: take provenance.source_annotation_metadata; set objects to the combined sections/entries/elements indexed and ordered by provenance.source_object_order; set mappings and symbol_occurrences to their corresponding arrays. The image bytes and per-element original records have been retained.
