"""每天跑一次：取下一個題目 → 腳本（優先讀 scripts/<id>.json）→ 渲染 → 存成「待審核」。
加 --publish 才會真的發布（建議只對已審核通過的腳本使用）。

用法：
  python run.py --make            # 產生下一支影片到 output/<id>/（待人工審核）
  python run.py --publish 3       # 審核通過後，發布 output/3/
"""
import argparse
import csv
import json
import os
from pathlib import Path

from pipeline.config import OUTPUT, ROOT, TOPICS_CSV

SCRIPTS = ROOT / "scripts"


def _rows():
    with open(TOPICS_CSV, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _save_rows(rows):
    with open(TOPICS_CSV, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def make():
    from pipeline import render, scriptgen
    rows = _rows()
    row = next((r for r in rows if r["status"] == "todo"), None)
    if not row:
        print("選題庫沒有 todo 了，請補題目。")
        return
    out_dir = OUTPUT / row["id"]
    out_dir.mkdir(parents=True, exist_ok=True)
    prepared = SCRIPTS / f"{row['id']}.json"
    if prepared.exists():  # 事先寫好的腳本（不需要 Anthropic API）
        script = json.loads(prepared.read_text(encoding="utf-8"))
    else:
        script = scriptgen.generate(row["topic"], row["angle"])
    (out_dir / "script.json").write_text(json.dumps(script, ensure_ascii=False, indent=2), encoding="utf-8")
    video = render.render(script, out_dir)
    row["status"] = "review"
    _save_rows(rows)
    print(f"完成：{video}\n請先看 {out_dir/'script.json'} 的 fact_check，再觀看影片，確認無誤才執行 --publish {row['id']}")


def publish(video_id: str):
    from pipeline import publish_instagram, publish_youtube
    out_dir = OUTPUT / video_id
    script = json.loads((out_dir / "script.json").read_text(encoding="utf-8"))
    video = out_dir / "final.mp4"
    credits = out_dir / "credits.txt"  # Pexels 要求署名連結
    if credits.exists() and credits.read_text(encoding="utf-8").strip():
        script["description"] += "\n\n" + credits.read_text(encoding="utf-8")

    yt_id = publish_youtube.upload(video, script, privacy=os.getenv("YT_PRIVACY", "private"))
    print("YouTube 影片 ID：", yt_id)

    base = os.getenv("PUBLIC_VIDEO_BASE_URL")
    if base:  # 需先把 final.mp4 上傳到該公開網址
        caption = f'{script["title"]}\n\n{script["description"]}\n\n' + " ".join(script["hashtags"])
        ig_id = publish_instagram.publish_reel(f"{base}{video_id}.mp4", caption)
        print("Instagram Reel ID：", ig_id)

    rows = _rows()
    for r in rows:
        if r["id"] == video_id:
            r["status"] = "published"
    _save_rows(rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--make", action="store_true")
    ap.add_argument("--publish", metavar="ID")
    a = ap.parse_args()
    if a.make:
        make()
    elif a.publish:
        publish(a.publish)
    else:
        ap.print_help()
