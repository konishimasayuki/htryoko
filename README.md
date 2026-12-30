# 株式会社HT旅 ホームページ

公開先：https://htryoko.ninjin-konishi.workers.dev

`main` にプッシュすると Cloudflare Workers が `public` フォルダを公開します。ビルドは不要です。

- `public/index.html` … ページ本体（日本語）
- `public/zh/` `public/en/` `public/ko/` … 中国語・英語・韓国語のページ（中身は同じ作り）
- `public/app.js` … 料金・翻訳・動き（全言語で共通）
- `public/img/` … 写真
- `wrangler.jsonc` … Cloudflare の設定

## 料金を変えるとき

`public/app.js` の先頭にある「料金はここだけ直せば」の数字を直します。全言語の料金表と申し込みフォームに反映されます。

## 文章を変えるとき

日本語の文を変えたら、`public/app.js` の `DIC`（言葉の表）の左側も同じ文に直し、右側の中国語・英語・韓国語も直します。

## 本公開の前にすること

- 仮の料金を本当の料金に直す
- `<meta name="robots" content="noindex">` の行を、4つの `index.html` すべてから消す（検索に出すため）

## AIチャット（右下のキャラ）

- AIに教える内容：`src/knowledge.js`（送迎・支払い・民泊などの案内文）。ここに書いた内容をもとに答えます。
- 料金：本番の料金が決まるまで `PRICE_READY = false`。この間、AIは金額を答えず、料金表と申し込みフォームを案内します。決まったら料金を書き足して `true` にします。
- 動き：`src/worker.js`（`POST /api/chat`）。Cloudflare Workers AI を使うため、APIキーは不要です。
- 無料プランは1日10,000 neuronsまで。使い切ると、画面側でよくある質問から答えます（翌日に自動で戻ります）。
- 同じ人からの連続送信は、1分に12回までです。
