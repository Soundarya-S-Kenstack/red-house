#!/usr/bin/env python3
"""
Converts the bundled site image assets (client/src/assets) to WebP.

Scope is deliberately limited to build-time assets imported directly in JSX —
NOT user-uploaded property/agent images under server/public/uploads, whose
URLs are persisted in the database and would break if renamed here.

Usage:
    python scripts/convert_assets_to_webp.py
"""

from pathlib import Path
from PIL import Image

ASSETS_DIR = Path(__file__).resolve().parent.parent / "client" / "src" / "assets"
QUALITY = 82

def convert(path: Path) -> Path:
    out = path.with_suffix(".webp")
    with Image.open(path) as img:
        if img.mode in ("P", "CMYK"):
            img = img.convert("RGBA" if "transparency" in img.info else "RGB")
        img.save(out, "WEBP", quality=QUALITY, method=6)
    return out

def main():
    sources = sorted(p for p in ASSETS_DIR.glob("*") if p.suffix.lower() in (".png", ".jpg", ".jpeg"))
    if not sources:
        print(f"No PNG/JPG files found in {ASSETS_DIR}")
        return

    for src in sources:
        out = convert(src)
        before = src.stat().st_size
        after = out.stat().st_size
        pct = (1 - after / before) * 100 if before else 0
        print(f"{src.name:20s} -> {out.name:20s} {before/1024:8.1f} KB -> {after/1024:8.1f} KB ({pct:+.0f}%)")

if __name__ == "__main__":
    main()
