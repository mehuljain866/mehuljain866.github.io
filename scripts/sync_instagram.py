#!/usr/bin/env python3
"""Sync latest posts from @mehulcaptures866 into assets/ig-feed.json.

Preserves `pinned` and local `curated` items while updating `latest` and `updatedAt`.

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
        mtype = (p.get("media_type") or "").upper()
        is_video = mtype == "VIDEO"
        image = p.get("thumbnail_url") if is_video else p.get("media_url")
        if not image:
            continue
        item = {
            "id": str(p.get("id", "")),
            "url": p.get("permalink", ""),
            "image": image,
            "title": (p.get("caption") or "Instagram post").strip().splitlines()[0][:60],
            "caption": (p.get("caption") or "").strip()[:140],
            "timestamp": p.get("timestamp", ""),
        }
        if is_video and p.get("media_url"):
            item["video"] = p.get("media_url")
        items.append(item)
    return items


def normalize_generic(payload):
    rows = payload if isinstance(payload, list) else payload.get("posts") or payload.get("data") or []
    items = []
    for p in rows:
        url = p.get("permalink") or p.get("url") or ""
        mtype = (p.get("mediaType") or p.get("media_type") or "").upper()
        is_video = mtype == "VIDEO"
        img = (
            p.get("thumbnailUrl")
            or p.get("thumbnail_url")
            or ("" if is_video else (p.get("mediaUrl") or p.get("media_url")))
            or p.get("image")
            or ""
        )
        if not (url and img):
            continue
        raw_cap = (p.get("prunedCaption") or p.get("caption") or "").strip()
        item = {
            "id": str(p.get("id", url)),
            "url": url,
            "image": img,
            "title": (raw_cap.splitlines()[0][:60] if raw_cap else "Instagram post"),
            "caption": raw_cap[:140],
            "timestamp": p.get("timestamp", ""),
        }
        vid = p.get("mediaUrl") or p.get("media_url") if is_video else ""
        if vid and vid != img:
            item["video"] = vid
        items.append(item)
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

    existing_urls = set()
    for bucket in ("pinned", "curated"):
        for entry in data.get(bucket, []):
            u = (entry if isinstance(entry, str) else entry.get("url", "")).rstrip("/")
            if u:
                existing_urls.add(u)

    data["latest"] = [
        item for item in items
        if item.get("url", "").rstrip("/") not in existing_urls
    ][:12]
    data["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    with open(FEED_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    print(f"Synced {len(data['latest'])} latest posts into {FEED_PATH}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
