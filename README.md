# Willy 小說書房

Willy 的原創小說網站，分成兩個部分：

- **讀者書架**：<https://wsoft0628.github.io/willy-novel-reader/>
- **作者工作台**：<https://wsoft0628.github.io/willy-novel-reader/studio.html>

網站由 GitHub Pages 從 `main` 分支的 `docs/` 資料夾部署，推送到 `main` 後約一分鐘會上線。

## 資料怎麼流動

```
作者工作台 ──儲存──► 本機瀏覽器（IndexedDB）
     │        └──同步──► Supabase 私人書庫（只有作者帳號能讀寫）
     │
     └──發布──► GitHub：docs/catalog.json ──► 讀者書架
```

- **儲存**：草稿先存進目前瀏覽器的 IndexedDB，大型書庫也放得下。
- **雲端存稿**：用 GitHub 帳號登入後，書庫會同步到 Supabase，讓多台裝置共用同一份草稿。每次存檔都帶著版本號，兩台裝置同時修改時，後寫的不會蓋掉先寫的，衝突的版本可以另外匯出。
- **發布**：工作台用 GitHub Fine-grained token 把 `docs/catalog.json` 提交到這個 repo。token 只用在那一次提交，不會存起來。發布前會先核對線上版本，避免蓋掉別台裝置剛發布的內容。
- **公開範圍**：只有勾選「上架」的作品和章節會寫進 `catalog.json`。草稿只留在瀏覽器和 Supabase。

> 每次發布都會在 repo 留下一筆「Publish Willy novel bookshelf」提交，這是正常的。

## 功能

### 讀者書架（`index.html`、`reader.js`、`reader.css`）

- 書架首頁有「繼續閱讀」卡片，記得上次讀到哪一章、讀到多少
- 作品頁顯示類型標籤、字數、章數、作品簡介，章節目錄可以搜尋、切換排序
- 章節頁頂部固定工具列（上一章、目錄、閱讀設定、下一章）和閱讀進度條；手機版工具列在畫面下方
- 閱讀設定：六種背景主題（淡雅白、羊皮卷、護眼綠、煙雨青、櫻花粉、夜間）、字級、明體或黑體、連續捲動或左右翻頁、跳至章節
- 書架有夜間模式切換
- 閱讀進度與設定只存在讀者自己的瀏覽器

### 作者工作台（`studio.html`、`studio.js`、`studio.css`）

- 三欄版面：章節列表（顯示上架或草稿狀態、每章字數）、編輯區、作品設定
- 章節搜尋、依章號排序（認得「第 12 章」和「第十二章」）、上下移動、新增與刪除
- 匯入章節：一次選多個 Word（.docx）或文字檔（.txt）匯入，詳見下方「從 Google Drive 匯入章節」
- 插入標點按鈕：「」、『』、——、……、場景分隔；先選取文字再按「」會把文字包進引號
- 專注寫作模式、字元數統計
- 作品設定：書名、類型、簡介、上傳封面（自動縮圖）、預設封面色系
- 用真實讀者版面預覽章節或作品頁，可切換桌面版或手機版
- 雲端存稿、日夜模式、匯出或匯入 JSON 備份、複製公開書架連結

## 從 Google Drive 匯入章節

1. 在 Google Drive 選取要匯入的文件（可多選），按右鍵「下載」。Google 文件會自動轉成 Word 檔（.docx），多個檔案會打包成 zip，先解壓縮。
2. 在工作台選好作品，按左側「匯入章節」，選取下載的檔案。
3. 章名的決定方式：文件第一行如果是「第 X 章 …」，就用它當章名並從正文移除；否則用檔名當章名。
4. 有章號的章節會插到對應位置；已有同名章節時會先詢問要取代還是略過；用「新增章節」建立、還沒寫內容的空白章節，會直接被同章號的檔案填入。
5. 匯入的新章節都是草稿。按「儲存」後，確認內容沒問題，再到「發布」勾選上架。

檔案只在你的瀏覽器裡讀取，不會上傳到任何地方。支援 .docx、.txt（UTF-8 或 Big5）、.md；舊版 .doc 請先另存成 .docx。

## 檔案

| 路徑 | 用途 |
|---|---|
| `docs/index.html` `docs/reader.js` `docs/reader.css` | 讀者書架 |
| `docs/studio.html` `docs/studio.js` `docs/studio.css` | 作者工作台 |
| `docs/base.css` | 兩邊共用的顏色、字體、按鈕、表單樣式 |
| `docs/catalog.json` | 公開書架資料，由工作台發布時自動產生，不要手動編輯 |
| `docs/cloud-config.js` | Supabase 專案網址與 publishable key（公開資訊） |
| `supabase/` | 私人雲端書庫的資料表與權限設定，啟用步驟見 `supabase/README.md` |
| `CHANGELOG.md` | 版本紀錄 |

## 安全注意事項

- `docs/cloud-config.js` 對外公開，只能放 Supabase 的 Project URL 和 publishable key，不可放 service_role key、OAuth secret 或 GitHub token。
- 發布用的 GitHub token 請限定只能存取這個 repo，權限只開 Contents 讀寫。
- Supabase 的資料表只允許 GitHub 帳號 ID `100460329` 讀寫。

## 修改網站時

1. 改完 CSS 或 JS 後，記得把 `index.html` 或 `studio.html` 裡的 `?v=` 版本號一起更新，讀者才不會拿到瀏覽器裡的舊檔案。
2. 在 `CHANGELOG.md` 補上這次改了什麼。
