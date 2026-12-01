// 注音發音：單一注音符號用教育部《國字標準字體筆順學習網》的真人錄音（照「注音寵物島」的設定）。
// 檔名規則：ㄅ = 1 … ㄩ = 37（依 Unicode 注音區的順序），男聲 M、女聲 F。
// 連不上錄音（沒網路、被擋）就退回瀏覽器內建語音，不會沒聲音。整體認讀音節（例如 ㄅㄚ）沒有錄音，一律用瀏覽器語音。
export const SOUND_BASE = "https://stroke-order.learningweb.moe.edu.tw/sound/";
export type Voice = "F" | "M";

export function zhuyinNumber(symbol: string): number | null {
  if ([...symbol].length !== 1) return null;
  const n = symbol.charCodeAt(0) - 12548;
  return n >= 1 && n <= 37 ? n : null;
}

// 這個符號的錄音網址；不是單一注音符號就回傳 null。
export function soundUrl(symbol: string, voice: Voice): string | null {
  const n = zhuyinNumber(symbol);
  return n === null ? null : `${SOUND_BASE}${voice}/${voice}${n}.WAV`;
}

export const parseVoice = (raw: string | null | undefined): Voice => (raw === "M" ? "M" : "F");

export interface SpeakerDeps {
  getVoice: () => Voice;
  playUrl: (url: string) => Promise<void>; // 播放網址；失敗要 reject
  tts: (text: string) => void; // 瀏覽器語音
  stopTts?: () => void;
  // 真人錄音有沒有播成功（連不上、被擋住就是 false，這時改用瀏覽器語音）
  onResult?: (recordingOk: boolean) => void;
}

export function createSpeaker(deps: SpeakerDeps): (text: string) => void {
  return (text) => {
    const url = soundUrl(text, deps.getVoice());
    if (!url) {
      deps.tts(text);
      return;
    }
    deps.stopTts?.();
    deps.playUrl(url).then(
      () => deps.onResult?.(true),
      () => {
        deps.onResult?.(false);
        deps.tts(text);
      },
    );
  };
}

// 瀏覽器版：用同一個 Audio 物件播放，新的一次會打斷舊的。
export function browserSpeaker(getVoice: () => Voice, onResult?: (recordingOk: boolean) => void): (text: string) => void {
  const audio = typeof Audio === "undefined" ? null : new Audio();
  const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  return createSpeaker({
    getVoice,
    playUrl: (url) => {
      if (!audio) return Promise.reject(new Error("no audio"));
      audio.pause();
      audio.src = url;
      return audio.play();
    },
    tts: (text) => {
      if (!synth) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-TW";
      u.rate = 0.7;
      synth.speak(u);
    },
    stopTts: () => synth?.cancel(),
    onResult,
  });
}
