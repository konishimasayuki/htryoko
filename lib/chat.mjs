/* AIチャットの会話を保存し、スタッフに引き継ぐ。
   お客様は、ブラウザごとの番号（c と合い言葉 k）で見分ける。IPアドレスは保存しない */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DEMO_CHATS } from './demochat.mjs';
import { K, cmd, limit, locked } from './store.mjs';
const AI = 'https://htryoko.ninjin-konishi.workers.dev/api/ai', KEEP = 180 * 864e5;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const par = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);
const get = async (id) => (/^[a-f0-9]{12}$/.test(id) ? par(await cmd('HGET', K.ch, id)) : null);
const push = async (id, r, t) => { await cmd('RPUSH', K.msg(id), JSON.stringify({ r, t, at: Date.now() })); };
const read = async (id, from = 0) => ((await cmd('LRANGE', K.msg(id), from, -1)) || []).map(par).filter(Boolean);
/* 会話の情報を1か所だけ書き換える（同時に書いても消えないように順番に処理） */
const edit = (id, fn) => locked(async () => { const m = await get(id); if (!m) return null; fn(m); m.up = Date.now(); await cmd('HSET', K.ch, id, JSON.stringify(m)); await cmd('EXPIRE', K.msg(id), KEEP / 1e3); return m; });

export const ticket = async (t) => (/^[a-f0-9]{32}$/.test(t || '') ? !!(await cmd('GETDEL', K.tk(t))) : false);
export async function ask(lang, messages) {
  try {
    if (!(await limit('ai', 60, 60))) return '';
    const t = randomBytes(16).toString('hex');
    await cmd('SET', K.tk(t), '1', 'EX', 60);
    const r = await fetch(AI, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t, lang, messages }), signal: AbortSignal.timeout(40000) });
    const j = await r.json();
    if (!r.ok) console.error('ai', r.status, j.error);
    return r.ok && typeof j.reply === 'string' ? j.reply : '';
  } catch (e) { console.error('ai', e.message); return ''; }
}
const device = (u) => (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Macintosh|Windows|Linux|CrOS/.test(u) ? 'パソコン' : '');

export async function chatPublic(f, b, req, ip, Bad) {
  let m = await get(b.c);
  if (m && !timingSafeEqual(Buffer.from(m.k), Buffer.from(sha(String(b.k || ''))))) m = null;
  let k;
  if (f === 'talk' && !m) throw new Bad(404, 'none');
  if (f !== 'talk' && !((await limit('chat:' + ip, 40, 60)) && (!m || (await limit('ch:' + m.id, 12, 60))))) throw new Bad(429, 'busy');
  const q = f === 'chat' ? str(b.q, 400) : '';
  if (f === 'chat' && !q) throw new Bad(400, 'input');
  if (!m) {
    if (!(await limit('chnew:' + ip, 20, 600))) throw new Bad(429, 'busy');
    k = randomBytes(16).toString('hex');
    const cc = req.headers.get('x-ht-country') || req.headers.get('x-vercel-ip-country') || '', now = Date.now();
    m = { id: randomBytes(6).toString('hex'), k: sha(k), no: await cmd('INCR', K.chno), at: now, up: now, lang: ['ja', 'zh', 'en', 'ko'].includes(b.lang) ? b.lang : 'ja', dev: device(req.headers.get('user-agent') || ''), cc: /^[A-Z]{2}$/.test(cc) ? cc : '', mode: 'ai', flag: 0, nm: '', tel: '', last: '', n: 0 };
    await cmd('HSET', K.ch, m.id, JSON.stringify(m));
    b.n = 0;
  }
  const id = m.id;
  if (f === 'call') { /* お客様が「スタッフに聞く」を押した、または連絡先を入れた */
    const nm = str(b.nm, 60), tel = str(b.tel, 120), had = m.flag || m.mode === 'staff';
    m = await edit(id, (x) => { x.flag = 1; if (nm) x.nm = nm; if (tel) x.tel = tel; });
    if (nm || tel) await push(id, 'x', 'contact'); else if (!had) await push(id, 'x', 'call');
  }
  if (f === 'chat') {
    await push(id, 'u', q);
    m = await edit(id, (x) => { if (x.mode === 'staff' && Date.now() - (x.sat || 0) > 864e5) x.mode = 'ai'; x.last = q.slice(0, 80); x.n++; if (['ja', 'zh', 'en', 'ko'].includes(b.lang)) x.lang = b.lang; if (x.mode === 'staff') x.flag = 1; });
    if (m.mode !== 'staff') {
      const h = (await read(id, -14)).filter((x) => x.r !== 'x').slice(-9).map((x) => ({ role: x.r === 'u' ? 'user' : 'assistant', content: x.t.replace(/\[\[\w+\]\]/g, '').trim() || '…' }));
      const a = await ask(m.lang, h), up = !a || /\[\[\s*staff\s*\]\]/i.test(a), now = await get(id);
      if (now?.mode === 'ai') { /* 考えている間にスタッフが入ったら、AIの答えは出さない */
        if (a) await push(id, 'a', a.replace(/\[\[\s*staff\s*\]\]/gi, '').trim() || '…'); else await push(id, 'x', 'fail');
        if (up) { if (a && !now.flag) await push(id, 'x', 'auto'); m = await edit(id, (x) => { x.flag = 1; }); }
      }
    }
  }
  m = (await get(id)) || m;
  const from = Math.max(0, Math.min(5000, Number.isInteger(b.n) ? b.n : 0));
  return { c: id, ...(k ? { k } : {}), act: m.flag || m.mode === 'staff' ? 1 : 0, staff: m.mode === 'staff' ? 1 : 0, has: m.tel ? 1 : 0, m: (await read(id, from)).map(({ r, t }) => ({ r, t })) };
}

/* ---------- 管理画面 ---------- */
/* デモの会話：最初の1回だけ入れる */
export async function seedChats() {
  if (!(await cmd('SET', K.demo2, '1', 'NX'))) return;
  try {
    const now = Date.now(), end = await cmd('INCRBY', K.chno, DEMO_CHATS.length);
    const l = [...DEMO_CHATS].sort((a, b) => b.m[0][0] - a.m[0][0]).map(({ m, ...c }, i) => {
      const id = randomBytes(6).toString('hex'), at = (n) => now - n * 6e4, us = m.filter((x) => x[1] === 'u'), ss = m.filter((x) => x[1] === 's');
      return { meta: { nm: '', tel: '', ...c, id, k: sha(randomBytes(16).toString('hex')), no: end - DEMO_CHATS.length + 1 + i, at: at(m[0][0]), up: at(m.at(-1)[0]), last: us.at(-1)[2].slice(0, 80), n: us.length, demo: 1, ...(ss.length ? { sat: at(ss.at(-1)[0]) } : {}) }, msg: m.map(([n, r, t]) => JSON.stringify({ r, t, at: at(n) })) };
    });
    for (const x of l) { await cmd('RPUSH', K.msg(x.meta.id), ...x.msg); await cmd('EXPIRE', K.msg(x.meta.id), KEEP / 1e3); }
    await cmd('HSET', K.ch, ...l.flatMap((x) => [x.meta.id, JSON.stringify(x.meta)]));
  } catch (e) { await cmd('DEL', K.demo2); throw e; }
}
export async function dropDemoChats() {
  const l = (await chats()).filter((c) => c.demo);
  if (l.length) { await cmd('HDEL', K.ch, ...l.map((c) => c.id)); await cmd('DEL', ...l.map((c) => K.msg(c.id))); }
  return l.length;
}
export async function chats() {
  const r = (await cmd('HGETALL', K.ch)) || [], l = [], old = [];
  for (let i = 1; i < r.length; i += 2) { const m = par(r[i]); if (!m) continue; if (Date.now() - m.up > KEEP) old.push(m.id); else { delete m.k; l.push(m); } }
  if (old.length) await cmd('HDEL', K.ch, ...old);
  return l.sort((a, b) => b.up - a.up);
}
export async function chatAdmin(b, Bad) {
  if (b.a === 'chats') return { ch: await chats() };
  if (!(await get(b.id))) throw new Bad(404, 'none');
  if (b.a === 'chdel') { await cmd('HDEL', K.ch, b.id); await cmd('DEL', K.msg(b.id)); return { ok: 1 }; }
  if (b.a === 'reply') {
    const t = str(b.t, 1000); if (!t) throw new Bad(400, 'input');
    await edit(b.id, (x) => { x.mode = 'staff'; x.flag = 0; x.sat = Date.now(); });
    await push(b.id, 's', t);
  }
  if (b.a === 'flag') await edit(b.id, (x) => { x.flag = b.on ? 1 : 0; });
  if (b.a === 'toai') { await edit(b.id, (x) => { x.mode = 'ai'; x.flag = 0; }); await push(b.id, 'x', 'toai'); }
  const { k, ...m } = await get(b.id);
  return { m, msg: await read(b.id) };
}
