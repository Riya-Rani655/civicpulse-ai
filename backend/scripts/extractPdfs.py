import json
from pathlib import Path
from pypdf import PdfReader

root = Path(__file__).resolve().parents[2]
kb = root / "knowledge-base"
out = root / "datasets" / "processed" / "knowledge_pages.json"

pages_out = []
for pdf in sorted(kb.glob("*.pdf")):
    reader = PdfReader(str(pdf))
    empty = 0
    for i, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if len(text) < 30:
            empty += 1
            continue
        pages_out.append({"source": pdf.name, "page": i, "text": text})
    print(f"{pdf.name}: {len(reader.pages)} pages, {empty} with no extractable text")

out.write_text(json.dumps(pages_out, ensure_ascii=False), encoding="utf-8")
print(f"Wrote {len(pages_out)} pages to {out}")