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
} as const;
