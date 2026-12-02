"""逐句 TTS 配音 + Pexels 素材（找不到就用純色背景）+ 字幕，合成 9:16 mp4。需要 ffmpeg。"""
import asyncio
import subprocess
from pathlib import Path

import edge_tts

from . import stock
from .config import FONT, TTS_VOICE

COLORS = ["0x1b3a5c", "0x3b2a5c", "0x1f5c4a", "0x5c3a1f"]


def _duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)], text=True)
    return float(out.strip())


def _segment(i: int, scene: dict, out_dir: Path, title: str) -> tuple[Path, dict | None]:
    audio = out_dir / f"seg{i}.mp3"
    asyncio.run(edge_tts.Communicate(scene["line"], TTS_VOICE).save(str(audio)))
    dur = _duration(audio) + 0.3

    srt = out_dir / f"seg{i}.srt"
    secs, ms = int(dur), int((dur % 1) * 1000)
    block = lambda text: f"1\n00:00:00,000 --> 00:00:{secs:02},{ms:03}\n{text}\n"
    srt = out_dir / f"seg{i}.srt"
    srt.write_text(block(scene["line"]), encoding="utf-8")
    ttl = out_dir / f"seg{i}_title.srt"
    ttl.write_text(block(title), encoding="utf-8")

    # 字幕：黃字、粗黑邊，放在畫面下三分之一；標題：白字黑邊，固定在頂端。
    # 注意：FFmpeg 會把 force_style 的數值乘以「畫面高度 / 288」（約 6.7 倍），
    # 所以下面的數字是縮小後的值：FontSize 14 ≈ 93 像素，MarginV 55 ≈ 367 像素。
    sub_style = (f"FontName={FONT},FontSize=14,Bold=1,Alignment=2,MarginV=55,MarginL=10,MarginR=10,"
                 "PrimaryColour=&H00F0FF&,OutlineColour=&H000000&,Outline=1.6,Shadow=0.5,BorderStyle=1")
    title_style = (f"FontName={FONT},FontSize=9,Bold=1,Alignment=6,MarginV=34,MarginL=10,MarginR=10,"
                   "PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,Outline=1.2,Shadow=0.4,BorderStyle=1")
    sub = (f"subtitles={ttl.name}:force_style='{title_style}',"
           f"subtitles={srt.name}:force_style='{sub_style}'")
    found = stock.fetch(scene["keywords"])
    clip, credit = found if found else (None, None)
    out = out_dir / f"seg{i}.mp4"
    if clip:
        inputs = ["-stream_loop", "-1", "-i", str(clip.resolve())]
        vf = f"scale=-2:1920,crop=1080:1920,setsar=1,fps=30,{sub}"
    else:
        inputs = ["-f", "lavfi", "-i", f"color=c={COLORS[i % len(COLORS)]}:s=1080x1920:r=30"]
        vf = f"setsar=1,{sub}"
    subprocess.run(
        ["ffmpeg", "-y", *inputs, "-i", audio.name, "-t", f"{dur:.2f}", "-vf", vf,
         "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-ar", "44100", "-ac", "2", out.name],
        check=True, cwd=out_dir)
    return out, credit


def render(script: dict, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    results = [_segment(i, s, out_dir, script["title"]) for i, s in enumerate(script["scenes"])]
    segs = [r[0] for r in results]
    credits = {(c["source"], c["source_url"], c["author"], c["url"]) for _, c in results if c}
    lines = ["影片素材：" + "、".join(f"{n}（{u}）" for n, u in sorted({(c[0], c[1]) for c in credits}))] if credits else []
    lines += [f"- {a}：{u}" if a else f"- {u}" for _, _, a, u in sorted(credits)]
    (out_dir / "credits.txt").write_text("\n".join(lines), encoding="utf-8")
    (out_dir / "list.txt").write_text("".join(f"file '{s.name}'\n" for s in segs), encoding="utf-8")
    final = out_dir / "final.mp4"
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", "list.txt",
                    "-c", "copy", final.name], check=True, cwd=out_dir)
    return final
