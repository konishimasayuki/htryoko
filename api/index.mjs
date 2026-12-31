/* HT旅の予約・管理のサーバー（Vercel）。/api/data /api/book /api/bk /api/pay /api/photo /api/chat /api/talk /api/call /api/admin */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { ask, chatAdmin, chatPublic, chats, dropDemoChats, seedChats, ticket } from '../lib/chat.mjs';
import { demoBookings } from '../lib/demo.mjs';
import { DEF } from '../lib/defaults.mjs';
import { K, cmd, limit, locked } from '../lib/store.mjs';
import { carHours, carQuote, dadd, dnum, dstr, fullDays, hShort, haruQuote, house, isDate, jstToday, needAsk, spans } from '../lib/rules.mjs';

const SITES = ['https://htryoko.ninjin-konishi.workers.dev'];
const HOLD = 30 * 60e3;
class Bad extends Error { constructor(status, e, more) { super(e); this.status = status; this.body = { e, ...more }; } }
const json = (b, status = 200, h = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);
const int = (v, a, b, d = a) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const same = (a, b) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return timingSafeEqual(x, y); };
const par = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

/* ---------- データの読み書き ---------- */
const active = (b, now = Date.now()) => ['request', 'ok', 'done'].includes(b.st) || (b.st === 'hold' && b.exp > now);
const useOf = (occ, now = Date.now(), skip) => {
  const u = {};
  for (const o of occ) { if ((o.e && o.e <= now) || o.b === skip) continue; for (let n = dnum(o.a); n <= dnum(o.z); n++) { const d = dstr(n); (u[o.i] ??= {})[d] = (u[o.i][d] || 0) + 1; } }
  return u;
};
/* 宿が1軒だけだった頃の保存内容を、今の形に直す。あとから用意した宿（DEF に足したもの）は一度だけ加える */
const norm = (c) => {
  if (!c) return structuredClone(DEF);
  if (!c.houses) { const [a, ...r] = structuredClone(DEF.houses); c.houses = [{ ...a, ...c.haru }, ...r]; delete c.haru; }
  else for (const h of DEF.houses) if (!(c.hs || []).includes(h.id) && !c.houses.some((x) => x.id === h.id)) c.houses.push(structuredClone(h));
  return c;
};
const base = async () => { const [c, v, o] = await cmd('MGET', K.cfg, K.ov, K.occ); return { cfg: norm(par(c, null)), ov: par(v, {}), occ: par(o, []) }; };
const allBk = async () => { const r = (await cmd('HGETALL', K.bk)) || []; const l = []; for (let i = 1; i < r.length; i += 2) { const b = par(r[i]); if (b) l.push(b); } return l; };
/* 予約を書いたら、空き計算用の一覧も作り直す（ずれを残さない） */
const putBk = async (...l) => { await cmd('HSET', K.bk, ...l.flatMap((b) => [b.id, JSON.stringify(b)])); await remake(); };
const remake = async () => {
  const from = dadd(jstToday(), -40), occ = [];
  for (const x of await allBk()) if (active(x)) for (const s of spans(x)) if (s.z >= from) occ.push({ b: x.id, ...s, ...(x.st === 'hold' ? { e: x.exp } : {}) });
  await cmd('SET', K.occ, JSON.stringify(occ));
};
const getBk = async (id) => par(await cmd('HGET', K.bk, str(id, 30)));

/* ---------- 入力の確認 ---------- */
const TIME = /^(9|1[0-8]):(00|30)$/;
const order = (cfg, o, staff) => {
  if (!o || typeof o !== 'object') throw new Bad(400, 'input');
  const r = { car: null, haru: null, ad: int(o.ad, 1, 50), kd: int(o.kd, 0, 50) }, today = jstToday(), max = dadd(today, cfg.set.open || 365);
  const min = dadd(today, cfg.set.lead ?? 1), ok = (d) => isDate(d) && (staff || (d >= min && d <= max));
  if (o.car) {
    const c = cfg.cars.find((x) => x.id === o.car.id);
    if (!c || (!c.on && !staff) || !ok(o.car.d1) || !isDate(o.car.d2) || !TIME.test(o.car.t1) || !TIME.test(o.car.t2)) throw new Bad(400, 'input');
    r.car = { id: c.id, n: c.n, d1: o.car.d1, t1: o.car.t1, d2: o.car.d2, t2: o.car.t2, opts: cfg.opts.filter((x) => Array.isArray(o.car.opts) && o.car.opts.includes(x.id)).map((x) => x.id), fl: str(o.car.fl, 120) };
    const h = carHours(r.car);
    if (h <= 0 || h > 24 * 60) throw new Bad(400, 'input');
  }
  if (o.haru) {
    if (!ok(o.haru.ci) || !isDate(o.haru.co)) throw new Bad(400, 'input');
    const n = dnum(o.haru.co) - dnum(o.haru.ci);
    if (n < 1 || n > 60) throw new Bad(400, 'input');
    const w = house(cfg, o.haru.id);
    if (!w || (!w.on && !staff)) throw new Bad(400, 'input');
    r.haru = { id: w.id, n: w.n, ci: o.haru.ci, co: o.haru.co, park: o.haru.park && w.park ? 1 : 0 };
  }
  if (!r.car && !r.haru) throw new Bad(400, 'input');
  return r;
};
const priced = (cfg, ov, o) => {
  const rows = [], c = o.car && carQuote(cfg, ov, o.car), h = o.haru && haruQuote(cfg, ov, o.haru);
  if (c) { rows.push({ t: 'car', n: c.car.n, h: c.h, f: c.f, x: c.x, y: c.base }); for (const a of c.op) rows.push({ t: 'opt', n: a.o.n, D: a.o.d ? c.D : 1, y: a.y }); }
  const n = o.haru && hShort(house(cfg, o.haru.id));
  if (h) { if (h.wn) rows.push({ t: 'wd', n, k: h.wn, y: h.wy }); if (h.en) rows.push({ t: 'we', n, k: h.en, y: h.ey }); rows.push({ t: 'cl', n, y: h.cl }); if (h.pk) rows.push({ t: 'pk', k: h.n, y: h.pk }); }
  return { rows, total: (c?.sum || 0) + (h?.sum || 0) };
};
const newId = () => { const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; return `HT${jstToday().slice(2).replaceAll('-', '')}-${[...randomBytes(4)].map((b) => A[b % A.length]).join('')}`; };
const VIA = ['電話', 'メール', 'LINE', 'WeChat', 'WhatsApp'];

/* デモ予約：最初の1回だけ、2027年1月31日まで半分くらい埋める。管理画面の「設定」でまとめて消せる */
const seed = async () => {
  await seedChats();
  { const l = DEF.houses.slice(1).map((h) => h.id), d = await cmd('MGET', ...l.map(K.demoH)); for (let i = 0; i < l.length; i++) if (!d[i]) await seedHouse(l[i]); }
  if (!(await cmd('SET', K.demo, '1', 'NX'))) return false;
  try {
    await locked(async () => {
      const { cfg, ov, occ } = await base(), use = useOf(occ), now = Date.now();
      const l = demoBookings(cfg, ov, use, jstToday(), '2027-01-31').map((b) => ({ id: newId(), t: randomBytes(16).toString('hex'), at: now, src: 'demo', ...b, ...priced(cfg, ov, b) }));
      if (l.length) await putBk(...l);
    });
  } catch (e) { await cmd('DEL', K.demo); throw e; }
  return true;
};

/* あとから加えた宿にも、1回だけデモ予約を入れる */
const seedHouse = async (i) => {
  if (!(await cmd('SET', K.demoH(i), '1', 'NX'))) return;
  try {
    await locked(async () => {
      const { cfg, ov, occ } = await base(); if (!house(cfg, i)) return;
      const l = demoBookings(cfg, ov, useOf(occ), jstToday(), '2027-01-31', [i]).map((b) => ({ id: newId(), t: randomBytes(16).toString('hex'), at: Date.now(), src: 'demo', ...b, ...priced(cfg, ov, b) }));
      if (l.length) await putBk(...l);
    });
  } catch (e) { await cmd('DEL', K.demoH(i)); throw e; }
};

/* ---------- お客様側 ---------- */
async function data(url) {
  const js = url.searchParams.has('js');
  let out = null;
  try {
    await seed();
    const { cfg, ov, occ } = await base(), today = jstToday(), o2 = {};
    for (const i in ov) { o2[i] = {}; for (const d in ov[i]) if (d >= today) o2[i][d] = ov[i][d]; }
    out = { cfg: { ...cfg, cars: cfg.cars.filter((c) => c.on), houses: cfg.houses.filter((h) => h.on) }, ov: o2, use: useOf(occ) };
  } catch (e) { console.error('data', e.message); if (!js) return json({ e: 'server' }, 503); }
  return js ? new Response(`self.HT_DATA=${JSON.stringify(out)}`, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } }) : json(out);
}
async function book(b, ip) {
  if (!(await limit('book:' + ip, 20, 600))) throw new Bad(429, 'busy');
  const nm = str(b.nm, 60), tel = str(b.tel, 120), via = VIA.includes(b.via) ? b.via : '電話';
  if (!nm || !tel) throw new Bad(400, 'input');
  return locked(async () => {
    const { cfg, ov, occ } = await base(), o = order(cfg, b.o), how = b.how === 'online' ? 'online' : 'cash';
    if (how === 'online' ? !cfg.set.online : !cfg.set.cash) throw new Bad(400, 'how');
    const full = fullDays(cfg, ov, useOf(occ), o);
    if (full.length) throw new Bad(409, 'full', { d: full[0].d });
    if (how === 'online' && Object.values(needAsk(cfg, o)).some(Boolean)) throw new Bad(409, 'ask');
    const q = priced(cfg, ov, o);
    if (q.total !== Number(b.total)) throw new Bad(409, 'price', { total: q.total });
    const now = Date.now(), k = { id: newId(), t: randomBytes(16).toString('hex'), at: now, lang: ['ja', 'zh', 'en', 'ko'].includes(b.lang) ? b.lang : 'ja', src: 'web', how, st: how === 'online' ? 'hold' : 'request', pay: '', ...(how === 'online' ? { exp: now + HOLD } : {}), ...o, nm, via, tel, memo: str(b.memo, 1000), ...q, note: '' };
    await putBk(k);
    return { id: k.id, t: k.t };
  });
}
const mine = async (id, t) => { const b = await getBk(id); if (!b || !b.t || !same(b.t, str(t, 64))) throw new Bad(404, 'none'); return b; };
const view = (b, cfg) => ({ id: b.id, lang: b.lang, how: b.how, st: b.st === 'hold' && b.exp <= Date.now() ? 'late' : b.st, pay: b.pay, exp: b.exp, car: b.car && { ...b.car, opts: b.car.opts.map((i) => cfg.opts.find((o) => o.id === i)?.n || i) }, haru: b.haru, ad: b.ad, kd: b.kd, nm: b.nm, rows: b.rows, total: b.total, cancel: cfg.set.cancel });
/* 事前決済。今はデモで、押すだけで支払い済みになる。
   Stripeにつなぐときは、ここでCheckoutのページを作って移動先を返し、支払い完了の通知（Webhook）で paid を呼ぶ */
const paid = (id, by) => locked(async () => {
  const b = await getBk(id);
  if (!b) throw new Bad(404, 'none');
  if (b.st === 'ok') return b;
  if (b.st !== 'hold') throw new Bad(409, 'state');
  if (b.exp <= Date.now()) { const { cfg, ov, occ } = await base(); if (fullDays(cfg, ov, useOf(occ, Date.now(), b.id), b).length) throw new Bad(409, 'full'); }
  b.st = 'ok'; b.pay = by; b.payAt = Date.now(); delete b.exp;
  await putBk(b);
  return b;
});

/* ---------- 管理側 ---------- */
const hash = (pw, salt) => scryptSync(pw, salt, 32).toString('hex');
const account = async () => par(await cmd('GET', K.auth)) || { id: process.env.ADMIN_ID || 'z', pw: process.env.ADMIN_PASSWORD || 'z', v: '0' };
const checkPw = (a, pw) => (a.hash ? same(a.hash, hash(pw, a.salt)) : same(a.pw, pw));
const cookie = (v, age) => ({ 'set-cookie': `ht_s=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });
const PH = /^(\/img\/[a-z0-9]+\.jpg|\/api\/photo\?id=[a-f0-9]{24})$/;
const ph = (u, d = '') => (PH.test(u) ? u : d);
const tr = (l, keys) => { const r = {}; for (const g of ['zh', 'en', 'ko']) for (const k of keys) { const v = str(l?.[g]?.[k], 300); if (v) (r[g] ??= {})[k] = v; } return r; };
const yen = (v) => int(v, 0, 9999999);
const uid = (v) => (/^[a-z0-9]{2,16}$/.test(v) ? v : 'x' + randomBytes(5).toString('hex'));
const clean = (c) => {
  const lines = (v, n = 80) => (Array.isArray(v) ? v : []).map((x) => str(x, n)).filter(Boolean).slice(0, 12);
  const seen = new Set(), id = (v) => { let i = uid(v); while (seen.has(i)) i = uid(''); seen.add(i); return i; }, arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  const r = {
    cars: arr(c?.cars, 30).filter((x) => str(x?.n, 60)).map((x) => ({ id: id(x.id), n: str(x.n, 60), t: str(x.t, 300), s: int(x.s, 1, 60), ph: ph(x.ph), h6: yen(x.h6), h12: yen(x.h12), d1: yen(x.d1), dx: yen(x.dx), hx: yen(x.hx), stock: int(x.stock, 0, 50, 1), on: x.on ? 1 : 0, l: tr(x.l, ['n', 't']) })),
    opts: arr(c?.opts, 30).filter((x) => str(x?.n, 60)).map((x) => ({ id: id(x.id), n: str(x.n, 60), p: yen(x.p), u: str(x.u, 40), d: x.d ? 1 : 0, q: x.q ? 1 : 0, fl: x.fl ? 1 : 0, l: tr(x.l, ['n', 'u']) })),
    houses: arr(c?.houses, 30).filter((x) => str(x?.n, 40)).map((x) => ({ id: id(x.id), n: str(x.n, 40), ar: str(x.ar, 20), on: x.on ? 1 : 0, h: str(x.h, 80), t: str(x.t, 500), st: lines(x.st), ac: lines(x.ac), ad: str(x.ad, 200), nt: str(x.nt, 300), eq: lines(x.eq, 200), wd: yen(x.wd), we: yen(x.we), clean: yen(x.clean), park: yen(x.park), cap: int(x.cap, 0, 50), ph: ph(x.ph), rooms: arr(x.rooms, 20).filter((g) => str(g?.n, 40)).map((g) => ({ n: str(g.n, 40), p: arr(g.p, 40).filter((p) => ph(p?.u)).map((p) => ({ u: p.u, c: str(p.c, 80), w: int(p.w, 1, 6000, 560), h: int(p.h, 1, 6000, 420) })) })), l: tr(x.l, ['n', 'h', 't', 'nt']) })),
    hs: DEF.houses.map((h) => h.id),
    svc: arr(c?.svc, 30).filter((x) => str(x?.n, 60)).map((x) => ({ n: str(x.n, 60), u: str(x.u, 60), p: x.p === null || x.p === '' ? null : yen(x.p), l: tr(x.l, ['n', 'u']) })),
    set: { online: c?.set?.online ? 1 : 0, cash: c?.set?.cash ? 1 : 0, hol: arr(c?.set?.hol, 7).filter((n) => Number.isInteger(n) && n >= 0 && n < 7), cancel: str(c?.set?.cancel, 2000), open: int(c?.set?.open, 30, 730, 365), lead: int(c?.set?.lead, 0, 60, 1) },
  };
  if (!r.cars.some((x) => x.on)) throw new Bad(400, 'nocar');
  if (!r.houses.some((x) => x.on)) throw new Bad(400, 'nohouse');
  return r;
};
const photosIn = (c) => new Set([...c.cars.map((x) => x.ph), ...c.houses.flatMap((h) => [h.ph, ...h.rooms.flatMap((g) => g.p.map((p) => p.u))])].filter((u) => u.startsWith('/api/')).map((u) => u.slice(-24)));

async function admin(req, b, ip) {
  if (b.a === 'login') {
    const a = await account();
    if (!(await limit('login:' + ip, 10, 600))) throw new Bad(429, 'busy');
    if (!same(a.id, str(b.id, 60)) || !checkPw(a, String(b.pw ?? '').slice(0, 200))) throw new Bad(401, 'login');
    const t = randomBytes(32).toString('hex');
    await cmd('SET', K.ses(sha(t)), a.v, 'EX', 2592000);
    await cmd('DEL', K.rl('login:' + ip));
    return json({ ok: 1 }, 200, cookie(t, 2592000));
  }
  const tok = /(?:^|;\s*)ht_s=([a-f0-9]{64})/.exec(req.headers.get('cookie') || '')?.[1];
  if (!tok) throw new Bad(401, 'auth');
  const [v, a] = await Promise.all([cmd('GET', K.ses(sha(tok))), account()]);
  if (v === null || String(v) !== a.v) throw new Bad(401, 'auth');
  if (b.a === 'logout') { await cmd('DEL', K.ses(sha(tok))); return json({ ok: 1 }, 200, cookie('', 0)); }
  if (b.a === 'load') { await seed(); const [d, l, ch] = await Promise.all([base(), allBk(), chats()]); return json({ cfg: d.cfg, ov: d.ov, bk: l.map(({ t, ...x }) => x), today: jstToday(), id: a.id, ch }); }
  if (b.a === 'cfg') {
    const n = clean(b.cfg);
    return json({ cfg: await locked(async () => { const { cfg } = await base(); await cmd('SET', K.cfg, JSON.stringify(n)); const keep = photosIn(n); for (const i of photosIn(cfg)) if (!keep.has(i)) await cmd('DEL', K.img(i)); return n; }) });
  }
  if (b.a === 'cal') {
    return json({ ov: await locked(async () => {
      const { cfg, ov } = await base(), it = b.item, c = cfg.cars.find((x) => x.id === it), H = it && house(cfg, it), lim = dadd(jstToday(), -62);
      if (!H && !c) throw new Bad(400, 'input');
      const m = (ov[it] ??= {}), days = (Array.isArray(b.dates) ? b.dates : []).filter(isDate).slice(0, 800);
      for (const d of days) {
        if (b.reset) { delete m[d]; continue; }
        const r = { ...m[d] };
        for (const k of H ? ['p'] : ['h6', 'h12', 'd1', 'dx', 'hx']) if (b.set?.[k] !== undefined && b.set[k] !== '') r[k] = yen(b.set[k]);
        if (!H && b.set?.s !== undefined && b.set.s !== '') r.s = int(b.set.s, 0, 50);
        if (b.set?.x !== undefined) { if (b.set.x) r.x = 1; else delete r.x; }
        if (Object.keys(r).length) m[d] = r; else delete m[d];
      }
      for (const i in ov) for (const d in ov[i]) if (d < lim) delete ov[i][d];
      await cmd('SET', K.ov, JSON.stringify(ov));
      return ov;
    }) });
  }
  if (b.a === 'save') { /* 予約の追加・変更 */
    return json({ bk: await locked(async () => {
      const { cfg, ov, occ } = await base(), old = b.id ? await getBk(b.id) : null;
      if (b.id && !old) throw new Bad(404, 'none');
      const o = order(cfg, b.o, true), nm = str(b.nm, 60);
      if (!nm) throw new Bad(400, 'input');
      const live = !old || active(old);
      if (live && !b.force) { const f = fullDays(cfg, ov, useOf(occ, Date.now(), old?.id), o); if (f.length) throw new Bad(409, 'full', { d: f[0].d }); }
      const q = priced(cfg, ov, o);
      const k = { ...(old || { id: newId(), t: randomBytes(16).toString('hex'), at: Date.now(), lang: 'ja', src: 'staff', how: 'cash', st: 'ok', pay: '' }), ...o, nm, via: VIA.includes(b.via) ? b.via : '電話', tel: str(b.tel, 120), memo: str(b.memo, 1000), note: str(b.note, 1000), rows: q.rows, total: b.total === undefined || b.total === '' ? q.total : yen(b.total) };
      await putBk(k);
      const { t, ...x } = k; return x;
    }) });
  }
  if (b.a === 'state') {
    return json({ bk: await locked(async () => {
      const k = await getBk(b.id);
      if (!k) throw new Bad(404, 'none');
      if (b.st !== undefined) {
        if (!['request', 'ok', 'done', 'cancel'].includes(b.st)) throw new Bad(400, 'input');
        if (!active(k) && b.st !== 'cancel' && !b.force) { const { cfg, ov, occ } = await base(); const f = fullDays(cfg, ov, useOf(occ, Date.now(), k.id), k); if (f.length) throw new Bad(409, 'full', { d: f[0].d }); }
        k.st = b.st; delete k.exp;
      }
      if (b.pay !== undefined) { k.pay = ['', 'cash', 'refund'].includes(b.pay) ? b.pay : k.pay; k.payAt = Date.now(); }
      if (b.note !== undefined) k.note = str(b.note, 1000);
      await putBk(k);
      const { t, ...x } = k; return x;
    }) });
  }
  if (b.a === 'photo') {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(b.d || '');
    if (!m || m[1].length > 900000 || !m[1].startsWith('/9j/')) throw new Bad(400, 'photo');
    const id = randomBytes(12).toString('hex');
    await cmd('SET', K.img(id), m[1]);
    return json({ u: '/api/photo?id=' + id });
  }
  if (b.a === 'demodel') {
    return json({ c: await dropDemoChats(), n: await locked(async () => { const l = (await allBk()).filter((x) => x.src === 'demo'); if (l.length) { await cmd('HDEL', K.bk, ...l.map((x) => x.id)); await remake(); } return l.length; }) });
  }
  if (['chats', 'chat', 'reply', 'flag', 'toai', 'chdel'].includes(b.a)) return json(await chatAdmin(b, Bad));
  if (b.a === 'pass') {
    if (!checkPw(a, String(b.cur ?? ''))) throw new Bad(403, 'cur');
    const id = str(b.id, 60), pw = String(b.pw ?? '');
    if (!id || pw.length < 8 || pw.length > 200) throw new Bad(400, 'short');
    const salt = randomBytes(16).toString('hex'), v2 = randomBytes(6).toString('hex');
    await cmd('SET', K.auth, JSON.stringify({ id, salt, hash: hash(pw, salt), v: v2 }));
    await cmd('SET', K.ses(sha(tok)), v2, 'EX', 2592000);
    return json({ ok: 1 });
  }
  throw new Bad(400, 'input');
}

async function handle(req) {
  const url = new URL(req.url, 'https://x'), f = url.searchParams.get('f') || url.pathname.split('/').pop();
  const ip = req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || '-';
  if (req.method === 'GET') {
    if (f === 'data') return data(url);
    if (f === 'photo') {
      const id = url.searchParams.get('id') || '', d = /^[a-f0-9]{24}$/.test(id) ? await cmd('GET', K.img(id)) : null;
      return d ? new Response(Buffer.from(d, 'base64'), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable' } }) : json({ e: 'none' }, 404);
    }
    if (f === 'ticket') return json({ ok: await ticket(url.searchParams.get('t')) });
    if (f === 'ping') { /* 動作確認：データベースとAIにつながるか（5分に1回だけ実際に試す） */
      const c = par(await cmd('GET', K.ping)); if (c) return json(c);
      const t = Date.now(), a = await ask('ja', [{ role: 'user', content: '空港まで迎えに来てくれる？' }]), o = { db: 1, ai: a ? 1 : 0, ms: Date.now() - t, reply: a };
      await cmd('SET', K.ping, JSON.stringify(o), 'EX', 300); return json(o);
    }
    throw new Bad(404, 'none');
  }
  if (req.method !== 'POST') throw new Bad(405, 'method');
  /* 自分のサイト以外からの送信は受けない */
  const og = req.headers.get('origin') || '', host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  let oh = ''; try { oh = new URL(og).host; } catch {}
  if (!oh || (oh !== host && !(f !== 'admin' && SITES.includes(og)))) throw new Bad(403, 'origin');
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) throw new Bad(415, 'type');
  const raw = await req.text();
  if (raw.length > (f === 'admin' ? 1.2e6 : 2e4)) throw new Bad(413, 'size');
  const b = par(raw);
  if (!b || typeof b !== 'object') throw new Bad(400, 'json');
  if (f === 'admin') return admin(req, b, ip);
  if (['chat', 'talk', 'call'].includes(f)) return json(await chatPublic(f, b, req, ip, Bad));
  if (f === 'book') return json(await book(b, ip));
  if (f === 'bk') { const k = await mine(b.id, b.t); return json(view(k, (await base()).cfg)); }
  if (f === 'pay') { const k = await mine(b.id, b.t); if (k.how !== 'online') throw new Bad(409, 'state'); return json(view(await paid(k.id, 'demo'), (await base()).cfg)); }
  throw new Bad(404, 'none');
}
export default {
  async fetch(req) {
    try { return await handle(req); } catch (e) {
      if (e instanceof Bad) return json(e.body, e.status);
      console.error(e); return json({ e: 'server' }, 500);
    }
  },
};
