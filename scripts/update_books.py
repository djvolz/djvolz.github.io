#!/usr/bin/env python3
"""Sync books/ from the local OpenAudible library.

Reads ~/Library/OpenAudible/books.json (override with OPENAUDIBLE_DIR), writes
books/books.json and books/books.js in OpenAudible's web-export format, and
copies cover art into books/cover (500px) and books/thumb (200px).

Private fields (signed download links, account id, local file paths, chapters)
are never written to the site.

Usage: python3 scripts/update_books.py
"""
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote_plus

ROOT = Path(__file__).resolve().parent.parent
BOOKS = ROOT / "books"
OA = Path(os.environ.get("OPENAUDIBLE_DIR", Path.home() / "Library" / "OpenAudible"))

KEEP = [
    "rating_average", "copyright", "series_link", "description", "abridged",
    "language", "title", "info_link", "duration", "author_link", "narrated_by",
    "product_id", "genre", "series_name", "series_sequence", "key", "summary",
    "author", "image_url", "title_short", "rating_count", "release_date",
    "ayce", "publisher", "asin", "purchase_date", "region",
]


def hhmm(duration):
    parts = (duration or "").split(":")
    return ":".join(parts[:2]) if len(parts) == 3 else (duration or "")


def safe_name(name):
    return re.sub(r'[/:\\?*"<>|]', "-", name).strip()


def main():
    library = json.loads((OA / "books.json").read_text())
    existing = {}
    if (BOOKS / "books.json").exists():
        for b in json.loads((BOOKS / "books.json").read_text()):
            existing[b.get("asin") or b.get("key")] = b

    out, used = [], set()
    for src in library:
        if not src.get("title"):
            continue
        ident = src.get("asin") or src.get("key")
        prev = existing.get(ident, {})
        book = {k: src[k] for k in KEEP if src.get(k) not in (None, "")}
        book["duration"] = hhmm(src.get("duration"))
        book["chapters"] = ""
        book["files"] = []
        if book.get("narrated_by"):
            book["narrator_link"] = ("https://www.audible.com/search?searchNarrator="
                                     + quote_plus(book["narrated_by"]))

        # Keep the image name already on the site; otherwise derive from short title.
        base = Path(prev["image"]).stem if prev.get("image") else safe_name(
            src.get("title_short") or src["title"])
        while base in used:
            base += "_"
        used.add(base)
        book["filename"] = base
        book["image"] = base + ".jpg"

        art = OA / "art" / (src.get("filename", "") + ".jpg")
        cover, thumb = BOOKS / "cover" / book["image"], BOOKS / "thumb" / book["image"]
        if art.exists():
            if not cover.exists():
                shutil.copyfile(art, cover)
            if not thumb.exists():
                subprocess.run(["sips", "-Z", "200", str(art), "--out", str(thumb)],
                               check=True, capture_output=True)
        elif not cover.exists():
            print(f"no cover art for {src['title']}", file=sys.stderr)
            book.pop("image")
        out.append(book)

    out.sort(key=lambda b: (b.get("purchase_date", ""), b.get("title", "")), reverse=True)
    (BOOKS / "books.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    (BOOKS / "books.js").write_text("window.myBooks=" + json.dumps(out, ensure_ascii=False) + ";\n")
    added = [b["title"] for b in out if (b.get("asin") or b.get("key")) not in existing]
    print(f"{len(out)} books ({len(added)} new)")
    for t in added:
        print("  +", t)


if __name__ == "__main__":
    main()
