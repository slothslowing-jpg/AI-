import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpeaker, parseVoice, soundUrl, zhuyinNumber, type Voice } from "../src/audio.ts";

test("zhuyinNumber: ㄅ=1, ㄙ=21, ㄚ=22, ㄦ=34, ㄧ=35, ㄩ=37, others null", () => {
  assert.equal(zhuyinNumber("ㄅ"), 1);
  assert.equal(zhuyinNumber("ㄙ"), 21);
  assert.equal(zhuyinNumber("ㄚ"), 22);
  assert.equal(zhuyinNumber("ㄦ"), 34);
  assert.equal(zhuyinNumber("ㄧ"), 35);
  assert.equal(zhuyinNumber("ㄩ"), 37);
  assert.equal(zhuyinNumber("ㄅㄚ"), null);
  assert.equal(zhuyinNumber("A"), null);
  assert.equal(zhuyinNumber(""), null);
});

test("all 37 symbols map to distinct numbers 1..37", () => {
  const symbols = Array.from({ length: 37 }, (_, i) => String.fromCharCode(12549 + i));
  const nums = symbols.map((s) => zhuyinNumber(s));
  assert.deepEqual(nums, Array.from({ length: 37 }, (_, i) => i + 1));
});

test("soundUrl follows the MOE file naming for both voices", () => {
  assert.equal(soundUrl("ㄅ", "F"), "https://stroke-order.learningweb.moe.edu.tw/sound/F/F1.WAV");
  assert.equal(soundUrl("ㄩ", "M"), "https://stroke-order.learningweb.moe.edu.tw/sound/M/M37.WAV");
  assert.equal(soundUrl("ㄅㄚ", "F"), null);
});

test("parseVoice defaults to female", () => {
  assert.equal(parseVoice(null), "F");
  assert.equal(parseVoice("M"), "M");
  assert.equal(parseVoice("x"), "F");
});

test("speaker plays the recording for a single symbol and uses speech for syllables", async () => {
  const played: string[] = [];
  const spoken: string[] = [];
  let voice: Voice = "F";
  const speak = createSpeaker({
    getVoice: () => voice,
    playUrl: async (u) => void played.push(u),
    tts: (t) => void spoken.push(t),
  });
  speak("ㄆ");
  voice = "M";
  speak("ㄆ");
  speak("ㄅㄚ");
  assert.deepEqual(played, [
    "https://stroke-order.learningweb.moe.edu.tw/sound/F/F2.WAV",
    "https://stroke-order.learningweb.moe.edu.tw/sound/M/M2.WAV",
  ]);
  assert.deepEqual(spoken, ["ㄅㄚ"]);
});

test("speaker falls back to speech when the recording cannot be played", async () => {
  const spoken: string[] = [];
  const speak = createSpeaker({
    getVoice: () => "F",
    playUrl: () => Promise.reject(new Error("blocked")),
    tts: (t) => void spoken.push(t),
  });
  speak("ㄇ");
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(spoken, ["ㄇ"]);
});

test("speaker reports whether the recording played, and falls back to speech when it did not", async () => {
  const results: boolean[] = [];
  const spoken: string[] = [];
  const ok = createSpeaker({ getVoice: () => "F", playUrl: () => Promise.resolve(), tts: (t: string) => void spoken.push(t), onResult: (r: boolean) => void results.push(r) });
  ok("ㄅ");
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(results, [true]);
  assert.equal(spoken.length, 0);
  const bad = createSpeaker({ getVoice: () => "M", playUrl: () => Promise.reject(new Error("blocked")), tts: (t: string) => void spoken.push(t), onResult: (r: boolean) => void results.push(r) });
  bad("ㄆ");
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(results, [true, false]);
  assert.deepEqual(spoken, ["ㄆ"]);
  // 整體認讀音節沒有錄音，不會回報錄音結果
  bad("ㄅㄚ");
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(results, [true, false]);
  assert.deepEqual(spoken, ["ㄆ", "ㄅㄚ"]);
});
