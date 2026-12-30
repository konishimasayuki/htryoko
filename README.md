# 株式会社HT旅 ホームページ

公開先：https://htryoko.ninjin-konishi.workers.dev

`main` にプッシュすると Cloudflare Workers が `public` フォルダを公開します。ビルドは不要です。

- `public/index.html` … ページ本体
- `public/img/` … 写真
- `wrangler.jsonc` … Cloudflare の設定

## 料金を変えるとき

`public/index.html` の中の「料金はここだけ直せば」と書かれた場所の数字を直します。料金表と申し込みフォームの両方に反映されます。

## 本公開の前にすること

- 仮の料金を本当の料金に直す
- `<meta name="robots" content="noindex">` の行を消す（検索に出すため）
