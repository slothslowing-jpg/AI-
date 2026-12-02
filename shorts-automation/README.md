# 趣味科學冷知識短影音自動化（YouTube Shorts + Instagram Reels）

觀眾：8～15 歲為主（5～18 歲統一頻道）。不露臉。語言：繁體中文。
不需要自己錄影：畫面用 Pexels 免費素材（發布時自動附署名），配音用 TTS。

## 流程
選題庫 `topics.csv` → 腳本（優先讀 `scripts/<id>.json`；沒有才呼叫 Anthropic API；每句配一個畫面關鍵字）→ 逐句 TTS 配音
→ Pexels 直式素材 + 字幕（FFmpeg 合成，找不到素材時用純色背景）
→ **人工審核** → 發布 YouTube Shorts 與 Instagram Reels → 每週看數據調整選題。

## 每週流程（約 3～4 小時）
```
py run.py --make 7           # 一次做 7 支（狀態 review）
# 逐支看 output\編號\final.mp4，並依 script.json 的 fact_check 查證
py run.py --approve 1 2 3    # 確認沒問題的標成核准
py run.py --schedule         # 核准的影片上傳 YouTube 並排好每天 18:00 公開
```
`--schedule` 會同時產生 `output\instagram_plan.txt`：每支影片的檔案位置、Instagram 建議排程時間與文案，照著在 Instagram 排程。
發布時間可用 `.env` 的 `PUBLISH_HOUR`（台灣時間，預設 18）調整。

## 設定
```
pip install -r requirements.txt
sudo apt-get install -y ffmpeg fonts-noto-cjk   # 字幕需要中文字型
cp .env.example .env                            # 填入金鑰（.env 不會被提交）
```
- 素材金鑰：Pexels 或 Pixabay 擇一（免費）。兩個都填時 Pexels 優先，找不到再用 Pixabay；都沒填就用純色背景。
- Anthropic API 金鑰：**選用**。`scripts/` 裡已有 10 支事先寫好的腳本，不填也能跑；補新腳本時，可請 Claude 幫忙寫成同格式的 JSON 放進 `scripts/`。
- YouTube：Google Cloud 建 OAuth 用戶端（桌面應用），存成 `client_secret.json`。
  **注意**：未通過 YouTube API 稽核的專案，API 上傳的影片會被鎖成「私人」。先上傳為私人，到 YouTube Studio 手動改公開，或申請稽核。
- Instagram：使用「Instagram 登入版 API」，需專業帳號 + Meta 開發者 App（權限 `instagram_business_basic`、`instagram_business_content_publish`），不需要 Facebook 粉專。長效金鑰約 60 天到期，需定期更新。API 只吃「公開網址」影片，需另外放到 R2/S3，並設定 `PUBLIC_VIDEO_BASE_URL`。

## 每週時間（約 3～4 小時）
| 事項 | 時間 |
|---|---|
| 審核腳本事實（`fact_check`）與成品 | 1.5–2 小時 |
| 補題庫、看數據調整 | 1 小時 |
| 處理留言、雜務 | 0.5–1 小時 |

不用錄素材，比做遊戲少約 1.5 小時。

## 規範（必做）
1. **YouTube「兒童專屬」**：觀眾包含 13 歲以下，依 YouTube 規定須誠實評估。若判定為兒童專屬，`.env` 設 `YT_MADE_FOR_KIDS=true`，留言與個人化廣告會被關閉，收益較低。拿不準時以 YouTube 官方說明為準，責任在頻道擁有者。
2. Instagram 規定 13 歲以上；頻道簡介寫明。
3. 不蒐集兒童個資、不辦抽獎、不要求加好友或私訊。
4. 聯盟連結只面向家長或青少年的書籍、教具、科學實驗組，並明確揭露。
5. **科學事實要正確**：AI 會寫錯。每支發布前看 `fact_check` 並查證；不教有危險的實驗。
6. 避免大量同質影片：每支要有不同角度，YouTube 會處理重複、低原創度內容。建議再加一點你的原創（例如固定的自創吉祥物開場）。
7. **Pexels 署名**：API 條款要求顯示指向 Pexels 的連結。程式會自動把「影片素材：Pexels（連結）」與素材作者寫進每支影片的說明欄（`credits.txt`）。素材不可冒充 Pexels 或作者背書，也不可原樣轉售；以其現行條款為準。
8. 依各平台規定標示 AI 配音或合成內容。

## 每日排程
`--make` 可用 cron 每日自動跑；`--publish` 建議審核後再執行。
