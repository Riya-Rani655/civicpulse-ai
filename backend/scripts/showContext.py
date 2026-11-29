import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[2]
pages = json.loads(
    (root / "datasets" / "processed" / "knowledge_pages.json").read_text(encoding="utf-8")
)

targets = ["ec\x00ve", "\x00ed", "\x00\x00", "iden\x00"]

for target in targets:
    pattern = re.compile(
        r"(?<![A-Za-z\x00])" + re.escape(target) + r"(?![A-Za-z\x00])"
    )
    print(f"\n=== {target!r} ===")
    shown = 0
    for p in pages:
        for m in pattern.finditer(p["text"]):
            s, e = max(0, m.start() - 40), m.end() + 40
            print(repr(p["text"][s:e]))
            shown += 1
            if shown >= 3:
                break
        if shown >= 3:
            break