"""用「Instagram 登入版 API」發 Reels（graph.instagram.com，不需要 Facebook 粉專）。
影片必須先放在公開網址，Instagram 會自己去下載。"""
import os
import time

import requests

HOST = "https://graph.instagram.com"


def _base() -> str:
    return f"{HOST}/{os.getenv('IG_API_VERSION', 'v27.0')}"


def publish_reel(video_url: str, caption: str) -> str:
    token = os.environ["IG_ACCESS_TOKEN"]
    ig_id = os.getenv("IG_USER_ID") or "me"
    headers = {"Authorization": f"Bearer {token}"}

    r = requests.post(f"{_base()}/{ig_id}/media", headers=headers, timeout=60, data={
        "media_type": "REELS", "video_url": video_url, "caption": caption[:2200]})
    if not r.ok:
        raise RuntimeError(f"建立 Reels 容器失敗：{r.status_code} {r.text}")
    container = r.json()["id"]

    for _ in range(30):  # 官方建議每分鐘查一次；這裡每 10 秒查，最多 5 分鐘
        s = requests.get(f"{_base()}/{container}", headers=headers,
                         params={"fields": "status_code"}, timeout=30).json()
        code = s.get("status_code")
        if code == "FINISHED":
            break
        if code in ("ERROR", "EXPIRED"):
            raise RuntimeError(f"Instagram 處理失敗：{s}")
        time.sleep(10)
    else:
        raise TimeoutError("Instagram 處理逾時（5 分鐘）")

    p = requests.post(f"{_base()}/{ig_id}/media_publish", headers=headers, timeout=60,
                      data={"creation_id": container})
    if not p.ok:
        raise RuntimeError(f"發布失敗：{p.status_code} {p.text}")
    return p.json()["id"]
