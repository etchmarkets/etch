// Small motion graphics for "What you get" and "How a market settles". One clock each, only while on screen.
(() => {
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, NS = 'http://www.w3.org/2000/svg';
const E = '#011EFE', L = '#7399F9', PALE = '#C6D3FB', INK = '#070A1C';
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), seg = (p, a, b) => cl((p - a) / (b - a));
const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, out = x => 1 - Math.pow(1 - x, 4), back = x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2), mix = (a, b, k) => a + (b - a) * k;
const el = (p, n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
const set = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
const at = (e, x, y, s = 1) => e.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${Math.max(0, s).toFixed(3)})`);
const svg = (q, vb) => { const s = document.querySelector(q); set(s, { viewBox: vb, 'aria-hidden': 'true' }); return s; };

// ---- What you get ----
const tiles = [
  (() => { const s = svg('#m0', '0 0 140 140'), g = { cx: 70, cy: 70, r: 58, fill: 'none', 'stroke-width': 20 };   // a 71¢ ring closes into $1
    el(s, 'circle', { ...g, stroke: PALE }); const r = el(s, 'circle', { ...g, stroke: E, pathLength: 100, transform: 'rotate(-90 70 70)' }), t = el(s, 'text', { x: 70, y: 80, 'text-anchor': 'middle', fill: INK, style: 'font:400 29px SG;letter-spacing:-.04em' });
    return p => { const k = io(seg(p, .18, .72)), v = Math.round(mix(71, 100, k)), b = seg(p, .72, .95); r.setAttribute('stroke-dasharray', mix(71, 100, k) + ' 100'); t.textContent = v > 99 ? '$1' : v + '¢'; s.style.transform = `scale(${1 + Math.sin(b * Math.PI) * .06})`; }; })(),
  (() => { const s = svg('#m1', '0 0 140 140'), c = [];                                                              // 100 squares, one leaves
    for (let i = 0; i < 100; i++) { const g = el(s, 'g'); el(g, 'rect', { x: -5, y: -5, width: 10, height: 10, fill: i == 9 ? E : PALE }); c.push([g, 7 + (i % 10) * 13, 14 + Math.floor(i / 10) * 13, i]); }
    return p => c.forEach(([g, x, y, i]) => { const a = back(seg(p, .02 + ((i % 10) + Math.floor(i / 10)) * .014, .26 + ((i % 10) + Math.floor(i / 10)) * .014)); if (i == 9) { const k = back(seg(p, .62, .84)); at(g, x + k * 6, y - k * 6, a * (1 + k * .75)); } else at(g, x, y, a); }); })(),
  (() => { const s = svg('#m2', '0 0 140 140'), c = [];                                                              // one dollar bursts into 100 credits
    for (let i = 0; i < 100; i++) { const a = i * 2.39996, r = 6.35 * Math.sqrt(i + .5); c.push([el(s, 'circle', { r: 4, fill: i % 7 == 0 ? L : E }), Math.cos(a) * r, Math.sin(a) * r, i]); }
    const g = el(s, 'g'); el(g, 'circle', { r: 40, fill: E }); el(g, 'text', { y: 10, 'text-anchor': 'middle', fill: '#fff', style: 'font:400 30px SG;letter-spacing:-.04em' }).textContent = '$1';
    return p => { const pop = back(seg(p, .02, .2)), go = seg(p, .4, .5); at(g, 70, 70, pop * (1 + Math.sin(seg(p, .3, .42) * Math.PI) * -.1) * (1 - io(go))); c.forEach(([d, x, y, i]) => { const k = out(seg(p, .42 + i * .0016, .8 + i * .0016)); at(d, 70 + x * k, 70 + y * k, k > 0 ? .5 + k * .5 : 0); }); }; })(),
  (() => { const s = svg('#m3', '0 0 480 34'), c = [];                                                               // set aside, use some, the rest comes back
    for (let i = 0; i < 24; i++) { const x = i * 20 + 8; el(s, 'rect', { x: x - 7, y: 9, width: 14, height: 24, fill: '#DCE4FB' }); const g = el(s, 'g'); c.push([g, el(g, 'rect', { x: -7, y: -12, width: 14, height: 24 }), x, i]); }
    return p => c.forEach(([g, r, x, i]) => { const a = out(seg(p, .02 + i * .008, .12 + i * .008)), used = i < 15 && p > .32 + i * .022, k = i >= 15 ? io(seg(p, .74 + (i - 15) * .012, .88 + (i - 15) * .012)) : 0; r.setAttribute('fill', used ? E : L); g.setAttribute('opacity', (1 - k).toFixed(2)); at(g, x - k * 26, 21 - k * 14, a * (1 - k * .3)); }); })()
];

// ---- How a market settles ----
const steps = [
  (() => { const s = svg('#t0', '0 0 120 120'), d = []; for (let i = 0; i < 7; i++) d.push(el(s, 'rect', { x: 56, width: 8, height: 8, fill: i % 2 ? L : '#fff' }));  // the gate shuts on trading
    const a = el(s, 'g'), b = el(s, 'g'); el(a, 'path', { d: 'M0 0H60V120H0Z', fill: L }); el(b, 'path', { d: 'M0 0H60V120H0Z', fill: '#fff' });
    return (p, t) => { const k = p > .5 ? back(seg(p, .5, .72)) : 0; at(a, mix(-14, 0, k), 0); at(b, mix(74, 60, k), 0); d.forEach((r, i) => set(r, { y: ((t * 70 + i * 19) % 134) - 8, opacity: 1 - seg(p, .42, .54) })); }; })(),
  (() => { const s = svg('#t1', '0 0 120 120'), h = [62, 22, 96, 44, 78, 30, 104, 52, 86], o = [...h].sort((x, y) => y - x), m = el(s, 'rect', { x: 0, y: o[4] - 1.5, width: 120, height: 3, fill: L });  // sales line up, the middle one is the price
    const c = h.map((y, i) => [el(s, 'rect', { x: -5, y: -5, width: 10, height: 10, fill: '#fff' }), y, i, o.indexOf(y)]);
    return p => { const k = io(seg(p, .1, .5)), l = io(seg(p, .52, .74)), z = back(seg(p, .7, .92)); m.setAttribute('transform', `scale(${l.toFixed(3)} 1)`); c.forEach(([r, y, i, j]) => { const mid = j == 4; at(r, mix(i, j, k) * 13.6 + 5.6, y, mid ? 1 + z * 1.5 : 1); r.setAttribute('opacity', mid ? 1 : mix(1, .45, l)); }); }; })(),
  (() => { const s = svg('#t2', '0 0 120 120'), g = { cx: 60, cy: 60, fill: 'none' };                                 // one full hour
    el(s, 'circle', { ...g, r: 58, stroke: 'rgba(255,255,255,.35)', 'stroke-width': 3 }); const a = el(s, 'circle', { ...g, r: 28.5, stroke: L, 'stroke-width': 57, pathLength: 100, transform: 'rotate(-90 60 60)' }), h = el(s, 'rect', { x: 58, y: 6, width: 4, height: 56, fill: '#fff' });
    return p => { const k = io(seg(p, .06, .94)); a.setAttribute('stroke-dasharray', (k * 100).toFixed(2) + ' 101'); h.setAttribute('transform', `rotate(${(k * 360).toFixed(1)} 60 60)`); }; })(),
  (() => { const s = svg('#t3', '0 0 120 120'), win = [0, 1, 3, 4, 5, 8], c = [];                                     // right shares pay, wrong ones don't
    for (let i = 0; i < 9; i++) { const g = el(s, 'g'); c.push([g, el(g, 'rect', { x: -18, y: -18, width: 36, height: 36 }), el(g, 'text', { y: 6, 'text-anchor': 'middle', fill: '#03126B', style: 'font:500 17px SG' }), 18 + (i % 3) * 42, 18 + Math.floor(i / 3) * 42, win.indexOf(i)]); }
    c.forEach(x => x[2].textContent = x[5] < 0 ? '' : '$1');
    return p => c.forEach(([g, r, t, x, y, w]) => { const k = w < 0 ? io(seg(p, .1, .4)) : back(seg(p, .22 + w * .09, .4 + w * .09)); r.setAttribute('fill', w >= 0 && k > .35 ? '#fff' : L); t.setAttribute('opacity', w < 0 ? 0 : cl(k)); at(g, x, y, w < 0 ? mix(1, .16, k) : 1 + Math.sin(cl(k) * Math.PI) * .14); }); })()
];

const run = (root, frame) => { let on = false, T = 0, last = 0; const tick = now => { if (!on) return; T += Math.min(.05, (now - last) / 1000 || 0); last = now; frame(T, v => T = v); requestAnimationFrame(tick); };
  new IntersectionObserver(e => { const v = e[0].isIntersecting; if (v && !on) { on = true; last = performance.now(); requestAnimationFrame(tick); } else if (!v) on = false; }, { threshold: .15 }).observe(root); };

const get = document.querySelector('.get'), cards = [...get.children], start = [-9, -9, -9, -9], SLOT = 3.4; let turn = -1, hover = -1;
const rest = [0, .5, .38, .3];                       // how each tile looks before its first turn
const tl = document.querySelector('.tl'), days = [...tl.querySelectorAll('.d')], head = tl.querySelector('.ph'), fill = tl.querySelector('.rf'), STEP = 2.5, LEN = STEP * 4 + 2.4;
const place = v => { const tall = getComputedStyle(tl).gridTemplateColumns.split(' ').length < 2, i = Math.min(3, Math.floor(v)), f = v - i, pos = n => tall ? days[Math.min(3, n)].offsetTop : tl.clientWidth * .25 * n, x = mix(pos(i), i < 3 ? pos(i + 1) : pos(3), f), z = tall ? tl.clientHeight : tl.clientWidth;
  head.style.transform = tall ? `translateY(${x}px)` : `translateX(${x}px)`; fill.style.transform = tall ? `scaleY(${x / (z - 60)})` : `scaleX(${x / z})`; };

if (calm) { tiles.forEach(f => f(1)); steps.forEach(f => f(1, 0)); place(3); return; }
tiles.forEach((f, i) => f(rest[i])); steps.forEach(f => f(0, 0)); tl.classList.add('play');
cards.forEach((c, i) => c.addEventListener('pointerenter', e => { if (e.pointerType != 'touch') hover = i; }));
run(get, T => { const n = Math.floor(T / SLOT) % 4; if (hover >= 0) { if (T - start[hover] > SLOT - .4) start[hover] = T; hover = -1; } if (n != turn) { turn = n; if (T - start[n] > SLOT - .4) start[n] = T; }
  tiles.forEach((f, i) => { const d = T - start[i]; if (start[i] >= 0 && d < SLOT) f(cl(d / (SLOT - .5))); }); });
let jump = -1; days.forEach((d, i) => d.addEventListener('click', () => jump = i));
run(tl, (T, to) => { if (jump >= 0) { T = Math.floor(T / LEN) * LEN + jump * STEP; to(T); jump = -1; } const t = T % LEN, rew = io(seg(t, LEN - .8, LEN)); let v = 0; for (let i = 1; i < 4; i++) v += io(seg(t, i * STEP - .55, i * STEP + .1)); place(v * (1 - rew));
  steps.forEach((f, i) => { f(cl((t - i * STEP - .1) / 1.9) * (1 - rew), T); days[i].classList.toggle('lit', t >= i * STEP - .1 && rew < .5); }); });
})();
