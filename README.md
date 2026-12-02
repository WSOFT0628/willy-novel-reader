# Willy 小說書房

公開閱讀端。GitHub Pages 從 `main` 的 `/docs` 部署。

`docs/catalog.json` 只收錄作者已選擇公開的作品與章節。作者工作台和草稿保存在私人網站。讀者站不會自動將工作台草稿同步至 GitHub。

每部作品包含 `id`、`title`、`genre`、`summary`、`cover`（0、1 或 2）與 `chapters`。章節包含 `id`、`title` 與 `body`。作品與章節 ID 使用小寫英數與連字號，發布後保留原 ID 以維持閱讀連結。
