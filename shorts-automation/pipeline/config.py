import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "output"
GAMEPLAY = ROOT / "assets" / "gameplay"
TOPICS_CSV = ROOT / "topics.csv"
PROMPT = ROOT / "prompts" / "script_prompt.md"

MODEL = os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5")
TTS_VOICE = os.getenv("TTS_VOICE", "zh-TW-HsiaoChenNeural")
MADE_FOR_KIDS = os.getenv("YT_MADE_FOR_KIDS", "false").lower() == "true"
