#!/usr/bin/env python3
"""Fetch YouTube channel RSS, filter Kioxia titles, append NEW candidates. Stdlib only.
Channel ID from env YOUTUBE_CHANNEL_ID or env YOUTUBE_RSS_URL (full feed URL).
Candidates are never auto-published as verified statements."""
import json, os, sys, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "candidates.json"
NS = {"atom": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}

def main():
    cid = os.environ.get("YOUTUBE_CHANNEL_ID", "UCNZTQrHdjLGlrzKVyoe1cJw").strip()  # 関原大輔 マネープラン (public channel ID)
    url = os.environ.get("YOUTUBE_RSS_URL", "").strip() or (f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}" if cid else "")
    if not url:
        print("YOUTUBE_CHANNEL_ID / YOUTUBE_RSS_URL not set; skipping (graceful)."); return 0
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (SekiharaWatch/1.0)"})
        with urllib.request.urlopen(req, timeout=30) as r: raw = r.read()
    except Exception as e:
        print(f"rss fetch failed: {e}", file=sys.stderr); return 0  # don't break workflow
    try:
        root = ET.fromstring(raw)
    except Exception as e:
        print(f"rss parse failed: {e}", file=sys.stderr); return 0
    existing = {"candidates": []}
    if OUT.exists():
        try: existing = json.loads(OUT.read_text(encoding="utf-8"))
        except Exception: pass
    known = {c.get("url") for c in existing.get("candidates", [])}
    added = 0
    for e in root.findall("atom:entry", NS):
        title = (e.findtext("atom:title", default="", namespaces=NS) or "")
        if "キオクシア" not in title: continue
        link_el = e.find("atom:link", NS)
        link = link_el.get("href") if link_el is not None else ""
        if not link or link in known: continue
        existing["candidates"].append({
            "title": title, "url": link,
            "published": e.findtext("atom:published", default="", namespaces=NS),
            "media": "YouTube", "ticker": "285A", "status": "未確認",
        }); known.add(link); added += 1
    OUT.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"candidates: added {added}, total {len(existing['candidates'])}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
