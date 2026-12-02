import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_env() -> None:
    """讀取 shorts-automation/.env（KEY=VALUE，空值略過，已存在的環境變數不覆蓋）。"""
    f = ROOT / ".env"
    if not f.exists():
        return
    for raw in f.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip().strip('"').strip("'")
        if value:
            os.environ.setdefault(key.strip(), value)


_load_env()
OUTPUT = ROOT / "output"
CACHE = ROOT / "assets" / "cache"
TOPICS_CSV = ROOT / "topics.csv"
PROMPT = ROOT / "prompts" / "script_prompt.md"

MODEL = os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5")
TTS_VOICE = os.getenv("TTS_VOICE", "zh-TW-HsiaoChenNeural")
MADE_FOR_KIDS = os.getenv("YT_MADE_FOR_KIDS", "false").lower() == "true"
FONT = os.getenv("SUB_FONT", "Noto Sans CJK TC")
