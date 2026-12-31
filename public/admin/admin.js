/* HT旅 管理画面 */
import { carDay, carHours, carQuote, dadd, ddow, dnum, hShort, haruDay, haruQuote, house, isHoliday, leftOf, stockOf } from '/rules.js';
import { pager, sheet } from '/admin/feel.js';
const $ = (i) => document.getElementById(i), esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`), num = (n) => Number(n || 0).toLocaleString('ja-JP'), yen = (n) => num(n) + '円', W = '日月火水木金土', jd = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}（${W[ddow(s)]}）`;
let S = null, tab = 'yo', ui = { v: 'tl', from: '', flt: 'next', it: 'haru', h: 0, m: '', sel: new Set() }, dirty = null;
const ST = { hold: '決済待ち', late: '期限切れ', request: '要確認', ok: '確定', done: '完了', cancel: 'キャンセル' };
/* 支払いのバッジ：済みは緑、まだは赤のふちどり */
const payB = (b) => { const s = st(b), [c, t] = b.pay === 'demo' ? ['y', '支払い済み・ネット'] : b.pay === 'cash' ? ['y', '支払い済み・現地'] : b.pay === 'refund' ? ['z', '返金済み'] : s === 'cancel' || s === 'late' ? ['z', '支払いなし'] : b.how === 'online' ? ['n', '未払い・ネット決済待ち'] : ['n', '未払い・現地決済']; return `<span class="pb ${c}">${t}</span>`; };
const TIMES = Array.from({ length: 19 }, (_, i) => `${9 + (i >> 1)}:${i % 2 ? '30' : '00'}`);
const st = (b) => (b.st === 'hold' && b.exp <= Date.now() ? 'late' : b.st), live = (b) => ['hold', 'request', 'ok', 'done'].includes(st(b));
let tt; const toast = (t, er) => { const e = $('ts'); e.textContent = t; e.className = 'on' + (er ? ' er' : ''); clearTimeout(tt); tt = setTimeout(() => (e.className = ''), er ? 4500 : 2200); };
const MSG = { busy: '試した回数が多すぎます。10分ほど待ってください。', login: 'IDかパスワードが違います。', server: 'データベースにつながりません。少し待ってからやり直してください。', input: '入力内容を確認してください。', nocar: 'ホームページに出す車が1台は必要です。', nohouse: 'ホームページに出す宿が1軒は必要です。', photo: 'この写真は使えませんでした。別の写真を選んでください。', cur: '今のパスワードが違います。', short: 'パスワードは8文字以上にしてください。', none: '見つかりませんでした。' };
const api = async (a, b = {}) => {
  let x, j;
  try { x = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a, ...b }) }); j = await x.json(); } catch { throw { e: 'net', m: '通信できませんでした。電波を確認して、もう一度押してください。' }; }
  if (x.ok) return j;
  if (j.e === 'auth') { S = null; SH.kill(); login(); }
  throw { ...j, m: MSG[j.e] || 'うまくいきませんでした。もう一度押してください。' };
};
/* 押している間は二度押しできないようにする */
const run = async (btn, fn) => { if (btn) btn.disabled = true; try { return await fn(); } catch (e) { if (!e.m) console.error(e); toast(e.m || 'うまくいきませんでした。', 1); } finally { if (btn?.isConnected) btn.disabled = false; } };
const use = (skip) => { const u = {}; for (const b of S.bk) if (live(b) && b.id !== skip) for (const [i, a, z] of spansOf(b)) for (let d = a; d <= z; d = dadd(d, 1)) (u[i] ??= {})[d] = (u[i][d] || 0) + 1; return u; };
const spansOf = (b) => [...(b.car ? [[b.car.id, b.car.d1, b.car.d2]] : []), ...(b.haru ? [[b.haru.id || 'haru', b.haru.ci, dadd(b.haru.co, -1)]] : [])];
const HO = (i) => house(S.cfg, i), hs = (b) => { const h = HO(b.haru.id); return h ? hShort(h) : (b.haru.n || 'HARU').replace(/^民泊/, ''); };
const carName = (i) => HO(i)?.n || S.cfg.cars.find((c) => c.id === i)?.n || i;
const what = (b) => [b.car && `${b.car.n} ${jd(b.car.d1)}${b.car.t1}→${jd(b.car.d2)}${b.car.t2}`, b.haru && `${hs(b)} ${jd(b.haru.ci)}→${jd(b.haru.co)} ${dnum(b.haru.co) - dnum(b.haru.ci)}泊`].filter(Boolean);
const first = (b) => [b.car?.d1, b.haru?.ci].filter(Boolean).sort()[0], last = (b) => [b.car?.d2, b.haru?.co].filter(Boolean).sort().at(-1);
const put = (b) => { const i = S.bk.findIndex((x) => x.id === b.id); if (i < 0) S.bk.push(b); else S.bk[i] = b; };

/* ---------- ログイン ---------- */
function login() {
  $('app').innerHTML = `<div id="lo"><form><img src="/favicon.svg" alt=""><h1>HT旅 管理</h1><label class="f"><span>ID</span><input id="li" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label><label class="f"><span>パスワード</span><input id="lp" type="password" autocomplete="current-password" required></label><p class="er" id="le" role="alert"></p><button class="bt f">ログイン</button></form></div>`;
  $('lo').firstChild.onsubmit = async (e) => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; try { await api('login', { id: $('li').value.trim(), pw: $('lp').value }); await start(); } catch (x) { $('le').textContent = x.m || 'うまくいきませんでした。'; b.disabled = false; } };
}
const start = async () => { S = await api('load'); ui.from ||= dadd(S.today, -1); ui.m ||= S.today.slice(0, 7); draw(); };
const IC = { ct: '<path d="M4 5h16v11H11l-5 4v-4H4zM8 10.500h8"/>', yo: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M7.500 15h4"/>', ry: '<path d="M6 4l6 8 6-8M12 12v8M7 13h10M7 17h10"/>', ca: '<path d="M3 16v-4l2-5h12l3 5h1v4h-2M8 16h7M3 12h17"/><circle cx="6" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>', mi: '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>', se: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>' };
const TABS = [['yo', '予約'], ['ct', 'チャット'], ['ry', '料金'], ['ca', '車種'], ['mi', '民泊'], ['se', '設定']];
function draw() {
  $('app').innerHTML = `<header><img src="/favicon.svg" alt=""><b>HT旅 管理</b><a href="/" target="_blank" rel="noopener">サイト</a><button data-x="out">ログアウト</button></header><nav id="nav" aria-label="メニュー">${TABS.map(([k, t]) => `<button data-tab="${k}"${k === tab ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>${t}</button>`).join('')}</nav><main id="mn"></main>`;
  badge(); view();
}
const badge = () => { for (const [k, n] of [['yo', S.bk.filter((b) => st(b) === 'request').length], ['ct', S.ch.filter((c) => c.flag).length]]) { const b = document.querySelector(`[data-tab=${k}]`); b?.querySelector('i')?.remove(); if (n) b?.insertAdjacentHTML('beforeend', `<i aria-label="要対応${n}件">${n}</i>`); } };
const V = {};
const view = () => { $('mn').innerHTML = V[tab](); V[tab].after?.(); };
const go = (t) => { if (dirty && !confirm('保存していない変更があります。保存せずに移動しますか？')) return; dirty = null; tab = t; ui.sel.clear(); draw(); scrollTo(0, 0); };
/* 下から出る画面。書きかけがあるときは、閉じる前に確かめる */
let typed = false; const SH = sheet($('dg'), () => !typed || confirm('書きかけの内容があります。保存せずに閉じますか？'));
addEventListener('beforeunload', (e) => dirty && e.preventDefault());

/* ---------- 予約 ---------- */
V.yo = () => {
  const T = S.today, m = T.slice(0, 7), rq = S.bk.filter((b) => st(b) === 'request').length, td = S.bk.filter((b) => ['ok', 'request'].includes(st(b)) && [b.car?.d1, b.car?.d2, b.haru?.ci, b.haru?.co].includes(T)).length, sm = S.bk.filter((b) => ['ok', 'done'].includes(st(b)) && first(b).startsWith(m)).reduce((a, b) => a + b.total, 0);
  return `<div class="hd"><h1>予約</h1><button class="bt f" data-x="new">＋ 予約を追加</button></div><div class="nums"><button class="${rq ? 'al' : ''}" data-flt="request"><span>要確認</span><b>${rq}<small>件</small></b></button><button data-flt="today"><span>今日の出入り</span><b>${td}<small>件</small></b></button><div><span>${+m.slice(5)}月の確定</span><b style="font-size:${sm > 999999 ? 17 : 20}px">${num(sm)}<small>円</small></b></div></div>
<div class="hd"><div class="sg"><button data-v="tl" aria-pressed="${ui.v === 'tl'}">スケジュール</button><button data-v="li" aria-pressed="${ui.v === 'li'}">一覧</button></div>${ui.v === 'tl' ? `<div class="bts" style="margin:0"><button class="bt s" data-mv="-14" aria-label="2週間前">‹</button><button class="bt s" data-mv="0">今日</button><button class="bt s" data-mv="14" aria-label="2週間後">›</button></div>` : ''}</div>${ui.v === 'tl' ? timeline() : list()}`;
};
const DN = 35;
const timeline = () => {
  const D = Array.from({ length: DN }, (_, i) => dadd(ui.from, i)), end = D.at(-1), cw = 46;
  const rows = [...S.cfg.houses.map((h) => [h.id, h.n, 1]), ...S.cfg.cars.map((c) => [c.id, c.n, Math.max(1, c.stock)])];
  for (const b of S.bk) { if (!live(b)) continue; if (b.car && !rows.some((r) => r[0] === b.car.id)) rows.push([b.car.id, b.car.n + '（削除済み）', 1]); const i = b.haru && (b.haru.id || 'haru'); if (i && !rows.some((r) => r[0] === i)) rows.push([i, (b.haru.n || 'HARU') + '（削除済み）', 1]); }
  let h = `<div class="tl" id="tl"><div class="tr th"><div class="tn">${+ui.from.slice(0, 4)}年</div><div class="tk">${D.map((d) => `<div class="td ${d === S.today ? 'to' : ''} ${isHoliday(d) ? 'd0' : 'd' + ddow(d)}">${d.slice(8) === '01' || d === D[0] ? `${+d.slice(5, 7)}/${+d.slice(8)}` : +d.slice(8)}<small>${W[ddow(d)]}</small></div>`).join('')}</div></div>`;
  for (const [id, n, k] of rows) {
    const L = []; /* 重ならないように段を分ける */
    for (const b of S.bk.filter(live).sort((a, z) => (first(a) < first(z) ? -1 : 1))) for (const [i, a, z] of spansOf(b)) { if (i !== id) continue; let q = L.findIndex((l) => l.z < a); if (q < 0) { q = L.length; L.push({ z: '', x: [] }); } L[q].z = z; if (z >= ui.from && a <= end) L[q].x.push([b, a, z]); }
    const used = L.filter((l, i) => l.x.length || i < k); while (used.length < k) used.push({ x: [] });
    used.forEach((l, i) => { h += `<div class="tr"><div class="tn">${esc(n)}${k > 1 ? `<br>${i + 1}台目` : ''}</div><div class="tk">${D.map((d) => `<button class="td ${S.ov[id]?.[d]?.x ? 'cl' : ''} ${d === S.today ? 'to' : [0, 6].includes(ddow(d)) || isHoliday(d) ? 'we' : ''}" data-add="${id}|${d}" aria-label="${esc(n)} ${jd(d)} に予約を追加" tabindex="-1"></button>`).join('')}${l.x.map(([b, a, z]) => { const s = Math.max(0, dnum(a) - dnum(ui.from)), e = Math.min(DN - 1, dnum(z) - dnum(ui.from)); return `<button class="br ${st(b)}" data-bk="${b.id}" style="left:${s * cw + 2}px;width:${(e - s + 1) * cw - 5}px">${esc(b.nm)}</button>`; }).join('')}</div></div>`; });
  }
  return h + `</div><div class="lg"><span><i style="background:var(--k)"></i>確定</span><span><i style="background:var(--o)"></i>要確認</span><span><i style="background:#6a7d8a"></i>決済待ち</span><span><i style="background:#d5dce1"></i>受付停止</span></div><p class="hp">空いているマスを押すと、電話などで受けた予約を追加できます。</p>`;
};
const FL = [['next', 'これから', (b) => ['ok', 'request', 'hold'].includes(st(b)) && last(b) >= S.today], ['request', '要確認', (b) => st(b) === 'request'], ['today', '今日の出入り', (b) => ['ok', 'request'].includes(st(b)) && [b.car?.d1, b.car?.d2, b.haru?.ci, b.haru?.co].includes(S.today)], ['past', '過去・完了', (b) => st(b) !== 'cancel' && st(b) !== 'late' && (last(b) < S.today || st(b) === 'done')], ['cancel', 'キャンセル・期限切れ', (b) => ['cancel', 'late'].includes(st(b))]];
const list = () => {
  const r = S.bk.filter(FL.find((f) => f[0] === ui.flt)[2]).sort((a, b) => (first(a) < first(b) ? -1 : 1)); if (['past', 'cancel'].includes(ui.flt)) r.reverse();
  return `<div class="ch">${FL.map((f) => `<button data-flt="${f[0]}" aria-pressed="${f[0] === ui.flt}">${f[1]}</button>`).join('')}</div>${r.length ? `<ul class="li">${r.slice(0, 200).map((b) => `<li><button data-bk="${b.id}"><b>${esc(b.nm)}</b><span class="st ${st(b)}">${ST[st(b)]}</span><span>${what(b).map(esc).join('<br>')}</span><em>${yen(b.total)}</em>${payB(b)}</button></li>`).join('')}</ul>` : '<p class="no">この条件の予約はありません。</p>'}`;
};

/* 予約の詳細 */
const dlg = (title, body, foot = '') => { const d = $('dg'); d.innerHTML = `<div class="dh"><i></i><b>${title}</b><button data-x="close" aria-label="閉じる">×</button></div><div class="db">${body}</div>${foot ? `<div class="df">${foot}</div>` : ''}`; typed = false; SH.show(); d.querySelector('.db').scrollTop = 0; };
const row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
const tel = (b) => { const t = esc(b.tel), n = b.tel.replace(/[^\d+]/g, ''); return b.via === '電話' && n.length > 6 ? `<a href="tel:${n}">${t}</a>` : b.via === 'メール' && /^[^\s@?&]+@[^\s@?&]+$/.test(b.tel) ? `<a href="mailto:${t}">${t}</a>` : t; };
const rowName = (r) => (r.t === 'car' ? `${r.n} ${r.h <= 24 ? (r.h <= 6 ? 6 : r.h <= 12 ? 12 : 24) + '時間まで' : r.f + '日' + (r.x ? 'と' + r.x + '時間' : '')}` : r.t === 'opt' ? r.n + (r.D > 1 ? `（${r.D}日）` : '') : { wd: `${r.n || 'HARU'} 平日${r.k}泊`, we: `${r.n || 'HARU'} 休前日${r.k}泊`, cl: `${r.n || 'HARU'} 清掃料`, pk: `2台目の駐車 ${r.k}泊` }[r.t]);
const detail = (id) => {
  const b = S.bk.find((x) => x.id === id), s = st(b), cap = b.car && S.cfg.cars.find((c) => c.id === b.car.id)?.s, al = [];
  if (b.car && s !== 'cancel' && [b.car.d1, b.car.d2].some((d) => S.cfg.set.hol.includes(ddow(d)))) al.push('受け渡しが、レンタカーの休業日に当たっています。'); { const h = b.haru && HO(b.haru.id); if (h?.cap && b.ad + b.kd > h.cap) al.push(`${b.ad + b.kd}人は、${hShort(h)}の定員（${h.cap}人）を超えています。`); } if (cap && b.ad + b.kd > cap) al.push(`${b.ad + b.kd}人は、この車の定員（${cap}人）を超えています。`);
  dlg(`${esc(b.nm)} 様`, `<p><span class="st ${s}">${ST[s]}</span> ${payB(b)}</p>${al.length ? `<div class="warn" style="margin:12px 0 0">${al.join('<br>')}</div>` : ''}<dl style="margin-top:8px">${row('予約番号', esc(b.id))}${b.car ? row('レンタカー', esc(b.car.n)) + row('受け取り', `${jd(b.car.d1)} ${esc(b.car.t1)}`) + row('返却', `${jd(b.car.d2)} ${esc(b.car.t2)}`) + (b.car.opts.length ? row('オプション', b.car.opts.map((i) => esc(S.cfg.opts.find((o) => o.id === i)?.n || i)).join('<br>')) : '') + (b.car.fl ? row('送迎', esc(b.car.fl)) : '') : ''}${b.haru ? row(esc(HO(b.haru.id)?.n || b.haru.n || '民泊'), `${jd(b.haru.ci)} → ${jd(b.haru.co)}`) + (b.haru.park ? row('2台目の駐車', '使う') : '') : ''}${row('人数', `大人${b.ad}人・子ども${b.kd}人`)}${row(esc(b.via), tel(b))}${b.memo ? row('ご要望', esc(b.memo)) : ''}${row('受付', `${{ web: 'ホームページ', demo: 'デモ' }[b.src] || 'スタッフ'}・${new Date(b.at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'short', timeStyle: 'short' })}${b.lang !== 'ja' ? '・' + { zh: '中国語', en: '英語', ko: '韓国語' }[b.lang] : ''}`)}${b.rows.map((r) => row(esc(rowName(r)), r.y == null ? '別途確認' : r.y ? yen(r.y) : '無料')).join('')}${row('合計（税込）', `<span style="font-size:22px;color:var(--b)">${yen(b.total)}</span>`)}</dl><label class="f" style="margin-top:16px"><span>スタッフ用メモ</span><textarea id="nt" maxlength="1000">${esc(b.note)}</textarea></label><button class="bt s" data-st='{"note":1}'>メモを保存</button>`,
    `${s === 'request' || s === 'hold' || s === 'late' ? `<button class="bt f" data-st='{"st":"ok"}'>確定にする</button>` : ''}${s === 'ok' ? `<button class="bt f" data-st='{"st":"done"}'>完了にする</button>` : ''}${s === 'cancel' ? `<button class="bt" data-st='{"st":"request"}'>予約を戻す</button>` : ''}${!b.pay && ['ok', 'done', 'request'].includes(s) ? `<button class="bt" data-st='{"pay":"cash"}'>代金を受け取った</button>` : ''}${s === 'cancel' && b.pay && b.pay !== 'refund' ? `<button class="bt" data-st='{"pay":"refund"}'>返金した</button>` : ''}<button class="bt" data-x="edit">変更</button>${s !== 'cancel' ? `<button class="bt r" data-st='{"st":"cancel"}'>キャンセル</button>` : ''}`);
  $('dg').dataset.id = id;
};
/* 予約の追加・変更 */
const form = (b, pre = {}) => {
  const c = b?.car || (pre.id && !HO(pre.id) ? { id: pre.id, d1: pre.d, t1: '10:00', d2: dadd(pre.d, 1), t2: '10:00', opts: [], fl: '' } : null), h = b?.haru || (pre.id && HO(pre.id) ? { id: pre.id, ci: pre.d, co: dadd(pre.d, 1), park: 0 } : null), T = S.today, tm = (v) => TIMES.map((t) => `<option${t === v ? ' selected' : ''}>${t}</option>`).join('');
  dlg(b ? '予約を変更' : '予約を追加', `<form id="bf"><div class="cks"><label class="ck"><input type="checkbox" id="f_c"${c ? ' checked' : ''}>レンタカー</label><label class="ck"><input type="checkbox" id="f_h"${h ? ' checked' : ''}>民泊</label></div>
<div id="f_cb"><label class="f"><span>車種</span><select id="f_id">${S.cfg.cars.map((x) => `<option value="${x.id}"${x.id === c?.id ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label><div class="g2"><label class="f"><span>受け取り日</span><input type="date" id="f_d1" value="${c?.d1 || T}"></label><label class="f"><span>時間</span><select id="f_t1">${tm(c?.t1 || '10:00')}</select></label><label class="f"><span>返却日</span><input type="date" id="f_d2" value="${c?.d2 || dadd(T, 1)}"></label><label class="f"><span>時間</span><select id="f_t2">${tm(c?.t2 || '10:00')}</select></label></div><span class="lb">オプション</span><div class="cks">${S.cfg.opts.map((o) => `<label class="ck"><input type="checkbox" data-o="${o.id}"${c?.opts.includes(o.id) ? ' checked' : ''}>${esc(o.n)}</label>`).join('')}</div><label class="f"><span>送迎の便名・駅名</span><input id="f_fl" value="${esc(c?.fl)}" maxlength="120"></label></div>
<div id="f_hb"><label class="f"><span>宿</span><select id="f_hi">${S.cfg.houses.map((x) => `<option value="${x.id}"${x.id === (h?.id || 'haru') ? ' selected' : ''}>${esc(x.n)}（${esc(x.ar)}）</option>`).join('')}</select></label><div class="g2"><label class="f"><span>チェックイン</span><input type="date" id="f_ci" value="${h?.ci || T}"></label><label class="f"><span>チェックアウト</span><input type="date" id="f_co" value="${h?.co || dadd(T, 1)}"></label></div><label class="ck" id="f_pl"><input type="checkbox" id="f_pk"${h?.park ? ' checked' : ''}>2台目の駐車を使う</label></div>
<div class="g2"><label class="f"><span>大人</span><input type="number" inputmode="numeric" id="f_ad" min="1" max="50" value="${b?.ad ?? 2}"></label><label class="f"><span>子ども</span><input type="number" inputmode="numeric" id="f_kd" min="0" max="50" value="${b?.kd ?? 0}"></label></div><label class="f"><span>お名前</span><input id="f_nm" maxlength="60" value="${esc(b?.nm)}"></label><div class="g2"><label class="f"><span>連絡の方法</span><select id="f_via">${['電話', 'メール', 'LINE', 'WeChat', 'WhatsApp'].map((v) => `<option${v === b?.via ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label class="f"><span>連絡先</span><input id="f_tel" maxlength="120" value="${esc(b?.tel)}"></label></div><label class="f"><span>ご要望</span><textarea id="f_memo" maxlength="1000">${esc(b?.memo)}</textarea></label><label class="f y" data-u="円"><span>合計（税込）</span><input type="number" inputmode="numeric" id="f_to" min="0"></label><p class="hp" id="f_q" style="margin:-8px 0 12px"></p><p class="er" id="f_e" role="alert"></p></form>`, `<button class="bt" data-x="close">やめる</button><button class="bt f" data-x="bsave">保存</button>`);
  $('dg').dataset.id = b?.id || '';
  let man = !!b, was = b?.total;
  const calc = () => { const o = grab(); $('f_cb').hidden = !o.car; $('f_hb').hidden = !o.haru; $('f_pl').hidden = !HO($('f_hi').value)?.park; let q = null; try { if ((o.car && !(carHours(o.car) > 0)) || (o.haru && !(o.haru.co > o.haru.ci))) throw 0; q = (o.car ? carQuote(S.cfg, S.ov, o.car).sum : 0) + (o.haru ? haruQuote(S.cfg, S.ov, o.haru).sum : 0); } catch {} $('f_q').innerHTML = q === null ? '日付と時間を確認してください。' : `料金表での計算：${yen(q)}${man && +$('f_to').value !== q ? ` <button type="button" class="bt s" id="f_u">この金額にする</button>` : ''}`; if (!man && q !== null) $('f_to').value = q; if ($('f_u')) $('f_u').onclick = () => { man = false; calc(); }; };
  $('f_to').value = was ?? ''; $('f_to').addEventListener('input', () => (man = true)); $('bf').addEventListener('input', calc); $('bf').addEventListener('change', calc); $('bf').onsubmit = (e) => e.preventDefault(); calc();
};
const grab = () => ({ car: $('f_c').checked ? { id: $('f_id').value, d1: $('f_d1').value, t1: $('f_t1').value, d2: $('f_d2').value, t2: $('f_t2').value, opts: [...document.querySelectorAll('[data-o]:checked')].map((e) => e.dataset.o), fl: $('f_fl').value } : null, haru: $('f_h').checked ? { id: $('f_hi').value, ci: $('f_ci').value, co: $('f_co').value, park: $('f_pk').checked ? 1 : 0 } : null, ad: +$('f_ad').value, kd: +$('f_kd').value });
const bsave = async (force) => {
  const o = grab(), E = (t) => { $('f_e').textContent = t; $('f_e').scrollIntoView({ block: 'center' }); };
  if (!o.car && !o.haru) return E('レンタカーか民泊を選んでください。'); if (!$('f_nm').value.trim()) return E('お名前を入れてください。'); if (o.car && !(carHours(o.car) > 0)) return E('返却は、受け取りより後にしてください。'); if (o.haru && !(o.haru.co > o.haru.ci)) return E('チェックアウトは、チェックインより後にしてください。');
  const old = S.bk.find((x) => x.id === $('dg').dataset.id);
  try { const { bk } = await api('save', { id: old?.id, o, nm: $('f_nm').value, via: $('f_via').value, tel: $('f_tel').value, memo: $('f_memo').value, note: old?.note || '', total: $('f_to').value, force }); put(bk); draw(); toast('保存しました'); detail(bk.id); } catch (e) { if (e.e === 'full') { if (confirm(`${jd(e.d)} は、もう空きがありません。重ねて登録しますか？`)) return bsave(1); return; } E(e.m); }
};

/* ---------- チャット ---------- */
const LN = { ja: '日本語', zh: '中国語', en: '英語', ko: '韓国語' }, cname = (c) => (c.nm || `お客様${c.no}`) + (c.demo && !c.nm ? '（デモ）' : ''), when = (t) => new Date(t).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const country = (c) => { try { return c ? new Intl.DisplayNames('ja', { type: 'region' }).of(c) : ''; } catch { return ''; } };
const CF = [['flag', '要対応', (c) => c.flag], ['staff', 'スタッフ対応中', (c) => c.mode === 'staff'], ['all', 'すべて', () => 1]];
const cst = (c) => (c.flag ? '<span class="st request">⚑ 要対応</span>' : c.mode === 'staff' ? '<span class="st">スタッフ対応中</span>' : '<span class="st done">AIが対応</span>');
V.ct = () => { ui.cf ||= S.ch.some((c) => c.flag) ? 'flag' : 'all'; const l = S.ch.filter(CF.find((f) => f[0] === ui.cf)[2]); return `<div class="hd"><h1>チャット</h1></div><div class="ch">${CF.map((f) => `<button data-cf="${f[0]}" aria-pressed="${f[0] === ui.cf}">${f[1]}（${S.ch.filter(f[2]).length}）</button>`).join('')}</div>${l.length ? `<ul class="li">${l.slice(0, 300).map((c) => `<li><button data-chat="${c.id}"><b>${esc(cname(c))}</b>${cst(c)}<span>${esc(c.last || 'スタッフへの問い合わせ')}</span><em style="font-weight:500;font-size:14px">${when(c.up)}</em></button></li>`).join('')}</ul>` : `<p class="no">${ui.cf === 'flag' ? '対応が必要な会話はありません。' : '会話はまだありません。'}</p>`}<p class="hp" style="margin-top:14px">同じスマホ・同じブラウザからの会話は、同じお客様としてまとまります。最後の会話から180日たつと自動で消えます。</p>`; };
const XT = { call: 'お客様が「スタッフに聞く」を押しました', auto: 'AIが答えられず、スタッフに引き継ぎました', fail: 'AIにつながらず、スタッフに引き継ぎました', contact: 'お客様が連絡先を入れました', toai: 'AIの対応に戻しました' };
let CC = null;
const logHtml = (l) => l.map((m) => (m.r === 'x' ? `<p class="x">${XT[m.t] || ''}<small>${when(m.at)}</small></p>` : `<div class="${m.r}"><small>${{ u: 'お客様', a: 'AI', s: 'スタッフ' }[m.r]}・${when(m.at)}</small>${esc(m.t.replace(/\[\[\w+\]\]/g, '').trim())}</div>`)).join('');
const setChat = (r) => { const i = S.ch.findIndex((c) => c.id === r.m.id); if (i < 0) S.ch.unshift(r.m); else S.ch[i] = r.m; badge(); if (tab === 'ct') view(); };
const chatHead = (c) => `${cst(c)}<dl style="margin-top:6px">${c.tel ? row('連絡先', esc(c.tel)) : ''}${row('お客様番号', c.no)}${row('言語・端末', [LN[c.lang], c.dev, country(c.cc)].filter(Boolean).map(esc).join('・'))}${row('最初の会話', when(c.at))}</dl><div class="bts" style="margin-bottom:12px">${c.flag ? '<button class="bt s" data-cd="flag0">対応済みにする</button>' : '<button class="bt s" data-cd="flag1">⚑ フラグを立てる</button>'}${c.mode === 'staff' ? '<button class="bt s" data-cd="toai">AIに戻す</button>' : ''}<button class="bt s r" data-cd="chdel">会話を削除</button></div>`;
const openChat = async (id) => { const r = await api('chat', { id }); CC = id; setChat(r); dlg(esc(cname(r.m)), `<div id="ci">${chatHead(r.m)}</div><div class="log" id="cl" data-n="${r.msg.length}">${logHtml(r.msg)}</div>`, `<textarea id="cr" maxlength="1000" aria-label="返事" placeholder="返事を書く（送るとAIは止まり、スタッフの対応になります）"></textarea><button class="bt f" data-x="reply">送る</button>`); $('dg').dataset.id = 'chat'; const b = $('dg').querySelector('.db'); b.scrollTop = b.scrollHeight; };
const chatUp = (r) => { if (!SH.on || CC !== r.m.id || !$('cl')) return; $('ci').innerHTML = chatHead(r.m); const n = r.msg.length, more = n !== +$('cl').dataset.n; if (more) { $('cl').innerHTML = logHtml(r.msg); $('cl').dataset.n = n; const b = $('dg').querySelector('.db'); b.scrollTop = b.scrollHeight; } };
/* 開いている間は、新しい会話を自動で取り込む */
let tick = 0;
setInterval(async () => { if (!S || document.hidden) return; tick++; try { if (SH.on && $('cl')) { const id = CC, r = await api('chat', { id }); if (CC === id) { setChat(r); chatUp(r); } } else if (tick % 4 === 0) { const { ch } = await api('chats'); S.ch = ch; badge(); if (tab === 'ct') { const y = scrollY; view(); scrollTo(0, y); } } } catch {} }, 5000);

/* ---------- 料金・空き ---------- */
const mAdd = (m, n) => { const [y, k] = m.split('-').map(Number), t = y * 12 + k - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; }, mName = (m) => `${+m.slice(0, 4)}年${+m.slice(5)}月`;
const mCan = (n) => { const m = mAdd(ui.m, n); return m >= S.today.slice(0, 7) && m <= mAdd(S.today.slice(0, 7), 24); };
const grid = (m) => {
  const I = ui.it, H = !!HO(I), c = S.cfg.cars.find((x) => x.id === I), U = use(), f = m + '-01', D = []; for (let d = f; d.startsWith(m); d = dadd(d, 1)) D.push(d);
  return `<div class="cg">${[...W].map((w, i) => `<span class="d${i}">${w}</span>`).join('')}${'<i></i>'.repeat(ddow(f))}${D.map((d) => { const o = S.ov[I]?.[d], p = H ? haruDay(S.cfg, S.ov, d, I) : carDay(c, S.ov, d).d1, l = leftOf(S.cfg, S.ov, U, I, d), t = U[I]?.[d] || 0; return `<button data-d="${d}" class="${o && Object.keys(o).some((k) => k !== 'x' && k !== 's') ? 'ov' : ''} ${o?.x ? 'x' : ''}" aria-pressed="${ui.sel.has(d)}"${d < S.today ? ' disabled' : ''}><b class="${isHoliday(d) ? 'd0' : 'd' + ddow(d)}">${+d.slice(8)}</b><small>${num(p)}</small><small>${o?.x ? '停止' : t && l < 1 ? '予約' : H ? '空き' : `残${l}`}</small></button>`; }).join('')}</div>`;
};
let PG = null;
V.ry = () => {
  const I = ui.it, H = !!HO(I); if (!H && !S.cfg.cars.some((x) => x.id === I)) { ui.it = S.cfg.houses[0].id; return V.ry(); }
  return `<h1>料金・空き</h1><p class="hp" style="margin:4px 0 12px">日付を押して選び、下の「料金・受付を変える」で変更します。赤い金額は、その日だけ変えた料金です。</p><div class="ch">${[...S.cfg.houses, ...S.cfg.cars].map((x) => [x.id, x.n]).map(([i, t]) => `<button data-it="${i}" aria-pressed="${i === I}">${esc(t)}</button>`).join('')}</div>
<div class="cm"><button data-mm="-1" aria-label="前の月">‹</button><b id="mt" aria-live="polite"></b><button data-mm="1" aria-label="次の月">›</button></div><div class="cw" id="cw"><div class="cx"></div></div>
<div class="qs">${[['all', 'この月すべて'], ['wd', '平日'], ['we', '金・土'], ['su', '日・祝'], ['no', '選択を解除']].map(([k, t]) => `<button class="bt s" data-q="${k}">${t}</button>`).join('')}</div><p class="hp">${H ? '金額は1泊の料金です。' : '金額は24時間の料金です。'}横にスワイプすると月が変わり、選んだ日はそのまま残ります。通常料金は「${H ? '民泊' : '車種'}」で変えられます。</p>`;
};
const mHead = () => { $('mt').textContent = mName(ui.m); document.querySelectorAll('[data-mm]').forEach((b) => (b.disabled = !mCan(+b.dataset.mm))); };
V.ry.after = () => { mHead(); PG = pager($('cw'), { html: (n) => grid(mAdd(ui.m, n)), can: mCan, moved: (n) => { ui.m = mAdd(ui.m, n); mHead(); } }); selDraw(); };
/* 選んだ印と下のバーだけを書き換える（画面全体は作り直さない） */
const selDraw = () => { document.querySelectorAll('#cw [data-d]').forEach((b) => b.setAttribute('aria-pressed', ui.sel.has(b.dataset.d))); const n = ui.sel.size, b = $('sb'); if (!n) return b?.remove(); if (b) b.querySelector('p').textContent = `${n}日を選択中`; else $('mn').insertAdjacentHTML('beforeend', `<div class="bar" id="sb"><div><p>${n}日を選択中</p><button class="bt f" data-x="price">料金・受付を変える</button></div></div>`); };
const priceDlg = () => {
  const H = !!HO(ui.it), c = S.cfg.cars.find((x) => x.id === ui.it), ds = [...ui.sel].sort(), val = (k) => { const v = new Set(ds.map((d) => (H ? haruDay(S.cfg, S.ov, d, ui.it) : carDay(c, S.ov, d)[k]))); return v.size === 1 ? num([...v][0]) : 'ばらばら'; }, F = (k, t) => `<label class="f y" data-u="円"><span>${t}</span><input type="number" inputmode="numeric" min="0" data-k="${k}" placeholder="今：${val(k)}"></label>`, xs = ds.filter((d) => S.ov[ui.it]?.[d]?.x).length;
  dlg(`${esc(carName(ui.it))}・${ds.length === 1 ? jd(ds[0]) : ds.length + '日分'}`, `${H ? F('p', '1泊の料金') : `${F('d1', '24時間')}<details><summary>ほかの時間の料金も変える</summary><div class="g2">${F('h6', '6時間まで')}${F('h12', '12時間まで')}${F('dx', '追加1日')}${F('hx', '超過1時間')}</div></details><label class="f y" data-u="台"><span>貸せる台数</span><input type="number" inputmode="numeric" min="0" max="50" data-k="s" placeholder="今：${(() => { const v = new Set(ds.map((d) => S.ov[ui.it]?.[d]?.s ?? c.stock)); return v.size === 1 ? [...v][0] : 'ばらばら'; })()}"></label>`}<label class="f"><span>予約の受付</span><select id="px"><option value="">変えない（今：${xs === 0 ? '受付中' : xs === ds.length ? '停止中' : '混在'}）</option><option value="0">受け付ける</option><option value="1">止める（×にする）</option></select></label><p class="hp">空欄のところは変わりません。すでに入っている予約の金額も変わりません。</p>`, `<button class="bt" data-x="preset">通常料金に戻す</button><button class="bt f" data-x="psave">保存</button>`);
};
const psave = async (reset) => { const set = {}; document.querySelectorAll('#dg [data-k]').forEach((e) => { if (e.value !== '') set[e.dataset.k] = e.value; }); if ($('px').value) set.x = +$('px').value; if (!reset && !Object.keys(set).length) return toast('変える金額を入れてください。', 1); const r = await api('cal', { item: ui.it, dates: [...ui.sel], ...(reset ? { reset: 1 } : { set }) }); S.ov = r.ov; ui.sel.clear(); SH.shut(); view(); toast(reset ? '通常料金に戻しました' : 'ホームページに反映しました'); };

/* ---------- 写真 ---------- */
const shrink = async (file) => {
  let im; try { im = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j({ m: MSG.photo }); i.src = URL.createObjectURL(file); }); }
  for (let max = 1400, q = 0.82; ; max *= 0.85, q -= 0.05) { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', q); if (d.length < 620000 || max < 500) return { d, w: c.width, h: c.height }; }
};
const upload = async (file) => { toast('写真を送っています…'); const p = await shrink(file), { u } = await api('photo', { d: p.d }); return { u, w: p.w, h: p.h }; };
const up = (t, k, multi) => `<label class="bt s up">${t}<input type="file" accept="image/*" data-up="${k}"${multi ? ' multiple' : ''}></label>`;
const lang = (l, k, ks) => `<details><summary>中国語・英語・韓国語の表記</summary><p class="hp" style="margin-bottom:8px">空欄だと、最初から用意した翻訳を使います。翻訳がない言葉は日本語のまま出ます。</p>${[['zh', '中国語'], ['en', '英語'], ['ko', '韓国語']].map(([g, t]) => ks.map(([q, n]) => `<label class="f"><span>${t}の${n}</span><input data-p="${k}.l.${g}.${q}" value="${esc(l?.[g]?.[q])}"></label>`).join('')).join('')}</details>`;
const saveCfg = async (cfg, msg = 'ホームページに反映しました') => { S.cfg = (await api('cfg', { cfg })).cfg; dirty = null; toast(msg); };
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---------- 車種 ---------- */
V.ca = () => `<div class="hd"><h1>車種</h1><button class="bt f" data-car="-1">＋ 車を追加</button></div><div class="cars">${S.cfg.cars.map((c, i) => `<div class="cd car ${c.on ? '' : 'off'}">${c.ph ? `<img src="${esc(c.ph)}" alt="">` : '<span class="hp">写真なし</span>'}<div><b>${esc(c.n)}</b><p>${c.s}人乗り・${c.stock}台${c.on ? '' : '・非表示'}</p><p>24時間 ${yen(c.d1)}</p></div><div class="bts"><button class="bt s f" data-car="${i}">変更</button><button class="bt s" data-mvc="${i},-1"${i ? '' : ' disabled'} aria-label="上へ">↑</button><button class="bt s" data-mvc="${i},1"${i < S.cfg.cars.length - 1 ? '' : ' disabled'} aria-label="下へ">↓</button><button class="bt s" data-goc="${c.id}">日ごとの料金</button></div></div>`).join('')}</div>`;
let E = null, EI = -1;
const Y = (k, t, v, u = '円') => `<label class="f y" data-u="${u}"><span>${t}</span><input type="number" inputmode="numeric" min="0" data-p="${k}" value="${v ?? ''}"></label>`;
const carDlg = (i) => { EI = i; E = i < 0 ? { n: '', t: '', s: 5, ph: '', h6: '', h12: '', d1: '', dx: '', hx: '', stock: 1, on: 1, l: {} } : clone(S.cfg.cars[i]); carDraw(); };
const carDraw = () => dlg(EI < 0 ? '車を追加' : '車を変更', `<div class="cd" style="padding:0;text-align:center">${E.ph ? `<img src="${esc(E.ph)}" alt="" style="max-width:100%;height:150px;object-fit:contain;display:block;margin:0 auto 8px">` : ''}${up(E.ph ? '写真を変える' : '写真を選ぶ', 'car')}</div><label class="f"><span>車の名前</span><input data-p="n" maxlength="60" value="${esc(E.n)}"></label><label class="f"><span>紹介文</span><textarea data-p="t" maxlength="300">${esc(E.t)}</textarea></label><div class="g2">${Y('s', '定員', E.s, '人')}${Y('stock', '台数', E.stock, '台')}</div><span class="lb" style="font-size:17px;margin:4px 0 8px">通常料金（税込）</span><div class="g2">${Y('h6', '6時間まで', E.h6)}${Y('h12', '12時間まで', E.h12)}${Y('d1', '24時間まで', E.d1)}${Y('dx', '追加1日', E.dx)}${Y('hx', '超過1時間', E.hx)}</div><label class="ck"><input type="checkbox" data-p="on"${E.on ? ' checked' : ''}>ホームページに出す</label>${lang(E.l, '', [['n', '名前'], ['t', '紹介文']]).replaceAll('data-p=".', 'data-p="')}<p class="er" id="ce" role="alert"></p>`, `${EI >= 0 ? '<button class="bt r" data-x="cdel">削除</button>' : ''}<button class="bt f" data-x="csave">保存</button>`);
const csave = async () => { const m = !E.n.trim() ? '車の名前を入れてください。' : ['h6', 'h12', 'd1', 'dx', 'hx'].some((k) => E[k] === '' || E[k] == null) ? '料金をすべて入れてください。' : !E.ph ? '写真を選んでください。' : ''; if (m) { $('ce').textContent = m; $('ce').scrollIntoView({ block: 'center' }); return; } const c = clone(S.cfg); if (EI < 0) c.cars.push(E); else c.cars[EI] = E; await saveCfg(c); SH.shut(); view(); };

/* ---------- 民泊・設定（下の保存ボタンでまとめて保存） ---------- */
const M = () => (dirty ||= null) || S.cfg, touch = () => { if (!dirty) { dirty = clone(S.cfg); } return dirty; };
const bar = () => (dirty ? `<div class="bar"><div><p>まだ保存していません</p><button class="bt" data-x="undo">元に戻す</button><button class="bt f" data-x="allsave">保存</button></div></div>` : '');
const showBar = () => { if (!document.querySelector('.bar')) $('mn').insertAdjacentHTML('beforeend', bar()); };
const cur = () => touch().houses[ui.h];
const TA = (k, t, v, hp, ln) => `<label class="f"><span>${t}</span><textarea ${ln ? 'data-ln' : 'data-p'}="${k}" maxlength="${ln ? 2000 : 500}">${esc(ln ? (v || []).join('\n') : v)}</textarea>${hp ? `<small>${hp}</small>` : ''}</label>`, TI = (k, t, v, n, hp) => `<label class="f"><span>${t}</span><input data-p="${k}" maxlength="${n}" value="${esc(v)}">${hp ? `<small>${hp}</small>` : ''}</label>`;
V.mi = () => {
  const L = M().houses; if (!L[ui.h]) ui.h = 0; const h = L[ui.h], P = `houses.${ui.h}`;
  return `<div class="hd"><h1>民泊</h1><button class="bt f" data-x="hnew">＋ 宿を追加</button></div><div class="ch">${L.map((x, i) => `<button data-hi="${i}" aria-pressed="${i === ui.h}">${esc(x.n)}${x.on ? '' : '（非表示）'}</button>`).join('')}</div>
<div class="cd"><h2>宿の紹介</h2><div class="g2">${TI(P + '.n', '宿の名前', h.n, 40)}${TI(P + '.ar', '場所（福岡・湯布院など）', h.ar, 20)}</div>${TI(P + '.h', '見出し', h.h, 80, '「|」を入れたところで改行します。')}${TA(P + '.t', '紹介文', h.t)}${TA('st', '特徴（1行に1つ）', h.st, '例：4 寝室　先頭の数字が大きく出ます。', 1)}${TA('ac', '車での時間（1行に1つ）', h.ac, '例：博多駅 10　最後の数字が「車10分」になります。空欄だと出ません。', 1)}${TI(P + '.ad', '住所・行き方', h.ad, 200)}${TA('eq', '設備（1行に1つ）', h.eq, '例：キッチン：冷蔵庫、電子レンジ', 1)}${lang(h.l, P, [['n', '名前'], ['h', '見出し'], ['t', '紹介文'], ['nt', '注意書き']])}<label class="ck"><input type="checkbox" data-p="${P}.on"${h.on ? ' checked' : ''}>ホームページに出す</label><div class="bts"><button class="bt s" data-hm="-1"${ui.h ? '' : ' disabled'}>← 前へ</button><button class="bt s" data-hm="1"${ui.h < L.length - 1 ? '' : ' disabled'}>後ろへ →</button><button class="bt s r" data-x="hdel">この宿を削除</button></div></div>
<div class="cd"><h2>通常料金（税込）</h2><div class="g2">${Y(P + '.wd', '平日（日〜木）1泊', h.wd)}${Y(P + '.we', '休前日（金・土・祝前日）1泊', h.we)}${Y(P + '.clean', '清掃料（1滞在）', h.clean)}${Y(P + '.park', '2台目の駐車（1泊・0はなし）', h.park)}</div>${Y(P + '.cap', '定員（0は「決めていない」）', h.cap, '人')}${TI(P + '.nt', '料金の注意書き', h.nt, 300)}${h.id ? `<button class="bt s" data-goc="${h.id}">日ごとの料金を変える</button>` : ''}</div><div class="cd"><h2>家の写真（大きく出る1枚）</h2>${h.ph ? `<img src="${esc(h.ph)}" alt="" style="width:100%;max-width:420px;height:220px;object-fit:cover;border-radius:16px;display:block;margin-bottom:10px">` : ''}${up(h.ph ? '写真を変える' : '写真を選ぶ', 'main')}</div>${h.rooms.map((g, i) => `<div class="cd"><label class="f"><span>場所の名前</span><input data-p="${P}.rooms.${i}.n" maxlength="40" value="${esc(g.n)}"></label><div class="ph">${g.p.map((p, j) => `<div><img src="${esc(p.u)}" alt="" loading="lazy"><input data-p="${P}.rooms.${i}.p.${j}.c" value="${esc(p.c)}" maxlength="80" placeholder="写真の説明" aria-label="写真の説明"><div class="bts"><button data-pm="${i},${j},-1" aria-label="前へ"${j ? '' : ' disabled'}>←</button><button data-pm="${i},${j},1" aria-label="後ろへ"${j < g.p.length - 1 ? '' : ' disabled'}>→</button><button class="r" data-pd="${i},${j}">削除</button></div></div>`).join('')}</div><div class="bts">${up('＋ 写真を追加', 'room' + i, 1)}<button class="bt s r" data-rd="${i}">この場所を削除</button></div></div>`).join('')}<button class="bt" data-x="room">＋ 場所を追加</button>${bar()}`;
};
V.se = () => { const c = M(), t = c.set; return `<h1>設定</h1>
<div class="cd" style="margin-top:14px"><h2>予約と支払い</h2><label class="ck"><input type="checkbox" data-p="set.online"${t.online ? ' checked' : ''}>ネット事前決済（今はデモ）</label><label class="ck"><input type="checkbox" data-p="set.cash"${t.cash ? ' checked' : ''}>当日に現地で支払う</label><p class="hp" style="margin-bottom:12px">両方外すと、ホームページからの予約が止まり、電話・LINEなどの案内だけになります。</p><div class="g2">${Y('set.lead', '何日前まで受け付けるか', t.lead ?? 1, '日前')}${Y('set.open', '何日先まで受け付けるか', t.open, '日先')}</div><span class="lb">レンタカーの受け渡しが休みの曜日</span><div class="cks">${[...W].map((w, i) => `<label class="ck"><input type="checkbox" data-hol="${i}"${t.hol.includes(i) ? ' checked' : ''}>${w}</label>`).join('')}</div><p class="hp" style="margin-bottom:12px">この曜日の受け渡しは、事前決済ではなく「要確認」で受け付けます。</p><label class="f"><span>キャンセルの決まり</span><textarea data-p="set.cancel" maxlength="2000" placeholder="例：3日前まで無料、前日50%、当日100%">${esc(t.cancel)}</textarea><small>支払い画面に出ます。空欄だと出ません。</small></label></div>
<div class="cd"><h2>レンタカーのオプション</h2>${c.opts.map((o, i) => `<div class="rw"><label class="f"><span>名前</span><input data-p="opts.${i}.n" maxlength="60" value="${esc(o.n)}"></label><div class="g2">${Y(`opts.${i}.p`, '料金（0は無料）', o.p)}<label class="f"><span>単位</span><input data-p="opts.${i}.u" maxlength="40" value="${esc(o.u)}"></label></div><div class="cks"><label class="ck"><input type="checkbox" data-p="opts.${i}.d"${o.d ? ' checked' : ''}>日数分かける</label><label class="ck"><input type="checkbox" data-p="opts.${i}.q"${o.q ? ' checked' : ''}>料金は別途確認</label><label class="ck"><input type="checkbox" data-p="opts.${i}.fl"${o.fl ? ' checked' : ''}>便名・駅名を聞く</label></div>${lang(o.l, `opts.${i}`, [['n', '名前'], ['u', '単位']])}<button class="bt s r" data-del="opts.${i}">削除</button></div>`).join('')}<div class="bts"><button class="bt s" data-x="opt">＋ オプションを追加</button></div></div>
<div class="cd"><h2>通訳・手配の料金表</h2>${c.svc.map((o, i) => `<div class="rw"><label class="f"><span>名前</span><input data-p="svc.${i}.n" maxlength="60" value="${esc(o.n)}"></label><div class="g2">${Y(`svc.${i}.p`, '料金（空欄はお見積り）', o.p)}<label class="f"><span>単位</span><input data-p="svc.${i}.u" maxlength="60" value="${esc(o.u)}"></label></div>${lang(o.l, `svc.${i}`, [['n', '名前'], ['u', '単位']])}<button class="bt s r" data-del="svc.${i}">削除</button></div>`).join('')}<div class="bts"><button class="bt s" data-x="svc">＋ 追加</button></div></div>${bar()}`; };
const setPath = (o, p, v) => { const k = p.split('.'), l = k.pop(); for (const x of k) o = o[x] ??= {}; o[l] = v; };

/* ---------- 操作 ---------- */
const onInput = (e) => {
  if ($('dg').contains(e.target)) typed = true;
  const t = e.target, p = t.dataset?.p;
  if (t.dataset?.ln) { const o = touch().houses[ui.h]; o[t.dataset.ln] = t.value.split('\n').map((x) => x.trim()).filter(Boolean); showBar(); }
  if (p) { const v = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.type === 'number' ? (t.value === '' ? (p.startsWith('svc') ? null : '') : +t.value) : t.value; if ($('dg').contains(t)) setPath(E, p, v); else { setPath(touch(), p, v); showBar(); } }
  if (t.dataset?.hol) { const s = touch().set, n = +t.dataset.hol; s.hol = t.checked ? [...s.hol, n].sort() : s.hol.filter((x) => x !== n); showBar(); }
};
document.addEventListener('input', onInput);
document.addEventListener('change', async (e) => {
  const t = e.target, k = t.dataset?.up; if (!k || !t.files.length) return; const fs = [...t.files];
  await run(null, async () => { for (const f of fs) { const p = await upload(f); if (k === 'car') { E.ph = p.u; carDraw(); typed = true; } else if (k === 'main') cur().ph = p.u; else cur().rooms[+k.slice(4)].p.push({ ...p, c: '' }); } toast(k === 'car' ? '写真を入れました。保存を押すと反映します' : '写真を入れました。保存を押すと反映します'); });
  t.value = ''; if (k !== 'car') keepView();
});
const keepView = () => { const y = scrollY; view(); scrollTo(0, y); };
const X = {
  out: async () => { if (dirty && !confirm('保存していない変更があります。ログアウトしますか？')) return; dirty = null; await api('logout'); S = null; login(); },
  close: () => SH.ask(), new: () => form(null, { id: S.cfg.houses[0].id, d: S.today }),
  edit: () => form(S.bk.find((b) => b.id === $('dg').dataset.id)), bsave: () => bsave(), price: priceDlg, psave: () => psave(), preset: () => psave(1), csave,
  cdel: async () => { const c = S.cfg.cars[EI]; if (S.bk.some((b) => b.car?.id === c.id && live(b) && b.car.d2 >= S.today)) return toast('これからの予約が入っているため削除できません。「ホームページに出す」を外してください。', 1); if (!confirm(`「${c.n}」を削除しますか？ 元に戻せません。`)) return; const n = clone(S.cfg); n.cars.splice(EI, 1); await saveCfg(n, '削除しました'); SH.shut(); view(); },
  undo: () => { dirty = null; keepView(); }, allsave: async () => { const w = tab === 'mi' && dirty.houses.find((h) => h.on && (!h.ph || !h.n.trim())); if (w) return toast(`「${w.n || '名前のない宿'}」をホームページに出すには、名前と大きな写真が必要です。`, 1); await saveCfg(dirty); keepView(); },
  reply: async () => { const t = $('cr').value.trim(); if (!t) return toast('返事を書いてください。', 1); const r = await api('reply', { id: CC, t }); $('cr').value = ''; typed = false; setChat(r); chatUp(r); toast('お客様の画面に送りました'); },
  hnew: () => { touch().houses.push({ n: '新しい宿', ar: '湯布院', on: 0, h: '', t: '', st: ['10名まで', '3 寝室'], ac: [], ad: '', nt: '', eq: [], wd: 28600, we: 38500, clean: 8800, park: 0, cap: 0, ph: '', rooms: [{ n: '外観・室内', p: [] }], l: {} }); ui.h = dirty.houses.length - 1; view(); scrollTo(0, 0); },
  hdel: () => { const h = M().houses[ui.h]; if (M().houses.length < 2) return toast('宿は1軒は必要です。', 1); if (h.id && S.bk.some((b) => b.haru && (b.haru.id || 'haru') === h.id && live(b) && b.haru.co >= S.today)) return toast('これからの予約が入っているため削除できません。「ホームページに出す」を外してください。', 1); if (!confirm(`「${h.n}」を写真ごと削除しますか？（保存を押すと元に戻せません）`)) return; touch().houses.splice(ui.h, 1); ui.h = 0; view(); },
  room: () => { cur().rooms.push({ n: '新しい場所', p: [] }); keepView(); }, opt: () => { touch().opts.push({ n: '', p: 0, u: '1回', d: 0, q: 0, fl: 0, l: {} }); keepView(); }, svc: () => { touch().svc.push({ n: '', u: '1件', p: null, l: {} }); keepView(); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (e.target === $('dg')) return SH.ask(); if (!b || !S) return; const d = b.dataset;
  if (d.x) return run(b, () => X[d.x]());
  if (d.tab) return go(d.tab);
  if (d.cf) { ui.cf = d.cf; return view(); }
  if (d.chat) return run(b, () => openChat(d.chat));
  if (d.cd) return run(b, async () => { if (d.cd === 'chdel') { if (!confirm('この会話を削除しますか？ 元に戻せません。')) return; await api('chdel', { id: CC }); S.ch = S.ch.filter((c) => c.id !== CC); SH.shut(); badge(); view(); return toast('削除しました'); } const r = d.cd === 'toai' ? await api('toai', { id: CC }) : await api('flag', { id: CC, on: d.cd === 'flag1' }); setChat(r); chatUp(r); });
  if (d.v) { ui.v = d.v; return view(); }
  if (d.flt) { ui.v = 'li'; ui.flt = d.flt; return view(); }
  if (d.mv) { ui.from = +d.mv ? dadd(ui.from, +d.mv) : dadd(S.today, -1); return view(); }
  if (d.bk) return detail(d.bk);
  if (d.add) { const [id, day] = d.add.split('|'); return form(null, { id, d: day }); }
  if (d.st) return run(b, async () => { const q = JSON.parse(d.st), id = $('dg').dataset.id; if (q.note) q.note = $('nt').value; if (q.st === 'cancel' && !confirm('この予約をキャンセルにしますか？ 空きカレンダーは空きに戻ります。')) return; let r; try { r = await api('state', { id, ...q }); } catch (x) { if (x.e !== 'full' || !confirm(`${jd(x.d)} は、もう空きがありません。重ねて登録しますか？`)) { if (x.e === 'full') return; throw x; } r = await api('state', { id, ...q, force: 1 }); } put(r.bk); draw(); detail(id); toast('保存しました'); });
  if (d.it) { ui.it = d.it; ui.sel.clear(); return keepView(); }
  if (d.mm) return PG.go(+d.mm);
  if (d.d) { ui.sel.has(d.d) ? ui.sel.delete(d.d) : ui.sel.add(d.d); return selDraw(); }
  if (d.q) { if (d.q === 'no') ui.sel.clear(); else for (let x = ui.m + '-01'; x.startsWith(ui.m); x = dadd(x, 1)) { const w = ddow(x), h = isHoliday(x); if (x >= S.today && (d.q === 'all' || (d.q === 'we' && (w === 5 || w === 6)) || (d.q === 'su' && (w === 0 || h)) || (d.q === 'wd' && w > 0 && w < 5 && !h))) ui.sel.add(x); } return selDraw(); }
  if (d.hi) { ui.h = +d.hi; view(); return scrollTo(0, 0); }
  if (d.hm) { const a = touch().houses, i = ui.h, n = i + +d.hm; if (a[n]) { [a[i], a[n]] = [a[n], a[i]]; ui.h = n; keepView(); } return; }
  if (d.car) return carDlg(+d.car);
  if (d.goc) { const g = d.goc; if (dirty && !confirm('保存していない変更があります。保存せずに移動しますか？')) return; dirty = null; ui.it = g; tab = 'ry'; ui.sel.clear(); draw(); return scrollTo(0, 0); }
  if (d.mvc) return run(b, async () => { const [i, n] = d.mvc.split(',').map(Number), c = clone(S.cfg); [c.cars[i], c.cars[i + n]] = [c.cars[i + n], c.cars[i]]; await saveCfg(c, '並びを変えました'); keepView(); });
  if (d.pm) { const [i, j, n] = d.pm.split(',').map(Number), p = cur().rooms[i].p; [p[j], p[j + n]] = [p[j + n], p[j]]; return keepView(); }
  if (d.pd) { const [i, j] = d.pd.split(',').map(Number); cur().rooms[i].p.splice(j, 1); return keepView(); }
  if (d.rd) { if (confirm('この場所と写真を削除しますか？（保存を押すまでは元に戻せます）')) { cur().rooms.splice(+d.rd, 1); keepView(); } return; }
  if (d.del) { const [k, i] = d.del.split('.'); touch()[k].splice(+i, 1); return keepView(); }
});
/* 開いたままのとき、戻ってきたら新しい予約を取り込む */
document.addEventListener('visibilitychange', async () => { if (document.hidden || !S || dirty || SH.on || ui.sel.size) return; try { S = await api('load'); draw(); } catch {} });
start().catch((e) => { if (e.e !== 'auth') { login(); $('le').textContent = e.m || ''; } });
