"""遊戲外的每週流程：
  py run.py --make 7            # 一次做 7 支（狀態 review）
  py run.py --approve 1 2 3     # 你看過、事實查證過的影片標成「核准」
  py run.py --import 檔案1.json 檔案2.json   # 匯入「一個檔案多支腳本」的批次檔
  py run.py --schedule          # 核准的影片上傳到 YouTube，並排好每天發布時間，同時產生 Instagram 排程清單
  py run.py --auto 7            # 全自動：做 7 支、核准、上傳 YouTube 並排程（無人工審核）
  py run.py --publish 1         # （舊）立刻上傳單支為私人
"""
import argparse
import csv
import json
import os
from datetime import datetime, timedelta, timezone

from pipeline.config import OUTPUT, ROOT, TOPICS_CSV

SCRIPTS = ROOT / "scripts"
STATE = OUTPUT / "schedule.json"
TW = timezone(timedelta(hours=8))  # 台灣沒有日光節約時間
# 每天幾點公開（台灣時間，可填多個，用逗號分開，例如 12,18）。舊的 PUBLISH_HOUR 仍可用。
PUBLISH_HOURS = sorted({int(x) for x in os.getenv("PUBLISH_HOURS", os.getenv("PUBLISH_HOUR", "12,18")).split(",") if x.strip()})
MAX_UPLOADS_PER_RUN = int(os.getenv("MAX_UPLOADS_PER_RUN", "4"))  # 每次最多上傳幾支（避免撞到 YouTube 每日上傳上限）


def _rows():
    with open(TOPICS_CSV, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _save_rows(rows):
    with open(TOPICS_CSV, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def _sync_scripts() -> None:
    """scripts/ 裡有、topics.csv 沒有的腳本，自動補成 todo（不會動到已有的狀態）。"""
    rows = _rows()
    have = {r["id"] for r in rows}
    added = 0
    for f in sorted(SCRIPTS.glob("*.json"), key=lambda x: int(x.stem) if x.stem.isdigit() else 10**9):
        if f.stem in have or not f.stem.isdigit():
            continue
        title = json.loads(f.read_text(encoding="utf-8")).get("title", f.stem).rstrip("？?")
        rows.append({"id": f.stem, "topic": title, "angle": "", "status": "todo"})
        added += 1
    if added:
        _save_rows(rows)
        print(f"已從 scripts/ 補登 {added} 個新題目")


def import_scripts(paths: list[str]) -> None:
    """把「一個檔案裡有一整批腳本」的 JSON 拆成 scripts/<編號>.json，並補進 topics.csv。
    標題以 EP數字 開頭就用該數字當編號（例如 EP71 → 71.json），否則接在最大編號後面。已存在的編號不會被覆蓋。"""
    import re
    SCRIPTS.mkdir(exist_ok=True)
    nums = [int(f.stem) for f in SCRIPTS.glob("*.json") if f.stem.isdigit()]
    next_id = max(nums, default=0) + 1
    added = skipped = 0
    for path in paths:
        data = json.loads(open(path, encoding="utf-8-sig").read())
        for item in data if isinstance(data, list) else [data]:
            scenes = item.get("scenes") or []
            if not item.get("title") or not scenes or any("line" not in x or "keywords" not in x for x in scenes):
                print(f"略過格式不完整的腳本：{item.get('title', '(沒有標題)')}")
                skipped += 1
                continue
            for key, default in (("description", ""), ("hashtags", []), ("fact_check", [])):
                item.setdefault(key, default)
            if isinstance(item["fact_check"], str):
                item["fact_check"] = [item["fact_check"]]
            m = re.match(r"\s*EP\s*(\d+)", item["title"], re.I)
            sid = m.group(1).lstrip("0") if m else None
            if not sid or (SCRIPTS / f"{sid}.json").exists():
                if sid:
                    print(f"編號 {sid} 已存在，改用新編號：{item['title']}")
                while (SCRIPTS / f"{next_id}.json").exists():
                    next_id += 1
                sid, next_id = str(next_id), next_id + 1
            (SCRIPTS / f"{sid}.json").write_text(json.dumps(item, ensure_ascii=False, indent=2), encoding="utf-8")
            added += 1
    print(f"匯入 {added} 支，略過 {skipped} 支")
    _sync_scripts()


def make_one() -> bool:
    from pipeline import render, scriptgen
    rows = _rows()
    row = next((r for r in rows if r["status"] == "todo"), None)
    if not row:
        print("選題庫沒有 todo 了，請補題目。")
        return False
    out_dir = OUTPUT / row["id"]
    out_dir.mkdir(parents=True, exist_ok=True)
    prepared = SCRIPTS / f"{row['id']}.json"
    if prepared.exists():  # 事先寫好的腳本（不需要 Anthropic API）
        script = json.loads(prepared.read_text(encoding="utf-8"))
    else:
        if not os.getenv("ANTHROPIC_API_KEY"):
            print(f"找不到 scripts/{row['id']}.json，也沒有設定 ANTHROPIC_API_KEY，無法產生腳本。\n"
                  "請把新的腳本放進 scripts 資料夾（見 README），或請 Claude 再寫一批。")
            return False
        script = scriptgen.generate(row["topic"], row["angle"])
    (out_dir / "script.json").write_text(json.dumps(script, ensure_ascii=False, indent=2), encoding="utf-8")
    video = render.render(script, out_dir)
    row["status"] = "review"
    _save_rows(rows)
    print(f"完成：{video}\n  請先看 {out_dir / 'script.json'} 的 fact_check，再看影片，確認無誤才 --approve {row['id']}")
    return True


def make(n: int):
    _sync_scripts()
    for _ in range(n):
        if not make_one():
            break


def approve(ids: list[str]):
    rows = _rows()
    for r in rows:
        if r["id"] in ids:
            if r["status"] not in ("review", "approved"):
                print(f"略過 {r['id']}：狀態是 {r['status']}，需先 --make")
                continue
            r["status"] = "approved"
            print(f"已核准 {r['id']}：{r['topic']}")
    _save_rows(rows)


def _caption(script: dict, out_dir) -> str:
    credits = out_dir / "credits.txt"
    extra = credits.read_text(encoding="utf-8").strip() if credits.exists() else ""
    parts = [script["title"], script["description"], " ".join(script["hashtags"]), extra]
    return "\n\n".join(p for p in parts if p)


def _next_slot(state: dict) -> datetime:
    """下一個還沒用掉、且至少在 1 小時後的公開時段（依 PUBLISH_HOURS 逐日排）。"""
    earliest = datetime.now(TW) + timedelta(hours=1)
    if state:
        last = max(datetime.fromisoformat(v) for v in state.values())
        earliest = max(earliest, last + timedelta(minutes=1))
    day = earliest.replace(hour=0, minute=0, second=0, microsecond=0)
    while True:
        for h in PUBLISH_HOURS:
            slot = day.replace(hour=h)
            if slot >= earliest:
                return slot
        day += timedelta(days=1)


def schedule():
    from pipeline import publish_youtube
    rows = _rows()
    todo = [r for r in rows if r["status"] == "approved"]
    if not todo:
        print("沒有已核准的影片。先 --make 再 --approve。")
        return
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    plan_lines = []
    if len(todo) > MAX_UPLOADS_PER_RUN:
        print(f"這次最多上傳 {MAX_UPLOADS_PER_RUN} 支，其餘 {len(todo) - MAX_UPLOADS_PER_RUN} 支留待下次（可用 .env 的 MAX_UPLOADS_PER_RUN 調整）")
        todo = todo[:MAX_UPLOADS_PER_RUN]
    for r in todo:
        out_dir = OUTPUT / r["id"]
        script = json.loads((out_dir / "script.json").read_text(encoding="utf-8"))
        slot = _next_slot(state)
        script_yt = dict(script)
        credits = out_dir / "credits.txt"
        if credits.exists() and credits.read_text(encoding="utf-8").strip():
            script_yt["description"] += "\n\n" + credits.read_text(encoding="utf-8")
        try:
            yt_id = publish_youtube.upload(out_dir / "final.mp4", script_yt, publish_at=slot.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
        except Exception as e:  # noqa: BLE001
            if "uploadLimitExceeded" in str(e):
                print(f"\n已達 YouTube 每日上傳上限，影片 {r['id']} 起的影片先保留為「已核准」。\n"
                      "請到 https://www.youtube.com/verify 驗證頻道，或等約 24 小時後再執行 py run.py --schedule")
                break
            raise
        state[r["id"]] = slot.isoformat()
        r["status"] = "scheduled"
        _save_rows(rows)
        STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"影片 {r['id']} 已排程 YouTube：{slot:%Y-%m-%d %H:%M}（ID {yt_id}）")
        plan_lines.append(f"=== 影片 {r['id']}  Instagram 請排在：{slot:%Y-%m-%d %H:%M} ===\n"
                          f"檔案：{out_dir / 'final.mp4'}\n文案：\n{_caption(script, out_dir)}\n")
    plan = OUTPUT / "instagram_plan.txt"
    with open(plan, "a", encoding="utf-8") as f:
        f.write("\n".join(plan_lines) + "\n")
    print(f"\nInstagram 排程清單已寫入：{plan}")


def auto(n: int):
    """全自動：做 n 支 → 全部核准 → 上傳 YouTube 並排程（每天一支）。沒有人工審核，影片在公開前都是私人，可到 YouTube Studio 刪除。"""
    make(n)
    review_ids = [r["id"] for r in _rows() if r["status"] == "review"]
    if review_ids:
        approve(review_ids)
    schedule()


def publish(video_id: str):
    from pipeline import publish_youtube
    out_dir = OUTPUT / video_id
    script = json.loads((out_dir / "script.json").read_text(encoding="utf-8"))
    credits = out_dir / "credits.txt"
    if credits.exists() and credits.read_text(encoding="utf-8").strip():
        script["description"] += "\n\n" + credits.read_text(encoding="utf-8")
    yt_id = publish_youtube.upload(out_dir / "final.mp4", script, privacy=os.getenv("YT_PRIVACY", "private"))
    print("YouTube 影片 ID：", yt_id)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--make", nargs="?", const=1, type=int, metavar="N")
    ap.add_argument("--approve", nargs="+", metavar="ID")
    ap.add_argument("--schedule", action="store_true")
    ap.add_argument("--import", dest="import_files", nargs="+", metavar="FILE")
    ap.add_argument("--auto", nargs="?", const=7, type=int, metavar="N")
    ap.add_argument("--publish", metavar="ID")
    a = ap.parse_args()
    if a.make:
        make(a.make)
    elif a.approve:
        approve(a.approve)
    elif a.import_files:
        import_scripts(a.import_files)
    elif a.schedule:
        schedule()
    elif a.auto:
        auto(a.auto)
    elif a.publish:
        publish(a.publish)
    else:
        ap.print_help()
