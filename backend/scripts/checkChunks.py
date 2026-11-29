import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
path = root / "datasets" / "processed" / "knowledge_chunks.json"
chunks = json.loads(path.read_text(encoding="utf-8"))
text = " ".join(c["text"] for c in chunks)

print("Chunks:", len(chunks))
print("Null characters left:", text.count("\x00"))
print("Ligature characters left:", sum(text.count(ch) for ch in "\ufb00\ufb01\ufb02\ufb03\ufb04"))

print("\nShould be above 0:")
for w in ["effective", "identified", "certification", "utilization", "benefited", "left", "after", "73rd", "31st"]:
    print(f"  {w}: {text.count(w)}")

print("\nShould be 0:")
for w in ["titi", "leti", "identi-"]:
    print(f"  {w}: {text.count(w)}")