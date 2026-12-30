# Tranchedino v0.28

Four additional full leaves have supplementary annotations. The 18 leaves added in v0.26 and v0.27 now include the original paper margins. The earlier 22 images, existing splits, element IDs and transcriptions are preserved. Page provenance gives the full source crop for each restored or added leaf. Every entry and section uses the union of its children. The right and bottom coordinates are exclusive. Crops preserve the original pixels, including overlapping ink. Review faint strokes, abbreviations and crowded lines before using labels as ground truth. Visual classes describe appearance only. The adjusted_boxes in conversion_audit.json use v0.27 coordinates. Apply those changes first, then add offset_xy to both corners of every box on restored pages. The audit also lists sample moves and merged codes. The earlier releases remain available separately.

## Acknowledgements

*This research was supported by the Early Stage Grant of the Faculty of Electrical Engineering and Information Technology, Slovak University of Technology in Bratislava, under project No. 23-03-12-A.*

The Early Stage Grant 23-03-12-A supported the Tranchedino research and funded the purchase of the facsimile volume used for the scans.

Francesco Tranchedino, Diplomatische Geheimschriften (Codex Vindobonensis 2398, Graz, 1970).

On 22 December 2026, FEI STU approved public access to the dataset. This statement concerns faculty approval only.

## Research origins and authorship

The original idea of storing and managing historical cipher keys in a common system arose within VEGA 2/0054/24, “Digitalizácia, analýza, spracovanie a lúštenie historických šifrovaných dokumentov”.

Stanislav Marochok created HCMP for his doctoral research at UIM FEI STU in Bratislava as part of his work on VEGA 2/0054/24. Marochok independently designed and implemented the website and every step of its digitization process. He used his own software and resources to build HCMP and create the Tranchedino dataset. He used no VEGA project materials for either.

[UIM FEI STU project listing](https://uim.fei.stuba.sk/vyskum/)
