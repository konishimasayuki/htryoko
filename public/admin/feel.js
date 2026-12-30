/* さわり心地の部品：ばねの動き・下から出る画面・月の横スワイプ
   考え方は Apple の講演「Designing Fluid Interfaces」と、それをまとめた emilkowalski/skills の apple-design（MIT）を参考にした */
const slow = matchMedia('(prefers-reduced-motion:reduce)');
/* ばね：今の位置と速さから動き出すので、途中でつかんでも、向きを変えても、とぎれない */
export const spring = ({ x, v = 0, to, damping = 1, response = 0.35, on, done }) => {
  const w = (2 * Math.PI) / response, k = w * w, c = 2 * damping * w; let t0 = 0, id = 0;
  const s = { x, v, to, stop: () => { cancelAnimationFrame(id); s.off = 1; } };
  const step = (t) => {
    if (s.off) return;
    let dt = t0 ? Math.min(0.1, (t - t0) / 1000) : 1 / 60; t0 = t;
    for (; dt > 0; dt -= 1 / 240) { const h = Math.min(dt, 1 / 240); s.v += (-k * (s.x - s.to) - c * s.v) * h; s.x += s.v * h; }
    if (Math.abs(s.x - s.to) < 0.4 && Math.abs(s.v) < 12) { s.x = s.to; s.off = 1; on(s.x); done?.(); return; }
    on(s.x); id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return s;
};
/* 端をこえたら、引くほど重くなる */
export const rubber = (d, size) => (d * size * 0.55) / (size + 0.55 * Math.abs(d));
/* 指を離した勢いで、どこまで進むか */
const project = (v) => ((v / 1000) * 0.998) / 0.002;
/* 直前0.1秒の動きから速さを出す */
const tracker = () => { const h = []; return { add: (p) => { const t = performance.now(); h.push([t, p]); while (h.length > 2 && t - h[0][0] > 100) h.shift(); }, get: () => { const a = h[0], b = h.at(-1); return !a || b[0] - a[0] < 5 || performance.now() - b[0] > 80 ? 0 : ((b[1] - a[1]) / (b[0] - a[0])) * 1000; } }; };

/* ---------- 下から出る画面（パソコンでは真ん中に出る） ---------- */
export const sheet = (d, canClose, o = {}) => {
  const O = { head: '.dh', body: '.db', wide: 900, up: () => d.showModal(), down: () => d.close(), is: () => d.open, ...o };
  let y = 0, sp = null, open = false;
  const H = () => d.offsetHeight || 1, wide = () => innerWidth >= O.wide;
  const put = (v) => { y = v; const q = Math.max(0, Math.min(1, v / H())); d.style.setProperty('--dim', 1 - q); if (slow.matches) d.style.opacity = 1 - q; else if (wide()) { d.style.opacity = 1 - q; d.style.transform = `scale(${1 - (O.shrink || 0.05) * q})`; } else { d.style.opacity = ''; d.style.transform = v ? `translateY(${v}px)` : ''; } };
  const fin = () => { sp?.stop(); sp = null; if (!open) { O.down(); clear(); } };
  /* 閉じるときは、画面の外に出た時点で終わりにする（次の操作を待たせない） */
  const go = (to, v = 0, flick) => { sp?.stop(); sp = spring({ x: y, v, to, damping: flick ? 0.82 : 1, response: open ? 0.32 : 0.26, on: (n) => { put(n); if (!open && n >= H() * 0.97) fin(); }, done: fin }); };
  const clear = () => { y = 0; d.style.transform = d.style.opacity = ''; d.style.removeProperty('--dim'); };
  const api = {
    show: () => { if (!O.is()) { O.up(); put(H()); } if (!open) { open = true; go(0); } },
    shut: (v = 0) => { if (!O.is() || !open) return; open = false; go(H(), v); },
    ask: (v = 0) => { if (canClose()) api.shut(v); else go(0, 0); },
    kill: () => { sp?.stop(); sp = null; open = false; if (O.is()) O.down(); clear(); },
    get on() { return open; },
  };
  /* 見出しか、いちばん上まで戻した中身を、下に引いて閉じる */
  let s = null;
  d.addEventListener('touchstart', (e) => { if (wide() || slow.matches || e.touches.length > 1) { s = null; return; } const t = e.touches[0], b = e.target.closest?.(O.body); s = { x0: t.clientX, y0: t.clientY, from: y, b, head: !!e.target.closest?.(O.head), on: false, tr: tracker() }; if (sp && (s.head || open)) { sp.stop(); sp = null; s.from = y; s.held = 1; } }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (!s) return; const t = e.touches[0], dx = t.clientX - s.x0, dy = t.clientY - s.y0;
    if (!s.on) {
      if (s.head || s.held) { if (Math.abs(dy) < 6) return; } else if (!(s.b && s.b.scrollTop <= 0 && dy > 0 && dy > Math.abs(dx) && !e.target.closest('textarea,select'))) { s = null; return; }
      s.on = true; s.y0 = t.clientY;
      if (s.b && document.activeElement !== document.body) document.activeElement.blur?.();
    }
    if (e.cancelable) e.preventDefault();
    const v = s.from + t.clientY - s.y0; s.tr.add(t.clientY); put(v < 0 ? rubber(v, H()) : v);
  }, { passive: false });
  const end = () => { if (!s) return; const { on, held, tr } = s; s = null; if (!on) { if (held) go(open ? 0 : H()); return; } const v = tr.get(); if (y + project(v) > H() * 0.33) { open = true; api.ask(v); } else { open = true; go(0, v, Math.abs(v) > 200); } };
  d.addEventListener('touchend', end); d.addEventListener('touchcancel', end);
  d.addEventListener('cancel', (e) => { e.preventDefault(); api.ask(); });
  return api;
};

/* ---------- 月を横にスワイプ。前・今・次の3か月を並べておき、指にそのままついてくる ---------- */
export const pager = (box, { html, can, moved }) => {
  const tr = box.firstElementChild; let x = 0, sp = null, s = null, drag = false;
  const W = () => box.clientWidth || 1, put = (v) => { x = v; tr.style.transform = `translateX(${v - W()}px)`; };
  const mark = () => [...tr.children].forEach((c, i) => (c.inert = i !== 1));
  const fill = () => { tr.innerHTML = [-1, 0, 1].map(html).join(''); mark(); put(0); };
  /* 並びを1か月ずらす（見えている月は作り直さないので、指が外れない） */
  const commit = (n) => { moved(n); if (n > 0) { tr.firstElementChild.remove(); tr.insertAdjacentHTML('beforeend', html(1)); } else { tr.lastElementChild.remove(); tr.insertAdjacentHTML('afterbegin', html(-1)); } mark(); put(x + n * W()); };
  const go = (n, v = 0) => { sp?.stop(); if (slow.matches) { sp = null; if (n) { commit(n); put(0); } return; } sp = spring({ x, v, to: -n * W(), damping: Math.abs(v) > 200 && !n ? 0.85 : 1, response: 0.35, on: put, done: () => { sp = null; if (n) { commit(n); put(0); } } }); sp.n = n; };
  const settle = () => { if (sp) { const n = sp.n; sp.stop(); sp = null; if (n) commit(n); } };
  box.addEventListener('touchstart', (e) => { drag = false; if (e.touches.length > 1) { s = null; return; } const t = e.touches[0]; const was = !!sp; settle(); s = { x0: t.clientX, y0: t.clientY, from: x, on: was, tr: tracker() }; }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!s) return; const t = e.touches[0], dx = t.clientX - s.x0, dy = t.clientY - s.y0;
    if (!s.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s = null; return; } if (Math.abs(dx) < 10) return; s.on = true; s.x0 = t.clientX; }
    drag = true; if (e.cancelable) e.preventDefault(); s.tr.add(t.clientX);
    let v = s.from + t.clientX - s.x0; const n = v < 0 ? 1 : -1; if (!can(n)) v = rubber(v, W()); put(Math.max(-W(), Math.min(W(), v)));
  }, { passive: false });
  const end = () => { if (!s) return; const { on, tr: k } = s; s = null; if (!on) return; const v = k.get(), p = x + project(v); let n = p < -W() / 2 ? 1 : p > W() / 2 ? -1 : 0; if (n && (!can(n) || n * x > 0)) n = 0; go(n, v); };
  box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
  box.addEventListener('click', (e) => { if (drag) { e.stopPropagation(); e.preventDefault(); drag = false; } }, true);
  const ro = new ResizeObserver(() => { if (!box.isConnected) return ro.disconnect(); if (!sp && !s) put(0); }); ro.observe(box);
  fill();
  return { go: (n) => { settle(); if (can(n)) go(n); else if (x) go(0); } };
};
/* iPhoneで、押した瞬間の見た目の変化を出すために必要 */
document.addEventListener('touchstart', () => {}, { passive: true });
