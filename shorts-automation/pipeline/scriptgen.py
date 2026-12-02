"""用 Claude 產生腳本（JSON）。"""
import json
import anthropic
from .config import MODEL, PROMPT


def generate(game: str, topic: str, angle: str) -> dict:
    client = anthropic.Anthropic()
    msg = client.messages.create(
        model=MODEL,
        max_tokens=1500,
        system=PROMPT.read_text(encoding="utf-8"),
        messages=[{"role": "user", "content": f"遊戲：{game}\n題目：{topic}\n切入角度：{angle}"}],
    )
    text = msg.content[0].text.strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    data = json.loads(text)
    for key in ("title", "lines", "description", "hashtags"):
        if key not in data:
            raise ValueError(f"腳本缺少欄位：{key}")
    return data
