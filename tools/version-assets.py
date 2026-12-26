"""Version the active site asset graph. Run after changing JS or CSS, before publishing."""
import hashlib
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
# Match module imports, stylesheet imports and Vite preload paths, including cycles.
REF = re.compile(rb'((?:\./|assets/)([\w-]+\.(?:js|css)))(?:\?rev=[a-f0-9]+)?(?=["\'])')
ENTRY = b'assets/index-CWRCWwTA.js'
html = subprocess.check_output(["git","ls-files","-z","--cached","--others","--exclude-standard","*.html"],cwd=ROOT).decode().split("\0")
pages = [ROOT / f for f in html if f] + [ROOT / "tools/tranchedino.py"]
pending = ["index-CWRCWwTA.js","index-D90Pf1XW.css"]
content = {}
while pending:
    name = pending.pop()
    if name in content:
        continue
    raw = (ASSETS / name).read_bytes()
    content[name] = REF.sub(rb"\1", raw).replace(b"\r\n",b"\n")
    pending.extend(m[2].decode() for m in REF.finditer(raw))
# Use one deterministic revision for the entire graph, so circular dependencies
# reference exactly the same React module instance as the HTML entry point.
digest = hashlib.sha256()
for name, data in sorted(content.items()):
    digest.update(name.encode()+b"\0"+data+b"\0")
revision = digest.hexdigest()[:12].encode()
changed = []
for path in pages + [ASSETS / name for name in content]:
    raw = path.read_bytes()
    if path in pages and ENTRY not in raw:
        continue
    new = REF.sub(lambda m: m[1]+b"?rev="+revision if m[2].decode() in content else m[0],raw)
    if new != raw:
        changed.append(path)
        if "--check" not in sys.argv:
            path.write_bytes(new)
print(revision.decode(), len(content), "assets,",len(changed),"files needing revision")
if "--check" in sys.argv and changed:
    raise SystemExit("Run python tools/version-assets.py")
