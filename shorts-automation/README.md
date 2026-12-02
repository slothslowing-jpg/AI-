# 遊戲小技巧短影音自動化（YouTube Shorts + Instagram Reels）

觀眾：8～15 歲為主（5～18 歲統一頻道）。不露臉。語言：繁體中文。

## 流程
選題庫 `topics.csv` → Claude 寫腳本 → Edge TTS 配音 → 你錄的遊戲畫面 + 字幕（FFmpeg）
→ **人工審核** → 發布 YouTube Shorts 與 Instagram Reels → 每週看數據調整選題。

```
python run.py --make          # 產生下一支（狀態變 review）
python run.py --publish 1     # 審核通過後發布
```

## 設定
```
pip install -r requirements.txt
cp .env.example .env          # 填入金鑰（.env 不會被提交）
```
- YouTube：Google Cloud 建 OAuth 用戶端（桌面應用），存成 `client_secret.json`。
  **注意**：未通過 YouTube API 稽核的專案，API 上傳的影片會被鎖成「私人」。申請稽核前，先用 `YT_PRIVACY=private` 上傳，到 YouTube Studio 手動改公開，或申請稽核。
- Instagram：需專業帳號 + 綁定 Facebook 粉專 + Meta 開發者 App（權限 `instagram_content_publish`）。API 只吃「公開網址」影片，需另外放到 R2/S3。

## 遊戲畫面素材（最大的人工部分）
`assets/gameplay/` 放你自己錄的 9:16 或 16:9 遊戲畫面（每段 30 秒以上，多錄幾段輪替）。
- 只用自己錄的畫面。先查該遊戲官方的影片營利規範（Minecraft、Roblox 都有公開準則）。
- 不使用別人的影片或有版權的配樂。TTS 配音以外不加音樂，最安全。

## 每週時間（4～6 小時）
| 事項 | 時間 |
|---|---|
| 錄遊戲素材（每週一批） | 1.5–2 小時 |
| 審核腳本事實（`fact_check`）與成品 | 1.5 小時 |
| 看數據、補題庫 | 1 小時 |
| 處理留言、雜務 | 1 小時 |

## 規範（必做）
1. **YouTube「兒童專屬」**：觀眾包含 13 歲以下，依 YouTube 規定須誠實評估。若判定為兒童專屬，`.env` 設 `YT_MADE_FOR_KIDS=true`，留言與個人化廣告會被關閉，收益較低。拿不準時，到 YouTube Studio 的說明或官方判斷工具確認，責任在頻道擁有者。
2. Instagram 規定 13 歲以上；頻道簡介寫明。
3. 不蒐集兒童個資、不辦抽獎、不要求加好友或私訊、不推抽卡儲值。
4. 聯盟連結只面向家長或青少年的學習／硬體商品，並明確揭露。
5. 內容事實要正確：遊戲版本更新會讓技巧失效，每支發布前看 `fact_check`。
6. 避免大量同質影片：每支要有不同角度與畫面，YouTube 會處理重複、低原創度內容。
7. 依各平台規定標示 AI 配音或合成內容。

## 每日排程（審核後才發布）
`--make` 可用 cron 每日自動跑；`--publish` 建議人工確認後再執行，或在你每週審核完一批後，排程發布已核准的影片。
