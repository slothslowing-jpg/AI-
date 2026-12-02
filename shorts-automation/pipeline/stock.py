"""素材影片來源：Pexels、Pixabay（有哪個金鑰就用哪個，Pexels 優先）。
下載後快取在 assets/cache/，並記下作者與頁面連結供署名。"""
import hashlib
import json
import os
from pathlib import Path

import requests

from .config import CACHE


def _download(link: str, dest: Path) -> None:
    r = requests.get(link, timeout=120)
    r.raise_for_status()
    dest.write_bytes(r.content)


def _pexels(keywords: str, dest: Path) -> dict | None:
    key = os.getenv("PEXELS_API_KEY")
    if not key:
        return None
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
        _download(best["link"], dest)
        return {"author": video.get("user", {}).get("name", ""), "url": video.get("url", "https://www.pexels.com"),
                "source": "Pexels", "source_url": "https://www.pexels.com"}
    return None


def _pixabay(keywords: str, dest: Path) -> dict | None:
    key = os.getenv("PIXABAY_API_KEY")
    if not key:
        return None
    r = requests.get("https://pixabay.com/api/videos/",
                     params={"key": key, "q": keywords, "video_type": "film", "safesearch": "true", "per_page": 5},
                     timeout=30)
    r.raise_for_status()
    for hit in r.json().get("hits", []):
        vids = hit.get("videos", {})
        pick = next((vids[k] for k in ("large", "medium", "small") if vids.get(k, {}).get("url")), None)
        if not pick:
            continue
        _download(pick["url"], dest)
        return {"author": hit.get("user", ""), "url": hit.get("pageURL", "https://pixabay.com"),
                "source": "Pixabay", "source_url": "https://pixabay.com"}
    return None


def fetch(keywords: str) -> tuple[Path, dict] | None:
    CACHE.mkdir(parents=True, exist_ok=True)
    cached = CACHE / f"{hashlib.md5(keywords.encode()).hexdigest()}.mp4"
    meta = cached.with_suffix(".json")
    if cached.exists() and meta.exists():
        return cached, json.loads(meta.read_text(encoding="utf-8"))
    for source in (_pexels, _pixabay):
        credit = source(keywords, cached)
        if credit:
            meta.write_text(json.dumps(credit, ensure_ascii=False), encoding="utf-8")
            return cached, credit
    return None
