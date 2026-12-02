"""用 Claude 產生腳本（JSON）。"""
import json
import anthropic
from .config import MODEL, PROMPT


def generate(topic: str, angle: str) -> dict:
    client = anthropic.Anthropic()
    msg = client.messages.create(
        model=MODEL,
        max_tokens=1800,
        system=PROMPT.read_text(encoding="utf-8"),
        messages=[{"role": "user", "content": f"題目：{topic}\n切入角度：{angle}"}],
    )
    text = msg.content[0].text.strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    data = json.loads(text)
    for key in ("title", "scenes", "description", "hashtags"):
        if key not in data:
            raise ValueError(f"腳本缺少欄位：{key}")
    if not data["scenes"] or any("line" not in s or "keywords" not in s for s in data["scenes"]):
        raise ValueError("scenes 格式錯誤")
    return data
