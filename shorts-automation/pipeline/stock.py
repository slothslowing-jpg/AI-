"""從 Pexels 搜尋並下載直式素材影片（免費可商用；仍請遵守 Pexels 授權條款）。"""
import hashlib
import os
from pathlib import Path

import requests

from .config import CACHE


def fetch(keywords: str) -> Path | None:
    key = os.getenv("PEXELS_API_KEY")
    if not key:
        return None
    CACHE.mkdir(parents=True, exist_ok=True)
    cached = CACHE / f"{hashlib.md5(keywords.encode()).hexdigest()}.mp4"
    if cached.exists():
        return cached
    r = requests.get("https://api.pexels.com/videos/search",
                     headers={"Authorization": key},
                     params={"query": keywords, "orientation": "portrait", "size": "medium", "per_page": 5},
                     timeout=30)
    r.raise_for_status()
    for video in r.json().get("videos", []):
        files = [f for f in video["video_files"] if f.get("file_type") == "video/mp4" and f.get("width", 0) >= 720]
        if not files:
            continue
        best = min(files, key=lambda f: abs(f["width"] - 1080))
        data = requests.get(best["link"], timeout=120)
        data.raise_for_status()
        cached.write_bytes(data.content)
        return cached
    return None
