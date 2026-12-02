"""用 Instagram Graph API 發 Reels。影片必須先放到公開網址。"""
import os
import time

import requests

GRAPH = "https://graph.facebook.com/v21.0"


def publish_reel(video_url: str, caption: str) -> str:
    ig_id, token = os.environ["IG_USER_ID"], os.environ["IG_ACCESS_TOKEN"]
    r = requests.post(f"{GRAPH}/{ig_id}/media", data={
        "media_type": "REELS", "video_url": video_url, "caption": caption,
        "access_token": token}, timeout=60)
    r.raise_for_status()
    container = r.json()["id"]

    for _ in range(60):  # 最多等 10 分鐘轉檔
        s = requests.get(f"{GRAPH}/{container}", params={
            "fields": "status_code", "access_token": token}, timeout=30).json()
        if s.get("status_code") == "FINISHED":
            break
        if s.get("status_code") == "ERROR":
            raise RuntimeError(f"Instagram 轉檔失敗：{s}")
        time.sleep(10)
    else:
        raise TimeoutError("Instagram 轉檔逾時")

    p = requests.post(f"{GRAPH}/{ig_id}/media_publish", data={
        "creation_id": container, "access_token": token}, timeout=60)
    p.raise_for_status()
    return p.json()["id"]
