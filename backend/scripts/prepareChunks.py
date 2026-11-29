import json
import re
import unicodedata
from collections import Counter
from itertools import product
from pathlib import Path

root = Path(__file__).resolve().parents[2]
src = root / "datasets" / "processed" / "knowledge_pages.json"
out = root / "datasets" / "processed" / "knowledge_chunks.json"

pages = json.loads(src.read_text(encoding="utf-8"))


def ordinal(n):
    if 11 <= n % 100 <= 13:
        return "th"
    return {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")


def normalise(text):
    # Real ligature characters (fi, ff, ffi, fl) become plain letters
    text = unicodedata.normalize("NFKC", text)
    # 73<null><null> -> 73rd, 15<null><null> -> 15th, 31<null><null> -> 31st
    text = re.sub(
        r"(\d+)\x00\x00", lambda m: m.group(1) + ordinal(int(m.group(1))), text
    )
    # Word split across lines after a broken ligature: iden<null>-\nfied
    text = re.sub(r"\x00-\s*\n\s*([a-z])", lambda m: "\x00" + m.group(1), text)
    return text


for p in pages:
    p["text"] = normalise(p["text"])

token_re = re.compile(r"[A-Za-z\x00]+")

# Vocabulary: every intact word found anywhere in the documents
vocab = set()
for p in pages:
    for t in token_re.findall(p["text"]):
        if "\x00" not in t:
            vocab.add(t.lower())

LIGATURES = ["ti", "tt", "ft", "fi", "fl", "ff", "ffi", "tti"]
OVERRIDES = {
    "a#er": "after",
    "se#ng": "setting",
    "le#": "left",
    "benefi#ed": "benefited",
}
stats = {"repaired": 0, "fallback": 0}
fallback_tokens = Counter()


def repair(token):
    n = token.count("\x00")
    if n == 0:
        return token
    key = token.replace("\x00", "#").lower()
    if key in OVERRIDES:
        word = OVERRIDES[key]
        return word.capitalize() if token[0].isupper() else word
    parts = token.split("\x00")
    if n <= 3:
        for combo in product(LIGATURES, repeat=n):
            cand = parts[0]
            for lig, part in zip(combo, parts[1:]):
                cand += lig + part
            if cand.lower() in vocab:
                stats["repaired"] += 1
                return cand
    stats["fallback"] += 1
    fallback_tokens[key] += 1
    return token.replace("\x00", "ti")


def clean(text):
    text = token_re.sub(lambda m: repair(m.group()), text)
    text = text.replace("\x00", "")
    return re.sub(r"\s+", " ", text).strip()


# Merge adjacent pages with identical text (two-page spreads)
merged = []
for p in pages:
    text = clean(p["text"])
    if merged and merged[-1]["source"] == p["source"] and merged[-1]["text"] == text:
        merged[-1]["pageEnd"] = p["page"]
        continue
    merged.append(
        {"source": p["source"], "page": p["page"], "pageEnd": p["page"], "text": text}
    )

SIZE, OVERLAP = 1000, 150


def chunk(text):
    pieces, start = [], 0
    while start < len(text):
        end = min(start + SIZE, len(text))
        if end < len(text):
            cut = text.rfind(" ", start + SIZE // 2, end)
            if cut != -1:
                end = cut
        piece = text[start:end].strip()
        if len(piece) > 40:
            pieces.append(piece)
        if end >= len(text):
            break
        start = max(end - OVERLAP, start + 1)
        nxt = text.find(" ", start)
        if nxt != -1 and nxt < end:
            start = nxt + 1
    return pieces


chunks = []
for page in merged:
    for i, piece in enumerate(chunk(page["text"])):
        chunks.append(
            {
                "source": page["source"],
                "page": page["page"],
                "pageEnd": page["pageEnd"],
                "chunkIndex": i,
                "text": piece,
            }
        )

out.write_text(json.dumps(chunks, ensure_ascii=False), encoding="utf-8")
print(f"Pages in: {len(pages)} | after merging duplicates: {len(merged)}")
print(f"Broken words repaired: {stats['repaired']} | guessed with fallback: {stats['fallback']}")
print(f"Wrote {len(chunks)} chunks to {out}")
print("Most common guessed words (most are fine, just look for odd ones):")
for word, count in fallback_tokens.most_common(30):
    print(f"  {word}: {count}")