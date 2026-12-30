/* デモの会話（管理画面の「チャット」に出る見本）。[何分前, だれ, 内容] u=お客様 a=AI s=スタッフ x=お知らせ */
export const DEMO_CHATS = [
  { lang: 'ja', dev: 'iPhone', cc: 'JP', nm: 'デモ 田中', tel: '電話 000-0000-0000', mode: 'ai', flag: 1, m: [
    [26, 'u', 'レンタカーの予約日を1日ずらしたいのですが'], [26, 'a', '予約の変更は、スタッフに引き継ぎます。この画面にお返事します。'], [26, 'x', 'auto'], [25, 'x', 'contact'], [24, 'u', '1月12日の受け取りを13日にできますか？'], [24, 'a', 'ありがとうございます。スタッフに引き継ぎます。この画面にお返事します。']] },
  { lang: 'zh', dev: 'Android', cc: 'CN', mode: 'ai', flag: 1, m: [
    [70, 'u', '可以到福冈机场接我们吗？'], [70, 'a', '可以。提前预约的话，可以到福冈机场接您。请告诉我们航班号和到达时间。'], [68, 'u', '我们有7个人，行李很多，两个儿童座椅可以吗？'], [68, 'a', '我会转交给工作人员确认，回复会显示在这个页面。'], [68, 'x', 'auto']] },
  { lang: 'ja', dev: 'Android', cc: 'JP', nm: 'デモ 山本', mode: 'ai', flag: 1, m: [
    [190, 'u', 'HARUのチェックインは何時からですか？'], [190, 'a', 'チェックインの時間は、スタッフに引き継ぎます。この画面にお返事します。'], [190, 'x', 'auto']] },
  { lang: 'ko', dev: 'iPhone', cc: 'KR', nm: 'デモ 金', tel: 'LINE: demo', mode: 'staff', flag: 0, m: [
    [420, 'u', '하우스에 짐을 미리 맡길 수 있나요?'], [420, 'a', '직원에게 전달하겠습니다. 이 화면으로 답변드리겠습니다.'], [420, 'x', 'auto'], [418, 'x', 'contact'], [395, 's', '안녕하세요, HT타비입니다. 도착 예정 시간을 알려 주시면 확인해 드리겠습니다.'], [390, 'u', '오전 11시쯤 도착합니다.'], [384, 's', '감사합니다. 확인 후 다시 연락드리겠습니다.']] },
  { lang: 'ja', dev: 'iPhone', cc: 'JP', nm: 'デモ 松尾', tel: 'メール demo@example.com', mode: 'staff', flag: 0, m: [
    [1500, 'x', 'call'], [1499, 'x', 'contact'], [1498, 'u', '社員旅行で25人です。バスの手配をお願いできますか？'], [1480, 's', 'お問い合わせありがとうございます。日程と行き先を教えてください。お見積りをお作りします。'], [1470, 'u', '3月の平日で、太宰府と糸島を回りたいです'], [1455, 's', '承知しました。お見積りをメールでお送りします。']] },
  { lang: 'en', dev: 'iPhone', cc: 'US', mode: 'ai', flag: 0, m: [
    [310, 'u', 'What is the HARU house like?'], [310, 'a', 'HARU is a three-storey house with four bedrooms. A 24-hour supermarket and a convenience store are within 250 m, and it is about 7 minutes by car from the international terminal. [[haru]]'], [308, 'u', 'Can I park two cars?'], [308, 'a', 'Yes. There are two parking spaces: the first is free and the second is paid. [[book]]']] },
  { lang: 'ja', dev: 'パソコン', cc: 'JP', mode: 'ai', flag: 0, m: [
    [900, 'u', '8人で乗れる車はありますか？'], [900, 'a', 'ハイエース グランドキャビンが10人乗りで、荷物も積めるのでおすすめです。[[cars]]'], [898, 'u', '空いている日を見たいです'], [898, 'a', '空きカレンダーで、日ごとの空きと料金を見られます。日付を押すと、そのまま申し込めます。[[cal]]']] },
  { lang: 'zh', dev: 'iPhone', cc: 'TW', mode: 'ai', flag: 0, m: [
    [2100, 'u', '租车可以用微信支付吗？'], [2100, 'a', '可以。租车可使用现金、PayPay、微信支付和支付宝付款。[[book]]']] },
  { lang: 'ja', dev: 'iPhone', cc: 'JP', mode: 'ai', flag: 0, m: [
    [3000, 'u', '子どもと一緒に行ける、おすすめの場所は？'], [3000, 'a', '太宰府は車で約30分と近く、天満宮へのお参りが楽しめます。海を見たいときは、約50分の糸島もおすすめです。[[trip]]']] },
];
