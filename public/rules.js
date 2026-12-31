/* 日付・料金・空きの計算。ホームページ（public/app.js）とサーバー（api）で同じものを使う */
export const dnum = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
export const dstr = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const dadd = (s, n) => dstr(dnum(s) + n);
export const ddow = (s) => (((dnum(s) + 4) % 7) + 7) % 7;
export const jstToday = () => new Date(Date.now() + 324e5).toISOString().slice(0, 10);
export const isDate = (s) => typeof s === 'string' && /^20\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(dnum(s)) && dstr(dnum(s)) === s;

/* 日本の祝日（振替休日・国民の休日を含む） */
const HD = {};
const holidays = (y) => {
  if (HD[y]) return HD[y];
  const p = (n) => String(n).padStart(2, '0'), at = (m, d) => `${y}-${p(m)}-${p(d)}`;
  const mon = (m, n) => { const w = ddow(at(m, 1)); return at(m, 1 + ((8 - w) % 7) + (n - 1) * 7); };
  const eq = (b) => Math.floor(b + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  const s = new Set([at(1, 1), mon(1, 2), at(2, 11), at(2, 23), at(3, eq(20.8431)), at(4, 29), at(5, 3), at(5, 4), at(5, 5), mon(7, 3), at(8, 11), mon(9, 3), at(9, eq(23.2488)), mon(10, 2), at(11, 3), at(11, 23)]);
  for (const d of [...s]) { if (ddow(d) === 0) { let n = dadd(d, 1); while (s.has(n)) n = dadd(n, 1); s.add(n); } }
  for (const d of [...s]) { const n = dadd(d, 1); if (!s.has(n) && s.has(dadd(d, 2)) && ddow(n) !== 0) s.add(n); }
  return (HD[y] = s);
};
export const isHoliday = (s) => holidays(+s.slice(0, 4)).has(s);
export const isEve = (s) => ddow(s) === 5 || ddow(s) === 6 || isHoliday(dadd(s, 1));

/* 宿：予約の haru に入る id で探す（id がない古い予約は、最初の宿 HARU） */
export const house = (cfg, id) => cfg.houses.find((h) => h.id === (id || 'haru'));
export const isHouse = (cfg, id) => !!house(cfg, id) && !!id;
export const hShort = (h) => (h?.n || 'HARU').replace(/^民泊/, '') || h.n;
/* その日の料金：カレンダーで変えた日はその金額、なければ通常料金 */
export const haruDay = (cfg, ov, d, id = 'haru') => ov?.[id]?.[d]?.p ?? house(cfg, id)?.[isEve(d) ? 'we' : 'wd'] ?? 0;
export const carDay = (car, ov, d) => { const o = ov?.[car.id]?.[d] || {}, r = {}; for (const k of ['h6', 'h12', 'd1', 'dx', 'hx']) r[k] = o[k] ?? car[k]; return r; };

/* 空き：残りの数（受付停止の日は0） */
export const stockOf = (cfg, ov, item, d) => { const o = ov?.[item]?.[d]; if (o?.x) return 0; return o?.s ?? (house(cfg, item) ? 1 : cfg.cars.find((c) => c.id === item)?.stock ?? 0); };
export const leftOf = (cfg, ov, use, item, d) => Math.max(0, stockOf(cfg, ov, item, d) - (use?.[item]?.[d] || 0));

const hm = (t) => { const [h, m] = String(t).split(':'); return +h + +m / 60; };
export const carHours = (o) => (dnum(o.d2) - dnum(o.d1)) * 24 + hm(o.t2) - hm(o.t1);
/* レンタカー：24時間までは受け取り日の料金。2日目からは、その日の「追加1日」を足す */
export const carQuote = (cfg, ov, o) => {
  const car = cfg.cars.find((c) => c.id === o.id), h = carHours(o), D = Math.max(1, Math.ceil(h / 24)), f = Math.floor(h / 24), x = h % 24, p = carDay(car, ov, o.d1);
  let base = h <= 6 ? p.h6 : h <= 12 ? p.h12 : p.d1;
  if (h > 24) { for (let i = 1; i < f; i++) base += carDay(car, ov, dadd(o.d1, i)).dx; if (x > 0) { const l = carDay(car, ov, dadd(o.d1, f)); base += Math.min(Math.ceil(x) * l.hx, l.dx); } }
  const op = cfg.opts.filter((a) => (o.opts || []).includes(a.id)).map((a) => ({ o: a, y: a.q ? null : a.p * (a.d ? D : 1) }));
  return { car, h, D, f, x, base, op, sum: base + op.reduce((a, b) => a + (b.y || 0), 0) };
};
export const haruQuote = (cfg, ov, o) => {
  const H = house(cfg, o.id) || { clean: 0, park: 0 }, n = dnum(o.co) - dnum(o.ci), r = { n, wn: 0, wy: 0, en: 0, ey: 0, cl: H.clean, pk: o.park ? n * H.park : 0 };
  for (let i = 0; i < n; i++) { const d = dadd(o.ci, i), p = haruDay(cfg, ov, d, o.id); if (isEve(d)) { r.en++; r.ey += p; } else { r.wn++; r.wy += p; } }
  r.sum = r.wy + r.ey + r.cl + r.pk;
  return r;
};
/* 予約が使う日：車は受け取り日〜返却日、民泊はチェックイン〜チェックアウト前日 */
export const spans = (o) => [...(o.car ? [{ i: o.car.id, a: o.car.d1, z: o.car.d2 }] : []), ...(o.haru ? [{ i: o.haru.id || 'haru', a: o.haru.ci, z: dadd(o.haru.co, -1) }] : [])];
export const fullDays = (cfg, ov, use, o) => { const r = []; for (const s of spans(o)) for (let n = dnum(s.a); n <= dnum(s.z); n++) { const d = dstr(n); if (leftOf(cfg, ov, use, s.i, d) < 1) r.push({ i: s.i, d }); } return r; };
/* スタッフの確認が必要な予約（この場合はネット決済で即確定にしない） */
export const needAsk = (cfg, o) => {
  const P = o.ad + o.kd, c = o.car && cfg.cars.find((x) => x.id === o.car.id);
  return { we: !!(c && (cfg.set.hol.includes(ddow(o.car.d1)) || cfg.set.hol.includes(ddow(o.car.d2)))), cap: !!(c && P > c.s), hcap: !!(o.haru && house(cfg, o.haru.id)?.cap && P > house(cfg, o.haru.id).cap) };
};
