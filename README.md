# HT旅 ホームページ・予約管理

- お客様用：https://htryoko.vercel.app （https://htryoko.ninjin-konishi.workers.dev でも同じ内容が見られます）
- 管理画面：https://htryoko.vercel.app/admin/

`main` にプッシュすると、VercelとCloudflareの両方に自動で反映されます。

## ふだんの変更は管理画面で

車種・写真・料金・日ごとの料金・受付停止・民泊の写真・オプション・予約は、管理画面で変えます。データはUpstash Redis（Vercelに連携済み。`ht:` で始まるキー）に入ります。

- ログインは `z` / `z`（デモ用）。変更の画面は出していません。変えるときは、Vercelの環境変数 `ADMIN_ID` と `ADMIN_PASSWORD` を入れて、再デプロイします。
- `public/app.js` の中の料金は、データベースにつながらないときの予備です。

## ファイル

| 場所 | 内容 |
| --- | --- |
| `public/index.html` `zh/` `en/` `ko/` `app.js` | ホームページ |
| `public/admin/` | 管理画面（`feel.js` は、ばねの動き・下から出る画面・月の横スワイプ） |
| `public/pay/` | 支払い・予約内容の画面 |
| `api/index.mjs` | 予約・管理のサーバー（Vercel） |
| `lib/rules.mjs` | 料金と空きの計算。`public/rules.js` と `public/app.js` にも同じものが入っているので、変えるときは3つとも直す |
| `lib/defaults.mjs` | 最初の内容 |
| `src/worker.js` `src/knowledge.js` | AIチャット（Cloudflare） |

## ネット事前決済

今はデモで、ボタンを押すと支払い済みになります（請求なし）。Stripeにつなぐときは、`api/index.mjs` の `paid` の前にCheckoutの作成と、支払い完了の通知（Webhook）を足します。`f === 'pay'` のデモ処理は必ず消してください。

## 本公開の前に

1. ログインを変える（上の環境変数）
1. デモの予約と会話を消す（画面のボタンは外したので、サーバーの `demodel` を呼ぶ）
2. 料金を本当の金額に直す
3. 検索に出すため、`public/index.html` と `zh` `en` `ko` の `noindex` の行を消す
4. ネット事前決済をStripeにつなぐ（つなぐまでは、管理画面の設定で外す）

## AIチャット

- お客様の画面 → `/api/chat`（Vercel。会話をRedisに保存）→ `/api/ai`（Cloudflare Workers AI）の順に動きます。APIキーは不要です。
- AIが答えられないとき、お客様が「スタッフに聞く」を押したときは、管理画面の「チャット」に「⚑ 要対応」が付きます。スタッフが返事を送るとAIは止まり、「AIに戻す」か、最後の返事から24時間で再開します。
- お客様はブラウザごとの番号で見分けます。IPアドレスは会話に保存しません。会話は180日で消えます。
- AIに教える内容は `src/knowledge.js`。本番の料金が決まるまで `PRICE_READY = false` です。
- 無料プランは1日10,000 neuronsまで。使い切ると、よくある質問から答えて、スタッフに引き継ぎます。
- 動作確認：`/api/ping`（`db` と `ai` が1なら正常。5分に1回だけ実際に試します）

## デモ

2027年1月31日まで、半分くらいをデモ予約で埋めています（`lib/demo.mjs`）。「チャット」には見本の会話が入っています（`lib/demochat.mjs`）。消すボタンは画面から外しています。
