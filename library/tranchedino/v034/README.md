# Tranchedino v0.34

All 64 manuscript pages belong to the primary collection. The 52 pages outside the original pilot use the unassigned split. The eight training pages, two validation pages, two test pages and all cross-validation folds retain their original assignments. The visual page role records what appears on each leaf. For example, s121_R contains a table of 22 pairs and s159_R contains a cross-reference.

This release adds eight full leaves from merged_ordered.pdf, covering folios 9v, 12v, 39v, 65r, 76r, 110v, 152v and 153r. It preserves the v0.33 symbol review. The last two leaves share a source spread. On 152v the x and y labels have no visible counterparts. See conversion_audit.json for the crop boundaries and added classes.

Every entry and section uses the union of its children. The right and bottom coordinates are exclusive. Crops preserve the original pixels, including overlapping ink. Review faint strokes, abbreviations and crowded lines before using labels as ground truth. Visual classes describe appearance only. The earlier releases remain available separately.

## Acknowledgements

*This research was supported by the Early Stage Grant of the Faculty of Electrical Engineering and Information Technology, Slovak University of Technology in Bratislava, under project No. 23-03-12-A.*

The Early Stage Grant 23-03-12-A supported the Tranchedino research and funded the purchase of the facsimile volume used for the scans.

Francesco Tranchedino, Diplomatische Geheimschriften (Codex Vindobonensis 2398, Graz, 1970).

On 22 December 2026, FEI STU approved public access to the dataset. This statement concerns faculty approval only.

## Research origins and authorship

The original idea of storing and managing historical cipher keys in a common system arose within VEGA 2/0054/24, “Digitalizácia, analýza, spracovanie a lúštenie historických šifrovaných dokumentov”.

Stanislav Marochok created HCMP for his doctoral research at UIM FEI STU in Bratislava as part of his work on VEGA 2/0054/24. Marochok independently designed and implemented the website and every step of its digitization process. He used his own software and resources to build HCMP and create the Tranchedino dataset. He used no VEGA project materials for either.

[UIM FEI STU project listing](https://uim.fei.stuba.sk/vyskum/)
