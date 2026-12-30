# HT旅 ホームページ・予約管理

- お客様用：https://htryoko.vercel.app （https://htryoko.ninjin-konishi.workers.dev でも同じ内容が見られます）
- 管理画面：https://htryoko.vercel.app/admin/

`main` にプッシュすると、VercelとCloudflareの両方に自動で反映されます。

## ふだんの変更は管理画面で

車種・写真・料金・日ごとの料金・受付停止・民泊の写真・オプション・予約は、管理画面で変えます。データはUpstash Redis（Vercelに連携済み。`ht:` で始まるキー）に入ります。

- ログインを変えると、暗号化してRedisに保存されます。忘れたときは、Upstashで `ht:auth` を消すと初期設定に戻ります。
- `public/app.js` の中の料金は、データベースにつながらないときの予備です。

## ファイル

| 場所 | 内容 |
| --- | --- |
| `public/index.html` `zh/` `en/` `ko/` `app.js` | ホームページ |
| `public/admin/` | 管理画面 |
| `public/pay/` | 支払い・予約内容の画面 |
| `api/index.mjs` | 予約・管理のサーバー（Vercel） |
| `lib/rules.mjs` | 料金と空きの計算。`public/rules.js` と `public/app.js` にも同じものが入っているので、変えるときは3つとも直す |
| `lib/defaults.mjs` | 最初の内容 |
| `src/worker.js` `src/knowledge.js` | AIチャット（Cloudflare） |

## ネット事前決済

今はデモで、ボタンを押すと支払い済みになります（請求なし）。Stripeにつなぐときは、`api/index.mjs` の `paid` の前にCheckoutの作成と、支払い完了の通知（Webhook）を足します。`f === 'pay'` のデモ処理は必ず消してください。

## 本公開の前に

1. 管理画面のログインを変える
2. 料金を本当の金額に直す
3. 検索に出すため、`public/index.html` と `zh` `en` `ko` の `noindex` の行を消す
4. ネット事前決済をStripeにつなぐ（つなぐまでは、管理画面の設定で外す）

## AIチャット（右下のキャラ）

- AIに教える内容：`src/knowledge.js`（送迎・支払い・民泊などの案内文）。ここに書いた内容をもとに答えます。
- 料金：本番の料金が決まるまで `PRICE_READY = false`。この間、AIは金額を答えず、料金表と申し込みフォームを案内します。決まったら料金を書き足して `true` にします。
- 動き：`src/worker.js`（`POST /api/chat`）。Cloudflare Workers AI を使うため、APIキーは不要です。
- 無料プランは1日10,000 neuronsまで。使い切ると、画面側でよくある質問から答えます（翌日に自動で戻ります）。
- 同じ人からの連続送信は、1分に12回までです。
