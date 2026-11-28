# 中打測速

只量打字速度的中文打字測驗：同音就算對、不用換行對齊、游標浮在目前的字上。

## 使用
直接用瀏覽器打開 `index.html` 即可（不需網路、不需安裝）。

## 檔案
- `index.html`、`src/style.css`：畫面
- `src/app.js`：輸入法事件、計時、設定、紀錄
- `src/judge.js`：同音判定、標點正規化、文章清理、計分
- `src/texts.js`：內建文章（可自行增加 `{title, body}`）
- `vendor/pinyin-pro.js`：讀音資料（pinyin-pro 3.26.0，MIT 授權，見 `vendor/pinyin-pro.LICENSE`）

## 測試
```bash
node --test tests/judge.test.js
```
