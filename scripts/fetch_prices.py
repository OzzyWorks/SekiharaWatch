#!/usr/bin/env python3
"""Fetch Kioxia (285A.T) daily closes from Yahoo Finance chart API. Stdlib only."""
import json, sys, urllib.request, urllib.error
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "prices.json"
URL = "https://query1.finance.yahoo.com/v8/finance/chart/285A.T?range=2y&interval=1d"

def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (SekiharaWatch/1.0)"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read().decode("utf-8"))
    except Exception as e:
        print(f"fetch failed: {e}", file=sys.stderr); return 1
    try:
        result = data["chart"]["result"][0]
        ts = result["timestamp"]
        closes = result["indicators"]["quote"][0]["close"]
        # Prefer adjclose if present
        adj = None
        try: adj = result["indicators"]["adjclose"][0]["adjclose"]
        except Exception: pass
        jst = timezone(timedelta(hours=9))
        prices = []
        for i, t in enumerate(ts):
            c = (adj[i] if adj else closes[i]) if i < len(closes) else None
            if c is None: continue
            d = datetime.fromtimestamp(t, tz=jst).strftime("%Y-%m-%d")
            prices.append({"date": d, "close": round(float(c), 2)})
        prices = sorted({p["date"]: p for p in prices}.values(), key=lambda x: x["date"])
        if not prices: raise ValueError("no prices parsed")
        out = {
            "ticker": "285A", "ticker_name": "キオクシアホールディングス",
            "source": "Yahoo Finance (query1.finance.yahoo.com chart API, 285A.T)",
            "adjusted": "株式分割調整済み終値（Yahoo Finance adjclose相当）",
            "updated_at": datetime.now(jst).isoformat(timespec="seconds"),
            "prices": prices,
        }
        OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"wrote {len(prices)} prices, latest {prices[-1]}")
        return 0
    except Exception as e:
        print(f"parse failed: {e}", file=sys.stderr); return 1

if __name__ == "__main__":
    raise SystemExit(main())
