// 金幣與商店數值。必須與 content/rules.json 一致（由 tests/content.test.ts 檢查）。
export const RULES = {
  coins: {
    perCorrectListeningAnswer: 1,
    perWrongListeningAnswer: -5,
    perCorrectOtherAnswer: 1,
    perWrongOtherAnswer: 0,
    perPassedLearningLevel: 1,
    minimumBalance: 0,
  },
  shop: {
    itemsPerCategory: 20,
    priceAdjustmentPerItem: 5,
  },
  // 寵物飼養（數值照「注音寵物島」）
  pet: {
    expPerLevel: 50, // 每 50 經驗升一級
    stageLevels: [1, 4, 8], // 寶寶 Lv1～3、少年 Lv4～7、成年 Lv8 起
    expPerCorrect: 2, // 答對一題
    expPerSession: 10, // 完成一局
    decayEveryMinutes: 2, // 每 2 分鐘四項各降 1
    decayFloor: 10, // 離開再回來，數值也不會低於這個值
    sadBelow: 25, // 任一項低於這個值，寵物就難過
    feedCost: 5,
    feedFood: 25,
    feedMood: 5,
    playMood: 20,
    playFood: -5,
    playClean: -8,
    playEnergy: -12,
    playMinEnergy: 15,
    playMinFood: 10,
    bathClean: 30,
    bathMood: 3,
    sleepEnergy: 50,
    sleepMood: 5,
    tapMood: 2,
    startStat: 80,
  },
} as const;
