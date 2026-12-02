"""TTS 配音 + 遊戲畫面裁成 9:16 + 燒入字幕，輸出 mp4。需要 ffmpeg。"""
import asyncio
import random
import subprocess
from pathlib import Path

import edge_tts

from .config import GAMEPLAY, TTS_VOICE


def _duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)], text=True)
    return float(out.strip())


def _ts(sec: float) -> str:
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h):02}:{int(m):02}:{int(s):02},{int((s % 1) * 1000):03}"


def _write_srt(lines: list[str], total: float, path: Path) -> None:
    weights = [max(len(x), 1) for x in lines]
    scale = total / sum(weights)
    t, blocks = 0.0, []
    for i, (line, w) in enumerate(zip(lines, weights), 1):
        end = t + w * scale
        blocks.append(f"{i}\n{_ts(t)} --> {_ts(end)}\n{line}\n")
        t = end
    path.write_text("\n".join(blocks), encoding="utf-8")


def render(script: dict, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    clips = sorted(GAMEPLAY.glob("*.mp4"))
    if not clips:
        raise FileNotFoundError("assets/gameplay/ 沒有影片素材，請放入你自己錄製的遊戲畫面（見 README）")
    clip = random.choice(clips)

    audio = out_dir / "voice.mp3"
    asyncio.run(edge_tts.Communicate("。".join(script["lines"]), TTS_VOICE).save(str(audio)))
    dur = _duration(audio) + 0.5

    srt = out_dir / "subs.srt"
    _write_srt(script["lines"], dur, srt)

    out = out_dir / "final.mp4"
    style = "FontSize=14,Alignment=2,MarginV=120,Outline=2,Bold=1"
    vf = ("scale=-2:1920,crop=1080:1920,"
          f"subtitles={srt.name}:force_style='{style}'")
    subprocess.run(
        ["ffmpeg", "-y", "-stream_loop", "-1", "-i", str(clip.resolve()), "-i", str(audio.resolve()),
         "-t", f"{dur:.2f}", "-vf", vf, "-map", "0:v", "-map", "1:a",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(out.name)],
        check=True, cwd=out_dir)
    return out
