"""Public attribution and funding copy for the site and Tranchedino release."""
import json
from pathlib import Path

PROJECT = "23-03-12-A"
VEGA = "VEGA 2/0054/24"
LISTING = "https://uim.fei.stuba.sk/vyskum/"
SOURCE = "Francesco Tranchedino, Diplomatische Geheimschriften (Codex Vindobonensis 2398, Graz, 1970)"
ACK = ("This research was supported by the Early Stage Grant of the Faculty of Electrical "
       "Engineering and Information Technology, Slovak University of Technology in Bratislava, "
       "under project No. 23-03-12-A.")

COPY = {
    "en": {
        "title": "Research origins and authorship",
        "link": "Origins · VEGA 2/0054/24",
        "origins": "The original idea of storing and managing historical cipher keys in a common system arose within VEGA 2/0054/24, “Digitalizácia, analýza, spracovanie a lúštenie historických šifrovaných dokumentov”.",
        "independence": "Stanislav Marochok created HCMP for his doctoral research at UIM FEI STU in Bratislava as part of his work on VEGA 2/0054/24.",
        "contributions": "Marochok independently designed and implemented the website and every step of its digitization process. He used his own software and resources to build HCMP and create the Tranchedino dataset. He used no VEGA project materials for either.",
        "funding": "The Early Stage Grant 23-03-12-A supported the Tranchedino research and funded the purchase of the facsimile volume used for the scans.",
        "permission": "On 22 December 2026, FEI STU approved public access to the dataset. This statement concerns faculty approval only.",
        "sources": ["HCPortal", "HCPortal design diagram", "HCPortal Nomenclator module diagram", "VEGA 2/0054/24 and 23-03-12-A at UIM FEI STU"],
        "credits": "Publications and student contributions",
        "digitizer": "Stanislav Marochok designed and implemented each stage of the HCMP digitization workflow. The general idea of managing historical cipher keys in a shared system originated in VEGA 2/0054/24.",
        "footer": "The idea for a cipher key management system originated in VEGA 2/0054/24.",
        "ackTitle": "Acknowledgements",
        "ack": ACK,
        "projectLabel": "Acquisition project",
        "dataset": "Tranchedino dataset",
    },
    "sk": {
        "title": "Pôvod myšlienky a autorstvo",
        "link": "Pôvod myšlienky · VEGA 2/0054/24",
        "origins": "Pôvodná myšlienka uchovávať a spravovať historické šifrovacie kľúče v spoločnom systéme vznikla v rámci projektu VEGA 2/0054/24 „Digitalizácia, analýza, spracovanie a lúštenie historických šifrovaných dokumentov“.",
        "independence": "Stanislav Marochok vytvoril HCMP pre svoj doktorandský výskum na ÚIM FEI STU v Bratislave v rámci svojej práce na projekte VEGA 2/0054/24.",
        "contributions": "Stanislav Marochok samostatne navrhol a implementoval webovú stránku aj všetky kroky digitalizácie. Pri vývoji HCMP aj pri tvorbe datasetu Tranchedino použil vlastný softvér a vlastné prostriedky. Ani v jednom prípade nepoužil materiály projektu VEGA.",
        "funding": "Projekt Early Stage Grant 23-03-12-A podporil výskum datasetu Tranchedino a financoval nákup publikácie s faksimile, z ktorej pochádzajú skeny.",
        "permission": "FEI STU schválila verejné sprístupnenie datasetu 22. decembra 2026. Toto vyjadrenie sa týka výlučne súhlasu fakulty.",
        "sources": ["HCPortal", "Schéma návrhu HCPortal", "Schéma modulu Nomenclator portálu HCPortal", "Projekty VEGA 2/0054/24 a 23-03-12-A na ÚIM FEI STU"],
        "credits": "Publikácie a príspevky študentov",
        "digitizer": "Stanislav Marochok navrhol a implementoval každý krok digitalizácie v HCMP. Všeobecná myšlienka spravovať historické šifrovacie kľúče v spoločnom systéme vznikla v rámci projektu VEGA 2/0054/24.",
        "footer": "Myšlienka systému na správu šifrovacích kľúčov vznikla v rámci projektu VEGA 2/0054/24.",
        "ackTitle": "Poďakovanie",
        "ack": "Tento výskum podporil program Early Stage Grant Fakulty elektrotechniky a informatiky Slovenskej technickej univerzity v Bratislave v rámci projektu č. 23-03-12-A.",
        "projectLabel": "Projekt získania dokumentu",
        "dataset": "Dataset Tranchedino",
    },
}


def attribution():
    en = COPY["en"]
    return dict(acquisition_project=PROJECT, acknowledgements=ACK, source_publication=SOURCE,
                research_attribution=dict(author="Stanislav Marochok", institution="UIM FEI STU",
                    concept_project=VEGA, concept=en["origins"], doctoral_research=en["independence"],
                    authorship=en["contributions"], project_listing=LISTING))


def credits_markdown():
    en = COPY["en"]
    return (f"\n## Acknowledgements\n\n*{ACK}*\n\n{en['funding']}\n\n{SOURCE}.\n\n"
            f"{en['permission']}\n\n## {en['title']}\n\n{en['origins']}\n\n{en['independence']} "
            f"{en['contributions']}\n\n[UIM FEI STU project listing]({LISTING})\n")


def write_module(root: Path):
    content = json.dumps(COPY, ensure_ascii=False, indent=2)
    (root / "assets/research-copy.js").write_text(
        "// Generated from tools/research_credits.py\nexport const research = " + content + ";\n", encoding="utf8")
