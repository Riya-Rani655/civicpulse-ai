import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
chunks = json.loads(
    (root / "datasets" / "processed" / "knowledge_chunks.json").read_text(encoding="utf-8")
)

for needle in ["titi", "leti", "verification", "classification"]:
    print(f"\n=== {needle} ===")
    shown = 0
    for c in chunks:
        i = c["text"].find(needle)
        if i != -1:
            print(repr(c["text"][max(0, i - 40) : i + 40]))
            shown += 1
            if shown == 3:
                break