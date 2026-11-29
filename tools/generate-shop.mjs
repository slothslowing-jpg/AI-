// 產生 content/shop.json：11 類 × 20 項。執行：node tools/generate-shop.mjs
// 價格規則（docs/GDD.md 3.3）：售價 = 基礎價 + 5。同一類的 20 項依序分成 5 個價位（每 4 項加 5），
// 越後面的越華麗、越貴。基礎價是暫定值，之後可依實際賺金幣的速度調整（過高要下修）。
import { writeFileSync } from "node:fs";

const ADJUST = 5;
const NONE = { pattern: "none", patternColor: "#ffffff" };

const categories = [];

function category(id, name, baseStart, list, extra = {}) {
  if (list.length !== 20) throw new Error(`${id} 必須剛好 20 項，目前 ${list.length}`);
  const items = list.map((entry, i) => {
    const basePrice = baseStart + 5 * Math.floor(i / 4);
    return {
      id: `${id}-${String(i + 1).padStart(2, "0")}`,
      name: entry.name,
      basePrice,
      price: basePrice + ADJUST,
      ...(entry.covers ?? {}),
      look: entry.look,
    };
  });
  categories.push({ id, name, ...extra, items });
}

// ---------- 髮型：10 種造型 × 2 種色系（前 10 款自然髮色，後 10 款夢幻髮色）----------
const HAIR_NAMES = {
  long: "長直髮",
  twin: "雙馬尾",
  bun: "丸子頭",
  bob: "鮑伯頭",
  ponytail: "高馬尾",
  braid: "麻花辮",
  curly: "捲捲髮",
  sidePony: "側邊馬尾",
  pixie: "俏皮短髮",
  twinBuns: "雙丸子頭",
};
const HAIR_SHAPES = Object.keys(HAIR_NAMES);
const NATURAL = [
  ["栗色", "#7a4a2f"],
  ["黑色", "#2a2433"],
  ["焦糖色", "#c98a4b"],
  ["金色", "#f0c868"],
  ["咖啡色", "#5a3a28"],
];
const FANTASY = [
  ["粉紅色", "#f6a5c4"],
  ["薰衣草色", "#c9b8ec"],
  ["薄荷色", "#8fe0c8"],
  ["天空藍", "#8ecbff"],
  ["蜜桃色", "#ffb59a"],
  ["銀白色", "#e8e8f4"],
];
const TIES = ["#ff8fb1", "#ffd36b", "#7fd6c2", "#a88bf0", "#ff9a5a"];
const hair = [];
HAIR_SHAPES.forEach((shape, i) => {
  const [c, hex] = NATURAL[i % NATURAL.length];
  hair.push({ name: `${c}${HAIR_NAMES[shape]}`, look: { shape, color: hex, tie: TIES[i % TIES.length] } });
});
HAIR_SHAPES.forEach((shape, i) => {
  const [c, hex] = FANTASY[i % FANTASY.length];
  hair.push({ name: `${c}${HAIR_NAMES[shape]}`, look: { shape, color: hex, tie: TIES[(i + 2) % TIES.length] } });
});
category("hair", "髮型", 5, hair);

// ---------- 眼鏡 ----------
const clear = "#dff3ff";
const g = (name, shape, frame, lens = clear, lensOpacity = 0.3) => ({ name, look: { shape, frame, lens, lensOpacity } });
category("glasses", "眼鏡", 5, [
  g("黑框圓眼鏡", "round", "#3b2f4a"),
  g("黑框方眼鏡", "square", "#3b2f4a"),
  g("棕框橢圓眼鏡", "oval", "#8a5a3c"),
  g("粉紅圓眼鏡", "round", "#ff8fb1"),
  g("藍框方眼鏡", "square", "#5aa9e6"),
  g("紅色貓眼眼鏡", "cat", "#e0556b"),
  g("粉紅愛心眼鏡", "heart", "#ff6fa0", "#ffd6e5", 0.45),
  g("黃色星星眼鏡", "star", "#ffc531", "#fff3c4", 0.45),
  g("紫色橢圓眼鏡", "oval", "#a88bf0"),
  g("金色貓眼眼鏡", "cat", "#d9a526"),
  g("薄荷圓眼鏡", "round", "#5fcf9b"),
  g("黑色太陽眼鏡", "sun", "#2a2433", "#2a2433", 0.85),
  g("紅色愛心眼鏡", "heart", "#ef4f6f", "#ffd0d8", 0.45),
  g("藍色星星眼鏡", "star", "#4f9be8", "#d4ebff", 0.45),
  g("粉紅方眼鏡", "square", "#ff9ec0"),
  g("粉紅太陽眼鏡", "sun", "#ff8fb1", "#7a3b57", 0.8),
  g("金框圓眼鏡", "round", "#d9a526"),
  g("紫色貓眼眼鏡", "cat", "#a88bf0"),
  g("紫色愛心眼鏡", "heart", "#a88bf0", "#e6dcff", 0.45),
  g("粉紅星星眼鏡", "star", "#ff8fb1", "#ffd6e5", 0.45),
]);

// ---------- 上衣（一定要蓋住胸口，所以都標 coversChest）----------
const COVERS_CHEST = { covers: { coversChest: true } };
const t = (name, style, color, trim, pattern = "none", patternColor = "#ffffff") => ({
  name,
  covers: COVERS_CHEST.covers,
  look: { style, color, trim, pattern, patternColor },
});
category("top", "上衣", 5, [
  t("白色T恤", "tee", "#ffffff", "#ff8fb1"),
  t("粉紅T恤", "tee", "#ff9ec0", "#ffffff"),
  t("黃色背心", "tank", "#ffe28a", "#ff9a5a"),
  t("天藍長袖上衣", "long", "#9fd4ff", "#ffffff"),
  t("星星T恤", "tee", "#ffffff", "#ff8fb1", "stars", "#ff6fa0"),
  t("粉紅泡泡袖上衣", "puff", "#ff9ec0", "#ffffff"),
  t("星星背心", "tank", "#7fd6e8", "#ffffff", "stars", "#ffffff"),
  t("藍白條紋長袖", "long", "#ffffff", "#5aa9e6", "stripe", "#5aa9e6"),
  t("白色蝴蝶結襯衫", "blouse", "#ffffff", "#ff8fb1"),
  t("薄荷連帽衣", "hoodie", "#9be8c5", "#ffffff"),
  t("淡黃開襟外套", "cardigan", "#ffe28a", "#ffa6c1"),
  t("紫色荷葉邊上衣", "ruffle", "#c9b3f6", "#ffffff"),
  t("橘點泡泡袖上衣", "puff", "#ffe28a", "#ff8a65", "dots", "#ff8a65"),
  t("粉紅條紋T恤", "tee", "#ffffff", "#ff6fa0", "stripe", "#ff6fa0"),
  t("粉紅連帽衣", "hoodie", "#ffa6c9", "#ffffff"),
  t("藍色圓點長袖", "long", "#b8e3ff", "#5aa9e6", "dots", "#ffffff"),
  t("藍色領結襯衫", "blouse", "#cfe8ff", "#5aa9e6"),
  t("紫色開襟外套", "cardigan", "#cdb8f7", "#ffffff"),
  t("粉紅荷葉邊上衣", "ruffle", "#ff8fb1", "#ffffff"),
  t("紫色星星泡泡袖", "puff", "#b9a6f2", "#ffe28a", "stars", "#ffe28a"),
]);

// ---------- 褲子（含短褲；一定要蓋住髖部，所以都標 coversHips）----------
const COVERS_HIPS = { coversHips: true };
const p = (name, length, color, trim = "#ffffff", pattern = "none", patternColor = "#ffffff") => ({
  name,
  covers: COVERS_HIPS,
  look: { length, color, trim, pattern, patternColor },
});
category("pants", "褲子（含短褲）", 5, [
  p("藍色長褲", "long", "#5aa9e6"),
  p("粉紅長褲", "long", "#ff9ec0"),
  p("黃色短褲", "shorts", "#ffd36b"),
  p("天藍短褲", "shorts", "#6bb8ff"),
  p("綠色五分褲", "bermuda", "#6fd3a6"),
  p("紫色七分褲", "capri", "#b79cf2"),
  p("藍白條紋長褲", "long", "#ffffff", "#5aa9e6", "stripe", "#5aa9e6"),
  p("粉紅圓點短褲", "shorts", "#ff9ec0", "#ffffff", "dots", "#ffffff"),
  p("粉紅南瓜褲", "bloomers", "#ff9ec0", "#ff6fa0"),
  p("珊瑚七分褲", "capri", "#ff8fb1"),
  p("薄荷長褲", "long", "#8fe0c8"),
  p("粉紅條紋五分褲", "bermuda", "#ffffff", "#ff6fa0", "stripe", "#ff9ec0"),
  p("草綠短褲", "shorts", "#7ad37f"),
  p("紫色長褲", "long", "#a88bf0"),
  p("藍色圓點七分褲", "capri", "#6bb8ff", "#ffffff", "dots", "#ffffff"),
  p("黃色五分褲", "bermuda", "#ffd36b", "#ff9a5a"),
  p("紅色短褲", "shorts", "#ef6b6b"),
  p("星星長褲", "long", "#7fa8ff", "#ffffff", "stars", "#ffe28a"),
  p("藍色南瓜褲", "bloomers", "#9fd4ff", "#5aa9e6"),
  p("星星短褲", "shorts", "#b9a6f2", "#ffffff", "stars", "#ffe28a"),
]);

// ---------- 裙子 ----------
const s = (name, shape, color, trim = "#ffffff", pattern = "none", patternColor = "#ffffff") => ({
  name,
  covers: COVERS_HIPS,
  look: { shape, color, trim, pattern, patternColor },
});
category("skirt", "裙子", 5, [
  s("粉紅A字裙", "aline", "#ff8fb1", "#ffd36b"),
  s("黃色短裙", "mini", "#ffd36b", "#ffffff"),
  s("紫色長裙", "long", "#a88bf0", "#ffffff"),
  s("粉紅紗裙", "tutu", "#ffa6c9", "#ffffff"),
  s("天藍百褶裙", "pleated", "#6bb8ff", "#ffffff"),
  s("薄荷泡泡裙", "balloon", "#6fd3a6", "#ffffff"),
  s("圓點A字裙", "aline", "#ffffff", "#ff8fb1", "dots", "#ff8fb1"),
  s("星星短裙", "mini", "#7fa8ff", "#ffffff", "stars", "#ffe28a"),
  s("藍色長裙", "long", "#5aa9e6", "#ffffff"),
  s("紫色紗裙", "tutu", "#c9a6ff", "#ffffff"),
  s("玫瑰百褶裙", "pleated", "#ff9ec0", "#ffffff"),
  s("黃色荷葉裙", "ruffle", "#ffe28a", "#ff9a5a"),
  s("粉紅泡泡裙", "balloon", "#ff9ec0", "#ffffff"),
  s("藍白條紋A字裙", "aline", "#ffffff", "#5aa9e6", "stripe", "#5aa9e6"),
  s("紅色短裙", "mini", "#ef6b6b", "#ffffff"),
  s("星星長裙", "long", "#7fa8ff", "#ffffff", "stars", "#ffe28a"),
  s("薄荷紗裙", "tutu", "#8fe0c8", "#ffffff"),
  s("紫色百褶裙", "pleated", "#b79cf2", "#ffffff"),
  s("粉紅荷葉裙", "ruffle", "#ff8fb1", "#ffffff"),
  s("星星泡泡裙", "balloon", "#b9a6f2", "#ffffff", "stars", "#ffe28a"),
]);

// ---------- 鞋子（含長靴、拖鞋、高跟鞋）：鞋頭、鞋口、鞋底、鞋跟的造型都不同 ----------
const sh = (name, type, color, sole, trim) => ({ name, look: { type, color, sole, trim } });
category("shoes", "鞋子（含長靴、拖鞋、高跟鞋）", 5, [
  sh("白色運動鞋", "sneaker", "#ffffff", "#ffb3c9", "#ff8fb1"),
  sh("粉紅娃娃鞋", "flat", "#ff9ec0", "#ffffff", "#ffffff"),
  sh("藍色拖鞋", "slipper", "#8ecbff", "#ffffff", "#ffffff"),
  sh("黃色涼鞋", "sandal", "#ffd36b", "#ffffff", "#ff9a5a"),
  sh("粉紅運動鞋", "sneaker", "#ff9ec0", "#ffffff", "#ffffff"),
  sh("紅色娃娃鞋", "flat", "#ef6b6b", "#ffffff", "#ffd36b"),
  sh("粉紅絨毛拖鞋", "slipper", "#ffb3c9", "#ffffff", "#ff8fb1"),
  sh("棕色短靴", "ankleBoot", "#a8683f", "#5a3a28", "#ffd36b"),
  sh("藍色運動鞋", "sneaker", "#6bb8ff", "#ffffff", "#ffffff"),
  sh("紫色娃娃鞋", "flat", "#a88bf0", "#ffffff", "#ffffff"),
  sh("黃色小鴨拖鞋", "slipper", "#ffe28a", "#ffffff", "#ff9a5a"),
  sh("紅色長靴", "longBoot", "#ef6b6b", "#ffffff", "#ffd36b"),
  sh("薄荷厚底鞋", "platform", "#8fe0c8", "#ffffff", "#ffffff"),
  sh("粉紅高跟鞋", "heel", "#ff8fb1", "#ff6fa0", "#ffd36b"),
  sh("白色長靴", "longBoot", "#ffffff", "#ffb3c9", "#ff8fb1"),
  sh("粉紅短靴", "ankleBoot", "#ff9ec0", "#ffffff", "#ffffff"),
  sh("紫色高跟鞋", "heel", "#a88bf0", "#7a58c4", "#ffe28a"),
  sh("藍色長靴", "longBoot", "#5aa9e6", "#ffffff", "#ffffff"),
  sh("紫色厚底鞋", "platform", "#c9a6ff", "#ffffff", "#ff8fb1"),
  sh("紅色高跟鞋", "heel", "#e0405a", "#a8203a", "#ffd36b"),
]);

// ---------- 首飾：20 項由頭飾、耳環、戒指、項鍊四種款式共用（各 5 項）----------
const j = (name, style, kind, color, gem) => ({ name, look: { style, kind, color, gem } });
category(
  "jewelry",
  "首飾",
  5,
  [
    j("珍珠耳環", "earring", "pearl", "#fff6ee", "#fff6ee"),
    j("金色戒指", "ring", "band", "#f5c542", "#f5c542"),
    j("蝴蝶結髮箍", "headwear", "bowBand", "#ff8fb1", "#ffd36b"),
    j("珍珠項鍊", "necklace", "pearl", "#fff6ee", "#ffd36b"),
    j("圈圈耳環", "earring", "hoop", "#f5c542", "#f5c542"),
    j("愛心戒指", "ring", "heart", "#ff8fb1", "#ff6fa0"),
    j("貓耳髮箍", "headwear", "catEars", "#ffb3c9", "#ff8fb1"),
    j("彩珠項鍊", "necklace", "beads", "#ff8fb1", "#7fd6e8"),
    j("愛心耳環", "earring", "heartDrop", "#ff6fa0", "#ffd36b"),
    j("花朵戒指", "ring", "flower", "#ffd36b", "#ff8fb1"),
    j("星星髮夾", "headwear", "starClip", "#ffd36b", "#fff3c4"),
    j("愛心項鍊", "necklace", "heartPendant", "#f5c542", "#ff6fa0"),
    j("星星耳環", "earring", "starDrop", "#f5c542", "#fff3c4"),
    j("星星戒指", "ring", "star", "#f5c542", "#7fd6e8"),
    j("花環", "headwear", "flowerCrown", "#7ad37f", "#ff8fb1"),
    j("星星項鍊", "necklace", "starPendant", "#f5c542", "#fff3c4"),
    j("花朵耳環", "earring", "flower", "#ff9ec0", "#ffd36b"),
    j("寶石戒指", "ring", "gem", "#f5c542", "#6bb8ff"),
    j("閃亮小皇冠", "headwear", "crown", "#f5c542", "#ff6fa0"),
    j("金色項鍊", "necklace", "chain", "#f5c542", "#6bb8ff"),
  ],
  { styles: ["headwear", "earring", "ring", "necklace"] },
);

// ---------- 家具：4 個擺放位置，各 5 件（見 src/shop/catalog.ts 的 FURNITURE_SLOTS）----------
const f = (name, kind, slot, color, accent) => ({ name, look: { kind, slot, color, accent } });
category("furniture", "家具", 10, [
  f("玩具箱", "toyChest", "back-mid", "#ffb3c9", "#ffd36b"),
  f("盆栽", "plant", "edge", "#7ad37f", "#ff9a5a"),
  f("小長凳", "bench", "back-mid", "#d9a066", "#ff8fb1"),
  f("落地燈", "floorLamp", "edge", "#ffe28a", "#8a6a4a"),
  f("矮書架", "lowShelf", "back-mid", "#e8c89c", "#ff8fb1"),
  f("地球儀", "globe", "edge", "#6bb8ff", "#d9a066"),
  f("書桌", "desk", "left-front", "#e8c89c", "#ff8fb1"),
  f("書櫃", "bookshelf", "back-left", "#d9a066", "#ff8fb1"),
  f("玩具鋼琴", "toyPiano", "back-mid", "#ffffff", "#ff8fb1"),
  f("衣帽架", "hatStand", "edge", "#c98f5a", "#ff8fb1"),
  f("五斗櫃", "dresser", "back-left", "#9be8c5", "#ffffff"),
  f("畫架", "easel", "left-front", "#d9a066", "#ffffff"),
  f("魚缸", "fishTank", "back-mid", "#8ecbff", "#ffd36b"),
  f("花瓶台", "vaseStand", "edge", "#ffffff", "#ff8fb1"),
  f("衣櫃", "wardrobe", "back-left", "#ffb3c9", "#ffd36b"),
  f("遊戲帳篷", "playTent", "left-front", "#ffd36b", "#ff8fb1"),
  f("梳妝台", "dressingTable", "left-front", "#ffffff", "#ff8fb1"),
  f("玻璃展示櫃", "showcase", "back-left", "#ffffff", "#f5c542"),
  f("娃娃屋", "dollhouse", "left-front", "#ffb3c9", "#a88bf0"),
  f("城堡櫃", "castleCupboard", "back-left", "#c9b8ec", "#f5c542"),
]);

// ---------- 壁紙：10 種花紋 × 2 組配色 ----------
const WALL = [
  ["stripe", "直條紋", ["#ffe1ea", "#ffffff"], ["#d9f6e8", "#ffffff"]],
  ["dots", "圓點", ["#fff3c4", "#ffd36b"], ["#e0f0ff", "#ffffff"]],
  ["hearts", "愛心", ["#ffe1ea", "#ff8fb1"], ["#fff0f5", "#f7a8c8"]],
  ["stars", "星星", ["#dcd6f7", "#ffe28a"], ["#cfe8ff", "#ffffff"]],
  ["checks", "格子", ["#ffeaf0", "#ffc9d9"], ["#e6f7ee", "#bfeed5"]],
  ["flowers", "小花", ["#fff0f5", "#ff9ec0"], ["#eaf7e0", "#f5c542"]],
  ["clouds", "雲朵", ["#cfe8ff", "#ffffff"], ["#ffe9f0", "#ffffff"]],
  ["diamonds", "菱格", ["#efe5ff", "#c9b3f6"], ["#fff1c9", "#ffd36b"]],
  ["waves", "波浪", ["#d4f1ff", "#8ecbff"], ["#dff7ea", "#8fe0c8"]],
  ["zigzag", "鋸齒", ["#ffe1ea", "#ffb3c9"], ["#fff3c4", "#ffe28a"]],
];
const wallpaper = [];
const wallNames = [
  ["粉紅", "薄荷"],
  ["黃色", "天藍"],
  ["粉紅", "淡粉"],
  ["紫色", "天藍"],
  ["粉紅", "綠色"],
  ["粉紅", "黃綠"],
  ["天藍", "粉紅"],
  ["淡紫", "米黃"],
  ["天藍", "薄荷"],
  ["粉紅", "鵝黃"],
];
WALL.forEach(([pattern, label, a], i) => wallpaper.push({ name: `${wallNames[i][0]}${label}壁紙`, look: { pattern, base: a[0], accent: a[1] } }));
WALL.forEach(([pattern, label, , b], i) => wallpaper.push({ name: `${wallNames[i][1]}${label}壁紙`, look: { pattern, base: b[0], accent: b[1] } }));
category("wallpaper", "壁紙", 10, wallpaper);

// ---------- 地板：10 種花紋 × 2 組配色 ----------
const FLOOR = [
  ["planks", "木地板", ["#e8c89c", "#dfbc8e"], ["#c98f5a", "#b97a48"]],
  ["checker", "棋盤格地板", ["#ffffff", "#ffc9d9"], ["#ffffff", "#bfeed5"]],
  ["tiles", "方磚地板", ["#f1e6d8", "#d9c8b4"], ["#d4f1ff", "#a9d8f0"]],
  ["diagonal", "斜紋地板", ["#ffe1ea", "#ffc9d9"], ["#e6f7ee", "#bfeed5"]],
  ["carpet", "毛毯地板", ["#ffc9d9", "#ffb3c9"], ["#d9cdf5", "#c9b3f6"]],
  ["grass", "草地地板", ["#9fdc8f", "#86cc76"], ["#b8e8a0", "#a0d88c"]],
  ["stripes", "條紋地板", ["#fff3c4", "#ffe28a"], ["#cfe8ff", "#ffffff"]],
  ["dots", "圓點地板", ["#e0f0ff", "#ffffff"], ["#ffe1ea", "#ffffff"]],
  ["wave", "波浪地板", ["#d4f1ff", "#8ecbff"], ["#dff7ea", "#8fe0c8"]],
  ["parquet", "拼花木地板", ["#e8c89c", "#c98f5a"], ["#f1dcc0", "#d9a066"]],
];
const floorNames = [
  ["原木", "深木"],
  ["粉紅", "薄荷"],
  ["米色", "天藍"],
  ["粉紅", "薄荷"],
  ["粉紅", "紫色"],
  ["翠綠", "嫩綠"],
  ["鵝黃", "天藍"],
  ["天藍", "粉紅"],
  ["天藍", "薄荷"],
  ["原木", "淺木"],
];
const floor = [];
FLOOR.forEach(([pattern, label, a], i) => floor.push({ name: `${floorNames[i][0]}${label}`, look: { pattern, base: a[0], accent: a[1] } }));
FLOOR.forEach(([pattern, label, , b], i) => floor.push({ name: `${floorNames[i][1]}${label}`, look: { pattern, base: b[0], accent: b[1] } }));
category("floor", "地板", 10, floor);

// ---------- 寵物：10 種動物 × 2 種毛色 ----------
const pet = (name, kind, color, accent) => ({ name, look: { kind, color, accent } });
category("pet", "寵物", 15, [
  pet("黃色小雞", "chick", "#ffe066", "#ff9a3c"),
  pet("白色小鴨", "duck", "#ffffff", "#ff9a3c"),
  pet("粉紅小豬", "pig", "#ffb3c9", "#ff8fb1"),
  pet("白色兔兔", "rabbit", "#ffffff", "#ffb3c9"),
  pet("橘色小貓", "cat", "#ffb066", "#ffffff"),
  pet("棕色小狗", "dog", "#c98a4b", "#f1dcc0"),
  pet("金色倉鼠", "hamster", "#f0c080", "#ffffff"),
  pet("棕色小熊", "bear", "#a8683f", "#f1dcc0"),
  pet("黑白企鵝", "penguin", "#3b3550", "#ffffff"),
  pet("橘色小狐狸", "fox", "#ff9a4c", "#ffffff"),
  pet("灰色小貓", "cat", "#a9a6b8", "#ffffff"),
  pet("白色小狗", "dog", "#ffffff", "#ffb3c9"),
  pet("粉紅兔兔", "rabbit", "#ffc2d6", "#ffffff"),
  pet("黃色小鴨", "duck", "#ffe066", "#ff9a3c"),
  pet("粉橘小雞", "chick", "#ffb59a", "#ff6f4a"),
  pet("淺棕小豬", "pig", "#e8c0a0", "#f0a0a0"),
  pet("奶油倉鼠", "hamster", "#fff1d6", "#ffb3c9"),
  pet("粉紅小熊", "bear", "#ff9ec0", "#ffe1ea"),
  pet("藍色企鵝", "penguin", "#5aa9e6", "#ffffff"),
  pet("白色小狐狸", "fox", "#ffffff", "#c9b8ec"),
]);

const out = {
  _schema:
    "商店商品（由 tools/generate-shop.mjs 產生，請改產生器而不是手改這個檔）。每個 category 剛好 20 項。欄位：id、name、basePrice（調整前）、price（= basePrice + 5）、look（3D 外觀參數，型別見 src/shop/catalog.ts）、coversChest（上衣一定要蓋住胸口）、coversHips（褲子與裙子一定要蓋住髖部）。",
  _note:
    "共 11 類（GDD 3.3）。首飾是一個類別共 20 項，style 欄位為 headwear（頭飾）、earring（耳環）、ring（戒指）或 necklace（項鍊）。基礎價是暫定值，每類 20 項分 5 個價位。",
  categories,
};
writeFileSync(new URL("../content/shop.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`shop.json：${categories.length} 類，共 ${categories.reduce((n, c) => n + c.items.length, 0)} 項`);
