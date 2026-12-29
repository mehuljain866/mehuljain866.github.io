#!/usr/bin/env python3
"""Sync latest posts from @mehulcaptures866 into assets/ig-feed.json while preserving pinned items.

Supports two GitHub Actions secrets:
  1. IG_USER_TOKEN  - Official Meta Instagram Graph API long-lived user token
  2. IG_FEED_URL    - Optional JSON feed URL (e.g. Behold.so feed endpoint)

If neither secret is set, exits 0 without modifying assets/ig-feed.json.
"""
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone

FEED_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets", "ig-feed.json")


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "mehuljain866-ig-sync/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def normalize_graph(payload):
    items = []
    for p in payload.get("data", []):
        media = p.get("thumbnail_url") if p.get("media_type") == "VIDEO" else p.get("media_url")
        if not media:
            continue
        items.append({
            "id": str(p.get("id", "")),
            "url": p.get("permalink", ""),
            "image": media,
            "caption": (p.get("caption") or "").strip()[:140],
            "timestamp": p.get("timestamp", ""),
        })
    return items


def normalize_generic(payload):
    rows = payload if isinstance(payload, list) else payload.get("posts") or payload.get("data") or []
    items = []
    for p in rows:
        url = p.get("permalink") or p.get("url") or ""
        img = p.get("mediaUrl") or p.get("media_url") or p.get("thumbnailUrl") or p.get("image") or ""
        if not (url and img):
            continue
        items.append({
            "id": str(p.get("id", url)),
            "url": url,
            "image": img,
            "caption": (p.get("prunedCaption") or p.get("caption") or "").strip()[:140],
            "timestamp": p.get("timestamp", ""),
        })
    return items


def main():
    with open(FEED_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    token = os.environ.get("IG_USER_TOKEN", "").strip()
    feed_url = os.environ.get("IG_FEED_URL", "").strip()

    if token:
        params = urllib.parse.urlencode({
            "fields": "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp",
            "limit": "12",
            "access_token": token,
        })
        items = normalize_graph(fetch_json(f"https://graph.instagram.com/me/media?{params}"))
    elif feed_url:
        items = normalize_generic(fetch_json(feed_url))
    else:
        print("No IG_USER_TOKEN or IG_FEED_URL secret set; keeping existing ig-feed.json.")
        return 0

    pinned_urls = {
        (item if isinstance(item, str) else item.get("url", "")).rstrip("/")
        for item in data.get("pinned", [])
    }
    data["latest"] = [
        item for item in items
        if item.get("url", "").rstrip("/") not in pinned_urls
    ][:9]
    data["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    with open(FEED_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    print(f"Synced {len(data['latest'])} latest posts into {FEED_PATH}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
