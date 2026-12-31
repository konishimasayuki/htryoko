/* Upstash Redis（VercelのStorage連携で入る環境変数を自動で見つける） */
const env = process.env;
const conf = () => {
  for (const k of Object.keys(env)) {
    if (/(KV_REST_API_URL|REDIS_REST_URL)$/.test(k) && env[k]) { const t = env[k.replace(/URL$/, 'TOKEN')]; if (t) return { url: env[k].replace(/\/$/, ''), token: t }; }
  }
  throw new Error('no redis env');
};
export const hasRedis = () => { try { return !!conf(); } catch { return false; } };
export async function cmd(...c) {
  const { url, token } = conf();
  const r = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(c), signal: AbortSignal.timeout(6000) });
  const j = await r.json();
  if (j.error) throw new Error('redis: ' + j.error);
  return j.result;
}
const P = 'ht:';
export const K = { cfg: P + 'cfg', ov: P + 'cal', occ: P + 'occ', bk: P + 'bk', auth: P + 'auth', lock: P + 'lock', img: (i) => P + 'img:' + i, ses: (i) => P + 's:' + i, rl: (i) => P + 'rl:' + i, demo: P + 'demo1', demo2: P + 'demo2', demoH: (i) => P + 'demo:h:' + i, ch: P + 'ch', chno: P + 'chno', msg: (i) => P + 'chm:' + i, tk: (i) => P + 'tk:' + i, ping: P + 'ping' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* 同時に2件の予約が入っても重ならないように、1件ずつ処理する */
export async function locked(fn) {
  const id = crypto.randomUUID();
  for (let i = 0; ; i++) {
    if (await cmd('SET', K.lock, id, 'NX', 'PX', 15000)) break;
    if (i > 40) throw new Error('lock');
    await sleep(80 + Math.random() * 80);
  }
  try { return await fn(); } finally {
    await cmd('EVAL', "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end", 1, K.lock, id).catch(() => {});
  }
}
export async function limit(key, max, sec) {
  const k = K.rl(key), n = await cmd('INCR', k);
  if (n === 1) await cmd('EXPIRE', k, sec);
  return n <= max;
}
