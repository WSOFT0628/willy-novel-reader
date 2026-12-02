# 啟用 Willy 小說書房的私人雲端書庫

1. 建立專用 Supabase 專案並套用 migrations 裡的 SQL。
2. 在 Supabase 啟用 GitHub 登入。建立 GitHub OAuth App，回呼網址填 Supabase 專案提供的驗證回呼網址。Client secret 只填入 Supabase 的 GitHub 驗證設定。
3. 在 Supabase Redirect URLs 允許 https://wsoft0628.github.io/willy-novel-reader/studio.html 。
4. 在 docs/cloud-config.js 填入 Project URL 與 publishable key。該檔案對外公開，不可填入 OAuth Secret、service_role 或 GitHub 權杖。
5. 部署後在工作台匯入備份並儲存。登入作者帳號，首次點「上傳此裝置書庫」。第二台裝置以相同帳號登入，檢查內容與同步狀態。

公開書架仍由既有的發布功能更新。草稿書庫在 Supabase 受作者帳號與列級安全政策保護。章節同時異動時，以整份書庫的版本驗證防止後寫覆蓋前寫，衝突版本可從工作台匯出。
