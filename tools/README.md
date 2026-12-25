# Tranchedino v0.20

The public release is the supplied HCMP v1 package. Its manifest retains the source visibility value for compatibility. The public catalog is separate from signed-in workspace records. Never use the public installer for a private package.

Install Python 3.12 with Pillow and jsonschema 4.x. Run these commands at the repository root.

```
python tools/tranchedino.py validate path/to/tranchedino_hcmp_import_v1.zip
python tools/tranchedino.py install-public path/to/tranchedino_hcmp_import_v1.zip
python tools/tranchedino.py export new-output.zip
node tools/test-annotation-v1.mjs
```

The installer validates the trusted schemas, hierarchy, identifiers, page splits, counts, coordinates, sample links and pixel hashes before replacing the catalog. It backs up the old catalog under .hcmp-private and rejects conflicting release content. Keep a full repository snapshot before installing. The compatibility file library/legacy-references.json resolves old links and the existing letter examples. Public slugs use lowercase with underscores converted to hyphens and a tranchedino- prefix. pageId, code, sample IDs and the original JSON retain the source identifiers.

Use **Import and review** on the dataset page for a temporary preview. Select a PNG and its JSON together or the entire ZIP. Save each page before exporting. Use the private dataset's archival import for persistent account storage. The browser accepts the installed release and reviews of its existing records. It verifies immutable files against the published checksums. Structural changes and reassignment of source identities require a new version. Use the source ZIP export to retain the package layout. The generic workspace backup is a different format.
