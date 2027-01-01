/* デモ予約を作る。どの車・民泊も、日数の半分くらいが埋まるようにする */
import { dadd, ddow, dnum, fullDays, house, isHoliday } from './rules.mjs';
const NM = ['デモ 田中', 'デモ 李', 'デモ 山本', 'デモ 金', 'デモ 陳', 'デモ 井上', 'デモ 林', 'デモ スミス', 'デモ 松尾', 'デモ 王', 'デモ 古賀', 'デモ 張'];
export function demoBookings(cfg, ov, use, today, end, only) {
  let r = only ? [...only[0]].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99991 : 7; const rnd = (n) => (r = (r * 16807) % 2147483647) % n, out = [];
  const add = (o, k) => {
    const n = out.length, st = n % 6 === 4 ? 'request' : 'ok', on = st === 'ok' && n % 2 === 0;
    out.push({ car: null, haru: null, ad: 2 + rnd(2), kd: rnd(3) % 2, ...o, lang: 'ja', how: on ? 'online' : 'cash', st, pay: on ? 'demo' : '', nm: NM[(n * 5 + k) % NM.length], via: '電話', tel: '000-0000-0000', memo: '', note: 'デモ予約です' });
  };
  const items = only || ['haru', ...cfg.cars.filter((c) => c.on).map((c) => c.id)], all = dnum(end) - dnum(today) + 1;
  items.forEach((it, k) => {
    let used = 0;
    const H = house(cfg, it), off = (d) => !H && (cfg.set.hol.includes(ddow(d)) || isHoliday(d));
    for (let d = dadd(today, k % 2); d <= end;) {
      const seen = dnum(d) - dnum(today) + 1;
      if (used * 2 >= seen || off(d)) { d = dadd(d, 1); continue; }
      let len = 1 + rnd(3), z = dadd(d, len - 1);
      while (z > d && (z > end || off(z))) z = dadd(z, -1);
      len = dnum(z) - dnum(d) + 1;
      const o = H ? { haru: { id: it, n: H.n, ci: d, co: dadd(z, 1), park: 0 } } : { car: { id: it, n: cfg.cars.find((c) => c.id === it).n, d1: d, t1: '10:00', d2: z, t2: '17:00', opts: [], fl: '' } };
      if (!fullDays(cfg, ov, use, { car: null, haru: null, ...o }).length) { add(o, k); used += len; }
      d = dadd(z, 1 + rnd(3));
    }
  });
  return all > 0 ? out : [];
}
