// Flow Read page: per-minute options flow for SPY, SPX and QQQ. Context only; nothing here is a trade instruction.
"use strict";
const F = { ym: {}, data: null, ticker: store("cup.flow.t") || "SPX", scope: store("cup.flow.s") || "zero", timer: null, view: [0, 390], hover: null,
  past: !!window.FLOW_PAST, story: !!window.FLOW_STORY, sday: null, src: store("cup.story.src") || "own", days: null, day: store("cup.past.d"), cut: null, tf: store("cup.flow.tf") || "auto", gex: store("cup.flow.gex") || "zero", gexb: store("cup.flow.gexb2") || "auto", dp: store("cup.flow.dp2") || "levels", dpmin: store("cup.flow.dpmin") || "10000000",
  gexs: store("cup.flow.gexs") || "zero", walls: store("cup.flow.walls") || "on", lvls: store("cup.flow.lvls") || "on", gmap: store("cup.flow.gmap") || "on", ntop: +store("cup.flow.ntop") || 3, pt: store("cup.flow.pt") || "main", bp: store("cup.flow.bp") || "main", bg: store("cup.flow.bg") || "main", opts: false };   // past: the Past Flow tab; cut: replay time
const C_UP = "#4fd1a5", C_DOWN = "#ff6b7d";          // candles: TradingView-style green up, red down
const C_CALLS = "#7aa7ff", C_PUTS = "#ff6b7d", C_LINE = "#e6e9f5", C_PRICE = "#777b93", C_GRID = "#161616";
// Price levels: grey family for the day's own levels, purple for the owner's. Dash pattern tells the kinds apart.
const LV = { today: { c: "#9da1b8", dash: null, w: 1, tag: "Today" }, yesterday: { c: "#9da1b8", dash: "6 4", w: 1, tag: "Yesterday" },
  round: { c: "#50536a", dash: "2 4", w: 1, tag: "Round" }, yours: { c: "#f0b46a", dash: null, w: 1.5, tag: "Yours" } };
const LVSHORT = { "Today's open": "Open", "Today's high": "High", "Today's low": "Low", "Yesterday's high": "Y high",
  "Yesterday's low": "Y low", "Yesterday's close": "Y close" };
const wallStyle = w => ({ c: w.side === "call" ? C_CALLS : C_PUTS, dash: w.scope === "all" ? "7 4" : null, w: 1.5 });
const lvColor = l => l.kind === "wall" ? wallStyle(l).c : (LV[l.kind] || LV.round).c;
const lvClass = l => l.kind === "wall" ? (l.scope === "all" || l.basis === "vol" ? "lg-dash" : "lg-line") : l.kind === "yesterday" ? "lg-dash" : l.kind === "round" ? "lg-dots" : "lg-line";
const pfmt = v => v === null || v === undefined ? "n/a" : num(v, 2);
const SCOPE = { zero: "0DTE only", all: "All expirations" };
const NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v); el.append(...kids); return el; };
function short(v, money) {
  if (v === null || v === undefined) return "n/a";
  const a = Math.abs(v), sign = v < 0 ? "−" : money === "plain" ? "" : "+";
  const body = a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(2) + "M" : a >= 1e3 ? (a / 1e3).toFixed(1) + "K" : a.toFixed(0);
  return sign + (money === true ? "$" : "") + body;
}
const MIN0 = 9 * 60 + 30, SPAN = 390;                       // the x axis is always 09:30 to 16:00
const minOf = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) - MIN0;

async function load() {
  if (F.past) return loadPast();
  if (F.story) return storyLoad();
  const [d, r] = await Promise.all([getJSON("/api/flow"), getJSON("/api/regime").catch(() => null)]);
  const g = (r && r.live && r.live.gex_line) || null, gOld = F.reg ? F.reg.as_of : null;
  F.reg = g;
  if (F.data && !d.error && F.data.updated === d.updated && F.data.day === d.day && (g ? g.as_of : null) === gOld) return;   // nothing new
  F.data = d; render();
}

// The Regime Engine's one confirmed finding as a context line (docs/regime-engine-phase3-results.md): with our own GEX
// (start-of-day open interest) below zero, SPX's next 15 minutes tended to move more than usual; above zero, less.
// Shown only while the engine's live read is fresh (today, at most 5 minutes old). Context only: no direction.
function movesLine() {
  const g = F.reg;
  if (!g || !g.text || !g.as_of) return null;
  const t = new Date(g.as_of), age = (Date.now() - t.getTime()) / 60000;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  if (t.toLocaleDateString("en-CA", { timeZone: "America/New_York" }) !== today || age > 5) return null;
  const big = g.gex_sign === "-", c = big ? "var(--gold)" : "var(--teal)";
  const bn = g.gex === null ? "–" : (g.gex < 0 ? "−" : "+") + "$" + (Math.abs(g.gex) / 1e9).toFixed(1) + "B per 1%";
  const flip = g.gamma_flip === null ? "no flip within 3%" :
    `gamma flip ${Math.round(g.gamma_flip)} (${Math.abs(g.distance_to_flip_pct).toFixed(2)}% ${g.distance_to_flip_pct > 0 ? "above" : "below"} price)`;
  return h("section", { class: "panel movesline", "aria-label": "Moves", style: `border-left:3px solid ${c}` },
    h("div", { style: "display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline" },
      h("b", { style: `color:${c}` }, g.text),
      h("span", { class: "mono sub" }, `GEX ${bn}`),
      h("span", { class: "mono sub" }, flip),
      h("span", { class: "sub" }, `Regime Engine · as of ${hhmm(g.as_of)} ET`)),
    h("div", { class: "fread-note", style: "margin-top:4px" }, g.note || "Context only: says nothing about direction."));
}

function ticks(lo, hi, n = 4) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

// The three charts share one time window (F.view, minutes after 09:30) and one crosshair (F.hover), so dragging or
// zooming one moves them all. Each chart is redrawn into its own box; the gestures sit on the boxes, which stay put.
const CH = {};
const RM = w => w * 0.25;              // the day can be dragged left past 16:00 a little, leaving empty room on the right
const clampView = () => {
  let [a, b] = F.view, w = Math.min(SPAN, Math.max(10, b - a));
  a = Math.min(SPAN + RM(w) - w, Math.max(0, a)); F.view = [a, a + w];
};
function tstep(span) { return [5, 10, 15, 30, 60, 120].find(st => span / st <= 7) || 120; }
const hm = m => { const t = MIN0 + Math.round(m); return t12(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`); };

// Only charts on screen are redrawn while dragging, zooming or hovering; one scrolled away catches up when it comes back.
const IO = "IntersectionObserver" in window ? new IntersectionObserver(es => {
  for (const e of es) {
    const c = CH[e.target.id]; if (!c || c.host !== e.target) continue;
    c.vis = e.isIntersecting;
    if (c.vis && c.stale) { c.stale = false; draw(e.target.id); }
  }
}, { rootMargin: "150px 0px" }) : null;
function resetCharts() { if (IO) IO.disconnect(); for (const k in CH) delete CH[k]; }
function chart(host, o) {
  CH[host.id] = { host, o, vis: true };
  draw(host.id);
  if (IO) IO.observe(host);
  let lastT = 0;
  gestures(host, {
    wheel: "chart",
    lock: () => !!o.candles,                          // price charts: a finger moves the chart every way (the page scrolls beside it)
    canZoom: dir => dir < 0 || F.view[1] - F.view[0] < SPAN - 0.5 || !!ZT,   // fully zoomed out: the page scrolls on
    onWheel: (f, at) => wheelZoom(f, at ? (at[0] - CH[host.id].L) / (CH[host.id].pw || 1) : 0.5),
    onDown: () => { stopAnim(); F.vel = 0; lastT = performance.now(); },
    onPan: (dx, dy, info) => {
      const c = CH[host.id], cx = c.ctx;
      // Price charts (mouse or finger): up/down moves the price scale, and dragging on the price numbers or the tags at the
      // sides stretches or squeezes it (like a trading terminal). Double-click goes back to automatic.
      if (o.candles && info && cx && dy && (info.type === "mouse" || Math.abs(dy) > Math.abs(dx))) {
        const onAxis = info.start[0] < cx.L || info.start[0] > cx.L + cx.pw;
        const yk = host.id + "|" + F.ticker, ym = F.ym[yk] || { lo: cx.lo, hi: cx.hi }, r = ym.hi - ym.lo;
        if (onAxis) { const f = Math.exp(dy * 0.006), mid = (ym.lo + ym.hi) / 2; F.ym[yk] = { lo: mid - r * f / 2, hi: mid + r * f / 2 }; drawAll(); return; }
        const d = dy * r / (cx.ph || 1); F.ym[yk] = { lo: ym.lo + d, hi: ym.hi + d };
        if (!dx) { drawAll(); return; }
      }
      const now = performance.now(), dt = Math.max(1, now - lastT); lastT = now;
      F.vel = 0.75 * (dx / dt) + 0.25 * (F.vel || 0);                    // px per ms, smoothed, for the glide after
      panBy(dx, CH[host.id].pw); },
    onEnd: () => { if (performance.now() - lastT < 80 && Math.abs(F.vel || 0) > 0.15) glide(CH[host.id].pw); },
    onZoom: (f, at) => zoomAt(f, at ? (at[0] - CH[host.id].L) / (CH[host.id].pw || 1) : 0.5),
    onHover: p => hoverAt(host.id, p[0], p[1]), onTap: p => hoverAt(host.id, p[0], p[1]),
    onLeave: () => { F.hover = null; hoverAll(); }, onReset: () => { F.ym = {}; animateView([0, SPAN]); } });
  if (o.candles) host.addEventListener("pointermove", e => { const cx = CH[host.id].ctx; if (!cx || e.buttons) return;
    const px = e.clientX - host.getBoundingClientRect().left; host.style.cursor = px < cx.L || px > cx.L + cx.pw ? "ns-resize" : ""; });
}
function panBy(dx, pw, now) { const [a, b] = F.view; const sh = -dx * (b - a) / (pw || 1); F.view = [a + sh, b + sh]; clampView(); if (now) drawNow(); else drawAll(); }
function zoomAt(f, frac) {
  const [a, b] = F.view, fr = Math.min(1, Math.max(0, frac)), m = a + fr * (b - a), w = Math.min(SPAN, Math.max(10, (b - a) * f));
  F.view = [m - fr * w, m - fr * w + w]; clampView(); drawAll();
}
// Smooth moves: buttons, reset and the overview bar ease into place; a flick keeps gliding and slows down.
function stopAnim() { if (F.anim) cancelAnimationFrame(F.anim); F.anim = null; if (F.zanim) cancelAnimationFrame(F.zanim); F.zanim = 0; ZT = null; }
// Wheel zoom: each notch moves a target, and the view eases toward it every frame, so zooming glides instead of jumping.
let ZT = null;
function wheelZoom(f, frac) {
  if (F.anim) { cancelAnimationFrame(F.anim); F.anim = null; }
  const [a, b] = ZT || F.view, fr = Math.min(1, Math.max(0, frac)), m = a + fr * (b - a), w = Math.min(SPAN, Math.max(10, (b - a) * f));
  ZT = fit(m - fr * w, w);
  if (reduced()) { F.view = ZT; ZT = null; clampView(); return drawAll(); }
  if (F.zanim) return;
  const step = () => {
    const [x0, x1] = F.view, [t0, t1] = ZT;
    if (Math.abs(x0 - t0) + Math.abs(x1 - t1) < 0.05) { F.view = [t0, t1]; ZT = null; F.zanim = 0; }
    else { F.view = [x0 + (t0 - x0) * 0.3, x1 + (t1 - x1) * 0.3]; F.zanim = requestAnimationFrame(step); }
    clampView(); drawNow();
  };
  F.zanim = requestAnimationFrame(step);
}
function animateView(to, ms = 260) {
  stopAnim();
  const from = F.view.slice(), t0 = performance.now();
  if (reduced()) { F.view = to; clampView(); return drawAll(); }
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    F.view = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]; clampView(); drawNow();
    F.anim = k < 1 ? requestAnimationFrame(step) : null;
  };
  F.anim = requestAnimationFrame(step);
}
const fit = (a, w) => { const na = Math.min(SPAN + RM(w) - w, Math.max(0, a)); return [na, na + w]; };
function zoomTo(f, frac) {
  const [a, b] = F.view, fr = Math.min(1, Math.max(0, frac)), m = a + fr * (b - a), w = Math.min(SPAN, Math.max(10, (b - a) * f));
  animateView(fit(m - fr * w, w));
}
function glide(pw) {
  stopAnim(); if (reduced()) return;
  let v = F.vel, t = performance.now();
  const step = now => {
    const dt = Math.min(40, now - t); t = now;
    const before = F.view[0]; panBy(v * dt, pw, true); v *= Math.pow(0.94, dt / 16);
    F.anim = Math.abs(v) > 0.02 && F.view[0] !== before ? requestAnimationFrame(step) : null;
  };
  F.anim = requestAnimationFrame(step);
}
function resetView() { F.hover = null; F.ym = {}; animateView([0, SPAN]); }
function hoverAt(id, px, py) {
  const c = CH[id]; if (!c || !c.pw) return;
  const [a, b] = F.view;
  F.hover = { id, m: a + (px - c.L) / c.pw * (b - a), py }; hoverAll();
}
let rafHov = 0;                                      // the crosshair only: the charts themselves are not rebuilt
function hoverAll() { if (!rafHov) rafHov = requestAnimationFrame(() => { rafHov = 0; for (const id in CH) if (CH[id].vis !== false) drawHover(id); }); }
let rafAll = 0;                                      // many moves in one frame: draw once
function drawAll() { if (!rafAll) rafAll = requestAnimationFrame(() => { rafAll = 0; drawNow(); }); }
function drawNow() {
  for (const id in CH) {
    const c = CH[id];
    if (c.vis === false) { c.stale = true; continue; }
    if (document.body.contains(c.host)) draw(id);
  }
  updRange();
}

// The overview bar: the whole day's price in small, with a window showing the part on screen. Drag the window to move,
// drag its edges to zoom, tap anywhere on the bar to jump there.
function rangeBar(t, price) {
  const W = 1000, H = 34, ps = price.filter(v => v !== null && v !== undefined);
  let d = "";
  if (ps.length) {
    const lo = Math.min(...ps), hi = Math.max(...ps), r = (hi - lo) || 1;
    t.forEach((tt, i) => { const v = price[i]; if (v !== null && v !== undefined) d += (d ? "L" : "M") + (W * minOf(tt) / SPAN).toFixed(1) + " " + (H - 4 - (H - 8) * (v - lo) / r).toFixed(1); });
  }
  const spark = s("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", class: "rb-spark", "aria-hidden": "true" },
    s("path", { d, fill: "none", stroke: "#8b8fa8", "stroke-width": 1.2, "vector-effect": "non-scaling-stroke" }));
  const win = h("div", { class: "rb-win" }, h("i", { class: "rb-h", "data-e": "l" }), h("i", { class: "rb-h", "data-e": "r" }));
  const labels = h("div", { class: "rb-t" }, ["9:30", "11:00", "12:30", "2:00", "4:00"].map(x => h("span", {}, x)));
  const bar = h("div", { class: "rangebar", id: "rangebar", tabindex: "0", role: "slider", "aria-label": "Part of the day on the charts",
    "aria-valuemin": "0", "aria-valuemax": String(SPAN) }, spark, win);
  let drag = null;
  const mOf = e => { const r = bar.getBoundingClientRect(); return (e.clientX - r.left) / r.width * SPAN; };
  bar.addEventListener("pointerdown", e => {
    stopAnim(); const m = mOf(e), edge = e.target.dataset && e.target.dataset.e;
    if (edge) drag = { edge, m0: m, v0: F.view.slice() };
    else if (m >= F.view[0] && m <= F.view[1]) drag = { edge: "move", m0: m, v0: F.view.slice() };
    else { const w = F.view[1] - F.view[0]; animateView(fit(m - w / 2, w)); return; }
    try { bar.setPointerCapture(e.pointerId); } catch (x) { }
    e.preventDefault();
  });
  bar.addEventListener("pointermove", e => {
    if (!drag) return;
    const dm = mOf(e) - drag.m0, [a, b] = drag.v0;
    if (drag.edge === "move") F.view = [a + dm, b + dm];
    else if (drag.edge === "l") F.view = [Math.min(b - 10, a + dm), b];
    else F.view = [a, Math.max(a + 10, b + dm)];
    clampView(); drawAll();
  });
  const end = () => { drag = null; };
  bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  bar.addEventListener("keydown", e => {
    const w = F.view[1] - F.view[0];
    const go = { ArrowLeft: () => animateView(fit(F.view[0] - w * 0.25, w)), ArrowRight: () => animateView(fit(F.view[0] + w * 0.25, w)),
      "+": () => zoomTo(1 / 1.6, 0.5), "=": () => zoomTo(1 / 1.6, 0.5), "-": () => zoomTo(1.6, 0.5), Home: () => animateView([0, SPAN]) }[e.key];
    if (go) { e.preventDefault(); go(); }
  });
  return h("div", { class: "rbwrap" }, bar, labels);
}
function updRange() {
  const bar = document.getElementById("rangebar"); if (!bar) return;
  const w = bar.querySelector(".rb-win"), [a, b] = F.view;
  w.style.left = (100 * a / SPAN) + "%"; w.style.width = (100 * (b - a) / SPAN) + "%";
  bar.classList.toggle("full", b - a >= SPAN - 0.5);
  bar.setAttribute("aria-valuetext", `${hm(a)} to ${hm(b)} ET`);
}

// Candles: each minute's open/high/low/close (from the saved bars; on days saved before bars were kept, built from the
// one-minute closes), grouped so each candle is at least ~7 px wide (Auto), or at a fixed 1 / 5 / 15 minutes.
function candleSize(a, b, pw) {
  if (F.tf !== "auto") return +F.tf;
  const per = pw / (b - a), min = pw < 420 ? 5 : 7;
  return [1, 2, 3, 5, 10, 15, 30].find(k => k * per >= min) || 30;
}
function buckets(o, bk) {
  const memo = o._bk || (o._bk = {});                 // the same day and size: worked out once
  return memo[bk] || (memo[bk] = bucketsNow(o, bk));
}
function bucketsNow(o, bk) {
  const out = [], by = new Map();
  let prev = null;
  o.t.forEach((t, i) => {
    const c = o.closes[i]; let bar = o.ohlc && o.ohlc[t];
    if (!bar) { if (c === null || c === undefined) return; const op = prev === null ? c : prev; bar = [op, Math.max(op, c), Math.min(op, c), c]; }
    prev = bar[3];
    const m = minOf(t), m0 = Math.floor(m / bk) * bk;
    if (m >= SPAN) return;                              // 16:00 is the close itself, not a minute of trading
    let k = by.get(m0);
    if (!k) { k = { m0, bk, t: tOf(m0), o: bar[0], h: bar[1], l: bar[2], c: bar[3], i }; by.set(m0, k); out.push(k); }
    else { k.h = Math.max(k.h, bar[1]); k.l = Math.min(k.l, bar[2]); k.c = bar[3]; k.i = i; }
  });
  return out;
}
function draw(id) {
  const { host, o } = CH[id];
  const W = CH[id].w || (CH[id].w = Math.max(280, host.clientWidth || 900)), narrow = W < 520;   // measured once, not every frame
  // Price charts get a thin GEX column (by strike) right of the candles. Dark pool levels are lines across the chart.
  const gOn = !!(o.gex && F.gex !== "off" && gexSnap(o.gex));
  const DPL = o.dp && dpOn("levels") ? dpTop(o.dp, narrow ? 3 : 4) : [];
  const GW = gOn ? (narrow ? 40 : 78) : 0, DW = 0, LA = narrow ? 46 : 62;
  const RT = o.levels ? (narrow ? 74 : 104) : o.price ? (narrow ? 48 : 58) : 10;
  const H = narrow ? o.hPhone || Math.round((o.height || 260) * 0.8) : (o.height || 260), L = LA + DW, R = RT + GW,
    T = o.bandTop ? 26 + o.bandTop : 10, B = 22 + (o.bandBot || 0);       // bands: room above / below the plot (Flow Story callouts)
  const LVL = o.levels ? o.levels.filter(l => l.kind === "wall" ? F.walls !== "off" : F.lvls !== "off") : null;
  const VB = o.bars ? (narrow ? 26 : 34) : 0, ph = H - T - B - VB, pw = W - L - R;
  CH[id].L = L; CH[id].pw = pw;
  const [a, b] = F.view;
  const vis = o.t.map((t, i) => i).filter(i => { const m = minOf(o.t[i]); return m >= a - 1 && m <= b + 1; });
  const bk = o.candles ? candleSize(a, b, pw) : 0;
  const cs = o.candles ? buckets(o, bk).filter(c => c.m0 + c.bk >= a && c.m0 <= b) : null;
  let vals = cs ? cs.flatMap(c => [c.h, c.l]) : o.series.flatMap(x => vis.map(i => x.vals[i])).filter(v => v !== null && v !== undefined);
  if (LVL && LVL.length && vals.length) {           // keep the levels near the price on screen, and the nearest above/below
    const vlo = Math.min(...vals), vhi = Math.max(...vals), r = Math.max(vhi - vlo, vhi * 0.0015), cur = cs && cs.length ? cs[cs.length - 1].c : vals[vals.length - 1];
    const ab = LVL.filter(l => l.p > cur).pop(), be = LVL.find(l => l.p < cur);
    vals = vals.concat(LVL.filter(l => l.p >= vlo - r * 0.35 && l.p <= vhi + r * 0.35 || l === ab || l === be).map(l => l.p));
  }
  if (DPL.length && vals.length) {                   // dark pool levels near the candles are kept on screen too
    const vlo = Math.min(...vals), vhi = Math.max(...vals), r = Math.max(vhi - vlo, vhi * 0.0015);
    vals = vals.concat(DPL.filter(l => l.k >= vlo - r * 0.35 && l.k <= vhi + r * 0.35).map(l => l.k));
  }
  const fmt = o.fmt || (v => short(v, o.money));
  if (!o.series.length || !vals.length) { CH[id].ctx = null; host.replaceChildren(h("div", { class: "empty" }, o.series.length ? "Nothing in this part of the day. Tap Reset." : o.empty || "No data for this view.")); return; }
  const full = b - a >= SPAN - 0.5;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!o.plain && (full || (lo <= 0 && hi >= 0) || Math.min(Math.abs(lo), Math.abs(hi)) < (hi - lo) * 0.5)) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1; lo -= pad; hi += pad;
  const ymh = F.ym[id + "|" + F.ticker]; if (ymh) ({ lo, hi } = ymh);            // the price scale was moved or stretched by hand
  const x = m => L + pw * (m - a) / (b - a), y = v => T + ph * (hi - v) / (hi - lo);
  const clip = "clip-" + id;
  const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.label, class: "fchart" },
    s("defs", {}, s("clipPath", { id: clip }, s("rect", { x: L, y: T - 2, width: pw, height: ph + VB + 4 }))));
  for (const v of ticks(lo, hi, narrow ? 3 : 4)) {
    svg.append(s("line", { x1: L, x2: L + pw, y1: y(v), y2: y(v), stroke: v === 0 && !o.plain ? "#474a60" : o.candles ? "#0d0d0d" : C_GRID, "stroke-width": 1 }),
      s("text", { x: LA - 6, y: y(v) + 4, "text-anchor": "end", class: "fax" }, o.fmt ? num(v, v > 2000 ? 0 : 1) : short(v, o.money)));
  }
  const st = tstep((b - a) * (narrow ? 1.8 : 1));
  for (let m = Math.ceil((a + 0.01) / st) * st; m <= b; m += st) {
    const px = x(m);
    if (!o.candles) svg.append(s("line", { x1: px, x2: px, y1: T, y2: T + ph, stroke: C_GRID, "stroke-width": 1 }));   // price charts: no vertical grid
    if (px > L + pw - 20 && (narrow || px - x(m - st) < 70)) continue;   // a label squeezed against the right edge would sit on the one before it
    svg.append(s("text", { x: px, y: T + ph + VB + 16, "text-anchor": px > L + pw - 20 ? "end" : "middle", class: "fax" }, hm(m)));
  }
  const g = s("g", { "clip-path": `url(#${clip})` });
  if (o.bars) {
    const mx = Math.max(1, ...vis.map(i => o.bars[i])), bw = Math.max(1, pw / (b - a) - 0.6);
    for (const i of vis) { const bh = VB * 0.9 * o.bars[i] / mx; g.append(s("rect", { x: x(minOf(o.t[i])) - bw / 2, y: T + ph + VB - bh, width: bw, height: bh, fill: "#303348", rx: 1 })); }
  }
  if (o.price) {
    const ps = vis.map(i => o.price[i]).filter(v => v !== null && v !== undefined);
    if (ps.length) {
      const plo = Math.min(...ps), phi = Math.max(...ps), pr = (phi - plo) || 1, py = v => T + ph * (phi + pr * 0.05 - v) / (pr * 1.1);
      let d = ""; for (const i of vis) { const v = o.price[i]; if (v !== null && v !== undefined) d += (d ? "L" : "M") + x(minOf(o.t[i])).toFixed(1) + " " + py(v).toFixed(1); }
      g.append(s("path", { d, fill: "none", stroke: C_PRICE, "stroke-width": 1 }));
      for (const v of [plo, phi]) svg.append(s("text", { x: L + pw + 5, y: py(v) + 4, class: "fax" }, num(v, v > 2000 ? 0 : 2)));
    }
  }
  const tags = [];                                   // right-hand labels, laid out together below so none overlap
  if (o.gex && F.gmap !== "off") {                   // GEX nodes behind everything else, the king tagged on the right
    gexMap(o.gex, g, x, y, a, b, lo, hi, cs, bk);
    const kg = heaviest(o.gex)[0];
    if (kg && y(kg.k) >= T && y(kg.k) <= T + ph) tags.push({ y: y(kg.k), at: y(kg.k), rank: 0.2, c: C_KING, pill: true, text: `★ ${narrow && kg.k >= 1000 ? Math.round(kg.k) : num(kg.k, kg.k % 1 ? 1 : 0)}` });
  }
  if (o.levels) {                                    // level lines first, so the price line sits on top
    for (const l of LVL.filter(l => l.kind !== "wall")) {
      const ly = y(l.p); if (ly < T - 1 || ly > T + ph + 1) continue;
      const st = LV[l.kind] || LV.round;
      g.append(s("line", { x1: L, x2: L + pw, y1: ly, y2: ly, stroke: st.c, "stroke-width": 1, "stroke-dasharray": st.dash,
        opacity: { round: 0.16, today: 0.3, yesterday: 0.26, yours: 0.7 }[l.kind] || 0.3 }));
      if (l.kind === "round" || (narrow && l.kind !== "yours")) continue;   // phones: only your own levels get a name (the key explains the rest)
      let name = l.kind === "yours" ? l.name : (LVSHORT[l.name] || l.name);
      if (name.length > (narrow ? 8 : 9)) name = name.slice(0, narrow ? 7 : 8) + "…";
      tags.push({ y: ly, at: ly, rank: l.kind === "yours" ? 1 : l.kind === "yesterday" ? 2 : 3, c: st.c, text: narrow ? name : `${name} ${num(l.p, l.p > 2000 ? 0 : 2)}` });
    }
    for (const w of F.walls === "off" ? [] : o.walls || []) {   // walls move through the day: flat pieces (no jump lines), a dot where
      const st = wallStyle(w); let d = "", lastY = null; const moves = [];   // a new strike takes over
      for (let i = 0; i < w.t.length; i++) {
        if (w.v[i] === null || w.v[i] === undefined) continue;
        const x0 = x(minOf(w.t[i])), x1 = i + 1 < w.t.length ? x(minOf(w.t[i + 1])) : x(Math.max(minOf(w.t[i]), minOf(o.t[o.t.length - 1])));
        const wy = y(w.v[i]), jump = i + 1 < w.t.length && w.v[i + 1] !== w.v[i];
        d += "M" + x0.toFixed(1) + " " + wy.toFixed(1) + "L" + (jump ? x1 - 3 : x1).toFixed(1) + " " + wy.toFixed(1); lastY = wy;
        if (i > 0 && w.v[i - 1] !== null && w.v[i - 1] !== undefined && w.v[i - 1] !== w.v[i]) moves.push([x0, wy]);
      }
      if (!d) continue;
      g.append(s("path", { d, fill: "none", stroke: st.c, "stroke-width": 1, "stroke-linecap": "round", "stroke-dasharray": st.dash, opacity: w.scope === "all" ? 0.4 : 0.7 }));
      if (lastY === null) continue;
      const lv = w.v.filter(v => v !== null).pop();
      const off = lastY < T - 1 ? "↑ " : lastY > T + ph + 1 ? "↓ " : "";     // off the chart: say so at the edge
      const val = narrow ? (lv >= 1000 ? String(Math.round(lv)) : num(lv, lv % 1 ? 1 : 0)) : num(lv, lv % 1 ? 1 : 0);
      const text = `${narrow ? off.trim() : off}${w.side === "call" ? "CW" : "PW"} ${val}`, same = tags.find(t => t.pill && t.text === text);
      if (same) { same.dash = false; continue; }                       // 0DTE and all expirations on one strike: one tag
      tags.push({ y: Math.min(T + ph, Math.max(T, lastY)), at: Math.min(T + ph, Math.max(T, lastY)), rank: 0, c: st.c, pill: true, dash: w.scope === "all", text });
    }
  }
  const gx = gOn ? gexBars(o.gex, svg, y, L + pw + 3, GW - 7, T, ph, lo, hi, narrow, T + ph + VB + 16) : null;
  DPL.forEach((l, i) => {                            // dark pool levels: purple lines across the chart, the biggest strongest
    const ly = y(l.k); if (ly < T - 1 || ly > T + ph + 1) return;
    g.append(s("line", { x1: L, x2: L + pw, y1: ly, y2: ly, stroke: C_DP, "stroke-width": 1, opacity: i ? 0.35 : 0.6 },
      s("title", {}, `Dark pool level ${num(l.k, l.k % 1 ? 1 : 0)}: ${short(l.n, "plain")} ${o.dp.src} shares so far`)));
    const val = l.k >= 1000 ? (narrow ? String(Math.round(l.k)) : num(l.k, 0)) : num(l.k, l.k % 1 ? 1 : 0);
    tags.push({ y: ly, at: ly, rank: 0.5, c: C_DP, pill: true, text: `DP ${val}` });
  });
  if (cs) {                                          // the candles, then the last price across the chart
    const slot = pw * bk / (b - a), bw = Math.max(1, Math.min(14, slot * 0.72));
    for (const c of cs) {
      const cx = x(c.m0 + bk / 2), col = c.c >= c.o ? C_UP : C_DOWN, yt = y(Math.max(c.o, c.c)), yb = y(Math.min(c.o, c.c));
      g.append(s("line", { x1: cx, x2: cx, y1: y(c.h), y2: y(c.l), stroke: col, "stroke-width": 1 }),
        s("rect", { x: cx - bw / 2, y: yt, width: bw, height: Math.max(1, yb - yt), fill: col, rx: bw > 4 ? 1 : 0 }));
    }
    const all = buckets(o, bk), lc = cs.length ? all[all.length - 1] : null;
    if (lc) {
      const ly = y(lc.c), col = lc.c >= lc.o ? C_UP : C_DOWN;
      if (ly >= T && ly <= T + ph) {
        g.append(s("line", { x1: L, x2: L + pw, y1: ly, y2: ly, stroke: col, "stroke-width": 1, "stroke-dasharray": "1 3", opacity: 0.9 }));
        tags.push({ y: ly, at: ly, rank: -1, c: col, pill: true, solid: true, text: num(lc.c, 2) });
      }
    }
  }
  const dpk = o.dp ? dpPrints(o.dp, g, x, y, a, b, lo, hi, cs ? bk : 1) : null;
  for (const se of cs ? [] : o.series) {
    let d = ""; for (const i of vis) { const v = se.vals[i]; if (v !== null && v !== undefined) d += (d ? "L" : "M") + x(minOf(o.t[i])).toFixed(1) + " " + y(v).toFixed(1); }
    if (d) g.append(s("path", { d, fill: "none", stroke: se.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-dasharray": se.dash ? "6 4" : null }));
  }
  svg.append(g);
  if (tags.length) placeTags(svg, tags, L + pw + GW, T, T + ph, narrow);
  const kids = [svg];
  if (ymh) {                                         // the price scale was moved by hand: a button back to automatic
    const btn = h("button", { class: "yauto", title: "Fit the price scale to the candles again", onclick: e => { e.stopPropagation(); delete F.ym[id + "|" + F.ticker]; drawAll(); } }, "Auto scale");
    btn.addEventListener("pointerdown", e => e.stopPropagation());
    btn.style.left = (L + pw - 92) + "px"; btn.style.top = (T + 6) + "px"; kids.push(btn);
  }
  if (o.after) o.after({ svg, kids, x, y, L, pw, T, ph, W, H, a, b, narrow, cs, bk });
  const hov = s("g", { class: "hov" }), box = h("div", { style: "display:contents" });
  svg.append(hov); kids.push(box);
  CH[id].ctx = { hov, box, x, y, L, pw, T, ph, R: RT, GW, W, VB, lo, hi, cs, bk, vis, gx, dpk, fmt };
  host.replaceChildren(...kids);
  drawHover(id);
}

// The crosshair, the readout line and the tooltip: redrawn on every mouse move without rebuilding the chart under them.
function drawHover(id) {
  const c = CH[id]; if (!c || !c.ctx) return;
  const { o } = c, { hov, box, x, y, L, pw, T, ph, R, GW, W, VB, lo, hi, cs, bk, vis, gx, dpk, fmt } = c.ctx;
  const svg = hov, kids = [];
  hov.replaceChildren();
  if (cs) {
    const hv = F.hover ? cs.find(c => F.hover.m >= c.m0 && F.hover.m < c.m0 + c.bk) || null : null;
    const k = hv || cs[cs.length - 1];
    if (hv) {
      const cx = x(hv.m0 + bk / 2);
      svg.append(s("line", { x1: cx, x2: cx, y1: T, y2: T + ph, stroke: "#8b8fa8", "stroke-width": 1, "stroke-dasharray": "4 4", opacity: 0.7 }));
      const tl = hv.bk > 1 ? t12r(hv.t, tOf(Math.min(SPAN, hv.m0 + hv.bk))) : t12(hv.t), tw = tl.length * 6.4 + 12;
      svg.append(s("rect", { x: Math.min(L + pw - tw, Math.max(L, cx - tw / 2)), y: T + ph + 3, width: tw, height: 16, rx: 4, fill: "#2b2d3d" }),
        s("text", { x: Math.min(L + pw - tw, Math.max(L, cx - tw / 2)) + tw / 2, y: T + ph + 15, "text-anchor": "middle", class: "ftag", fill: "#e6e9f5" }, tl));
    }
    if (F.hover && F.hover.id === id && F.hover.py !== undefined && F.hover.py >= T && F.hover.py <= T + ph) {
      const py = F.hover.py, pv = hi - (py - T) / ph * (hi - lo);
      svg.append(s("line", { x1: L, x2: L + pw, y1: py, y2: py, stroke: "#8b8fa8", "stroke-width": 1, "stroke-dasharray": "4 4", opacity: 0.7 }),
        s("rect", { x: L + pw + GW + 2, y: py - 8, width: R - 4, height: 16, rx: 4, fill: "#2b2d3d" }),
        s("text", { x: L + pw + GW + 8, y: py + 4, class: "ftag", fill: "#e6e9f5" }, num(pv, 2)));
    }
    if (k) {
      const ch = k.c - k.o, col = ch >= 0 ? C_UP : C_DOWN;
      const wl = (o.walls || []).map(w => { let v = null; w.t.forEach((tt, j) => { if (tt <= o.t[k.i] && w.v[j] !== null && w.v[j] !== undefined) v = w.v[j]; });
        return v === null ? null : `${w.scope === "all" ? "all " : ""}${w.side === "call" ? "CW" : "PW"} ${num(v, v % 1 ? 1 : 0)}`; }).filter(Boolean);
      kids.push(h("div", { class: "fohlc mono" },
        h("span", { class: "dim" }, `${t12(k.t)}${k.bk > 1 ? ` · ${k.bk}m` : ""}`),
        ...[["O", k.o], ["H", k.h], ["L", k.l], ["C", k.c]].map(([n, v]) => h("span", n === "C" ? {} : { class: "fo" }, h("b", {}, n), h("em", { style: `color:${col}` }, num(v, 2)))),
        h("em", { style: `color:${col}` }, `${ch >= 0 ? "+" : "−"}${num(Math.abs(ch), 2)}`),
        wl.length ? h("span", { class: "dim fwalls" }, wl.join(" · ")) : null,
        gx && F.hover && F.hover.id === id && F.hover.py !== undefined ? gexAt(gx, hi - (F.hover.py - T) / ph * (hi - lo)) : null,
        dpk ? dpIn(dpk, k) : null));     // (on phones the walls and prints part of this line is hidden)
    }
  }
  if (F.hover && !cs) {
    let i = null;
    for (const k of vis) if (minOf(o.t[k]) <= F.hover.m) i = k;
    if (i === null && vis.length) i = vis[0];
    if (i !== null) {
      const cx = x(minOf(o.t[i]));
      svg.append(s("line", { x1: cx, x2: cx, y1: T, y2: T + ph + VB, stroke: "#646880", "stroke-width": 1, "stroke-dasharray": "3 3" }));
      for (const se of o.series) if (se.vals[i] !== null && se.vals[i] !== undefined) svg.append(s("circle", { cx, cy: y(se.vals[i]), r: 3.5, fill: se.color, stroke: "#131522", "stroke-width": 2 }));
      if (F.hover.id === id) {
        const tw = 190, left = cx + 14 + tw > W ? Math.max(0, cx - tw - 14) : cx + 14;
        kids.push(h("div", { class: "ftip", style: `left:${left}px;top:${T + 6}px` },
          h("div", { class: "mono", style: "color:var(--muted)" }, o.t[i] + " ET"),
          ...o.series.map(se => h("div", {}, h("i", { class: "lg " + (se.dash ? "lg-dash" : "lg-line"), style: `--c:${se.color}` }), `${se.name}: ${fmt(se.vals[i])}`)),
          o.price ? h("div", {}, `Price: ${o.price[i] === null ? "n/a" : num(o.price[i], 2)}`) : null,
          o.bars ? h("div", {}, `Volume that minute: ${Math.round(o.bars[i]).toLocaleString("en-US")}`) : null,
          ...(o.walls || []).map(w => { let v = null; w.t.forEach((tt, k) => { if (tt <= o.t[i] && w.v[k] !== null && w.v[k] !== undefined) v = w.v[k]; });
            return v === null ? null : h("div", {}, h("i", { class: "lg " + (w.scope === "all" ? "lg-dash" : "lg-line"), style: `--c:${wallStyle(w).c}` }),
              `${w.scope === "all" ? "All-exp" : "0DTE"} ${w.side} wall: ${num(v, v % 1 ? 1 : 0)}`); })));
      }
    }
  }
  box.replaceChildren(...kids);
}

// GEX bars: gamma exposure by strike (Unusual Whales, every 5 minutes) as bars from the right edge of the price chart,
// calls (blue) then puts (red) stacked, so the big strikes stand out next to the candles. The three biggest in view are
// brighter and labelled ("nodes"). Replay: the snapshot as it stood at the replay time. Facts, not targets.
const GEXC = { oi: [1, 2], vol: [3, 4] };
const gmoney = v => { const a = Math.abs(v); return "$" + (a >= 1e9 ? (a / 1e9).toFixed(1) + "B" : a >= 1e6 ? Math.round(a / 1e6) + "M" : a >= 1e3 ? Math.round(a / 1e3) + "K" : Math.round(a)); };
// Where the GEX comes from (Options > GEX from): Unusual Whales' 5-minute open interest or volume snapshots, or our
// own volume GEX from the 0DTE trade tape, every minute: plain volume, or directional (the dealers' side, signed).
const hasTape = gex => Object.keys((gex || {}).tape || {}).length > 0;
// Auto uses the tape only when its newest snapshot has strikes and is not over 10 minutes behind Unusual Whales' (live:
// a tape that is behind or empty would leave the chart with no nodes); otherwise Unusual Whales' 5-minute volume GEX.
function tapeOK(gex) {
  const t = (gex || {}).tape || {}, ks = Object.keys(t).sort(), last = ks[ks.length - 1];
  if (!last || !((t[last] || {}).s || []).length) return false;
  const uw = Object.keys((gex || {})[gscope()] || {}).sort().pop();
  return !uw || minOf(last) >= minOf(uw) - 10;
}
const GB = gex => F.gexb === "auto" ? (tapeOK(gex) ? "tape" : "vol") : (F.gexb === "tape" || F.gexb === "dir") && !hasTape(gex) ? "vol" : F.gexb;
const tapeOn = gex => GB(gex) === "tape" || GB(gex) === "dir";
const gsnaps = gex => tapeOn(gex) ? gex.tape : (gex || {})[gscope()] || {};
function grows(s, b) {                                 // a snapshot's rows as {k, c (blue), p (red)} sizes
  if (b === "dir") return s.map(r => { const n = (r[3] || 0) + (r[4] || 0); return { k: r[0], c: Math.max(n, 0), p: Math.max(-n, 0) }; });
  const [ci, pi] = b === "tape" ? [1, 2] : GEXC[b] || GEXC.oi;
  return s.map(r => ({ k: r[0], c: Math.abs(r[ci] || 0), p: Math.abs(r[pi] || 0) }));
}
const gname = gex => ({ dir: "directional", tape: "volume, 1 min", vol: "volume", oi: "open interest" })[GB(gex)];
function gexSnap(gex) {
  if (F.gex === "off") return null;
  const sn = gsnaps(gex), cutT = F.cut === null || F.cut === undefined ? "99:99" : tOf(F.cut);
  const k = Object.keys(sn).filter(t => t <= cutT).sort().pop();
  return k ? { at: k, ...sn[k] } : null;
}
// GEX by strike as a table beside the chart (desktop) or under it (phones): put, call and net at each strike near the
// price, the price row in the middle, the king node and the walls marked. The same snapshot as the GEX bars.
function gexMatrix(tk, price) {
  const gex = tk.gex; if (!gex || F.gex === "off" && F.gmap === "off") return null;
  const keep = F.gex; if (F.gex === "off") F.gex = gscope();
  const sn = gexSnap(gex); F.gex = keep;
  if (!sn || !sn.s || !sn.s.length || !price) return null;
  const rows = grows(sn.s, GB(gex)).filter(r => r.c + r.p > 0).sort((p, q) => q.k - p.k);
  if (!rows.length) return null;
  const near = rows.filter(r => Math.abs(r.k - price) / price <= 0.009);
  const list = near.length >= 8 ? near : [...rows].sort((p, q) => Math.abs(p.k - price) - Math.abs(q.k - price)).slice(0, 24).sort((p, q) => q.k - p.k);
  const mx = Math.max(...list.map(r => Math.max(r.c, r.p, Math.abs(r.c - r.p)))) || 1;
  const king = (heaviest(gex)[0] || {}).k, walls = ((tk.levels || {}).walls || []).map(w => [w.side, w.v.filter(x => x !== null).pop()]);
  const wallOf = k => (walls.find(([, v]) => v === k) || [])[0];
  const cell = (v, c) => h("td", { class: "mono" }, h("span", {}, v ? (v < 0 ? "−" : "") + gmoney(v) : "–"),
    h("i", { class: "mbar", style: `width:${Math.round(100 * Math.abs(v) / mx)}%;background:${c}` }));
  const body = [];
  let spotDone = false;
  for (const r of list) {
    if (!spotDone && r.k < price) { spotDone = true; body.push(h("tr", { class: "spot" }, h("td", { colspan: 4 }, h("span", { class: "mono" }, `${F.ticker} ${num(price, 2)}`)))); }
    const w = wallOf(r.k), net = r.c - r.p;
    body.push(h("tr", { class: (r.k === king ? "king " : "") + (w ? w + "w" : "") },
      h("td", { class: "mono sk" }, (r.k === king ? "★ " : "") + num(r.k, r.k % 1 ? 1 : 0)),
      cell(-r.p, C_PUTS), cell(r.c, C_CALLS), cell(net, net >= 0 ? C_CALLS : C_PUTS)));
  }
  if (!spotDone) body.push(h("tr", { class: "spot" }, h("td", { colspan: 4 }, h("span", { class: "mono" }, `${F.ticker} ${num(price, 2)}`))));
  const box = h("aside", { class: "matrix", "aria-label": "GEX by strike" },
    h("div", { class: "mhead" }, h("b", {}, "GEX by strike"), h("span", { class: "k" }, `${gname(gex)} · ${sn.at} ET`)),
    h("div", { class: "mscroll" }, h("table", { class: "mtable" },
      h("thead", {}, h("tr", {}, h("th", {}, "Strike"), h("th", {}, "Put"), h("th", {}, "Call"), h("th", {}, "Net"))),
      h("tbody", {}, body))));
  requestAnimationFrame(() => { const sp = box.querySelector("tr.spot"), sc = box.querySelector(".mscroll");
    if (sp && sc) sc.scrollTop = Math.max(0, sp.offsetTop - sc.clientHeight / 2); });
  return box;
}
// A side column: bars by price (one per strike or price step), the biggest two with their value. x0: the edge next to
// the candles; len: room for the longest bar (negative = grows to the left).
function column(svg, cls, rows, y, x0, len, T, ph, lo, hi, step, label, capY, fmtv) {
  const gg = s("g", { class: cls }), dir = Math.sign(len), room = Math.abs(len);
  const left = dir > 0 ? x0 : x0 - room;
  gg.append(s("rect", { x: left - 2, y: T, width: room + 4, height: ph, rx: 5, fill: "#ffffff", opacity: 0.018 }),
    s("text", { x: left + room / 2, y: capY, "text-anchor": "middle", class: "fax colcap" }, label));
  const vis = rows.filter(r => r.k >= lo && r.k <= hi);
  if (!vis.length) { svg.append(gg); return; }
  const mx = Math.max(...rows.map(r => r.tot)), bh = Math.max(1.2, Math.min(9, Math.abs(y(0) - y(step)) * 0.72));
  const top = [];                                      // the two biggest, unless the second sits right next to the first
  for (const r of [...vis].sort((a, b) => b.tot - a.tot)) { if (top.length >= 2) break; if (!top.some(t => Math.abs(y(t.k) - y(r.k)) < 14)) top.push(r); }
  for (const r of vis) {
    const yy = y(r.k), big = top.includes(r);
    let at = x0;
    for (const [v, col] of r.parts) {
      const w = room * v / mx; if (w < 0.4) continue;
      gg.append(s("rect", { x: dir > 0 ? at : at - w, y: yy - bh / 2, width: w, height: bh, fill: col, opacity: big ? 0.9 : 0.42, rx: Math.min(1.5, bh / 3) }));
      at += dir * w;
    }
    if (big && room > 50) gg.append(s("text", { x: dir > 0 ? x0 + room : x0 - room, y: yy - bh / 2 - 2, "text-anchor": dir > 0 ? "end" : "start", class: "fax collbl" }, fmtv(r.tot)));
  }
  svg.append(gg);
}
function gexBars(gex, svg, y, x0, len, T, ph, lo, hi, narrow, capY) {
  const sn = gexSnap(gex); if (!sn || !sn.s || !sn.s.length) return null;
  const rows = grows(sn.s, GB(gex)).filter(r => r.c + r.p > 0);
  if (!rows.length) return null;
  const ks = rows.map(r => r.k).sort((a, b) => a - b), steps = ks.slice(1).map((k, i) => k - ks[i]).filter(d => d > 0);
  const step = steps.length ? Math.min(...steps) : 1;
  column(svg, "gexbars", rows.map(r => ({ k: r.k, tot: r.c + r.p, parts: [[r.c, C_CALLS], [r.p, C_PUTS]] })), y, x0, len, T, ph, lo, hi, step,
    narrow ? "GEX" : tapeOn(gex) ? (GB(gex) === "dir" ? "GEX dir" : "GEX vol") : `GEX ${GB(gex) === "vol" ? "vol" : F.gex === "all" ? "all" : "0DTE"}`, capY, gmoney);
  return { rows, at: sn.at, step };
}
// The GEX node map, made from VOLUME by default (the owner's pick, 2026-12-13, after Slayer's nodes): at each 5-minute
// snapshot the net gamma per strike (calls - puts; blue +, red -). The KING node is the strike with the biggest net
// size; besides it only the next biggest strikes at least NODE_MIN of the king's size are shown, NODE_TOP in all. So
// a king of $1M with strikes of $750K, $500K and many of $200K shows the king, $750K and $500K only.
// Facts about where the gamma sits, not targets. Only snapshots up to the replay time; worked out once per setting.
// Top 3 and Top 7-10 keep strikes 25%+ of the king; Top 4-6 go down to 10% (the owner's picks, 2026-12-13 and -18).
const NODE_MIN = 0.25, NODE_TOP = () => Math.min(10, Math.max(3, F.ntop || 3));   // how many: the owner picks 3-10
const nodeMin = () => NODE_TOP() >= 4 && NODE_TOP() <= 6 ? 0.1 : NODE_MIN;
const gscope = () => F.gex === "off" ? F.gexs || "zero" : F.gex;
const nets = (s, b) => grows(s, b).map(r => ({ k: r.k, v: r.c - r.p })).filter(r => r.v);
function topNodes(s, b) {                               // [{k, v}] king first, then up to two more of 25%+ its size
  const all = nets(s, b).sort((p, q) => Math.abs(q.v) - Math.abs(p.v));
  return all.length ? all.slice(0, NODE_TOP()).filter(r => Math.abs(r.v) >= nodeMin() * Math.abs(all[0].v)) : [];
}
function gexCells(gex) {
  const b = GB(gex), sc = tapeOn(gex) ? "tape" : gscope(), cut = F.cut === null || F.cut === undefined ? "99:99" : tOf(F.cut), key = `${sc}|${b}|${cut}|${NODE_TOP()}`;
  gex._cells = gex._cells || {};
  if (gex._cells[key]) return gex._cells[key];
  const sn = gsnaps(gex), ks = Object.keys(sn).filter(k => k <= cut).sort();
  let mx = 0, step = Infinity;
  const snaps = ks.map(k => {
    const kk = (sn[k].s || []).map(r => r[0]).sort((p, q) => p - q);
    for (let i = 1; i < kk.length; i++) if (kk[i] > kk[i - 1]) step = Math.min(step, kk[i] - kk[i - 1]);
    const top = topNodes(sn[k].s || [], b);
    if (top.length) mx = Math.max(mx, Math.abs(top[0].v));
    return { m: minOf(k), top, at: k };
  });
  const last = snaps.length ? snaps[snaps.length - 1] : null;
  return (gex._cells[key] = { snaps, mx, step: isFinite(step) ? step : 5, last });
}
// Price charts: one column of dots on each candle's centre, from the newest snapshot by that candle's close (the
// forming candle: the newest there is), so the nodes move with the candles. Candles thinner than 11px: every few
// candles, counted back from the newest, so dots never run together into a solid line.
function gexMap(gex, g, x, y, a, b, lo, hi, cs, bk) {
  const { snaps, mx, step } = gexCells(gex); if (!snaps.length) return;
  let cols;
  if (cs && cs.length) {
    const slot = Math.abs(x(a + bk) - x(a)), every = slot >= 5 ? 1 : Math.ceil(5 / Math.max(slot, 0.1));
    cols = { w: slot * every, at: cs.filter((c, i) => (cs.length - 1 - i) % every === 0).map(c => ({ cx: x(c.m0 + bk / 2), end: c.m0 + bk - 1 })) };
  } else {
    const gap = Math.abs(x(a + 5) - x(a)), every = gap >= 11 ? 5 : 5 * Math.ceil(11 / Math.max(gap, 0.1));
    cols = { w: Math.abs(x(a + every) - x(a)), at: [] };
    for (let m = Math.ceil(a / every) * every; m <= b; m += every) cols.at.push({ cx: x(m), end: m });
  }
  const rowH = Math.abs(y(0) - y(step)), rMax = Math.max(1.4, Math.min(2.8, rowH * 0.3, cols.w * 0.3));
  const ms = snaps.map(s1 => s1.m), gg = s("g", { class: "gexmap" }), glow = s("g", { class: "gexglow" });
  for (const col of cols.at) {
    let j = -1, lo2 = 0, hi2 = ms.length - 1;
    while (lo2 <= hi2) { const mid = (lo2 + hi2) >> 1; if (ms[mid] <= col.end) { j = mid; lo2 = mid + 1; } else hi2 = mid - 1; }
    if (j < 0) continue;
    snaps[j].top.forEach((r, n) => {
      if (r.k < lo || r.k > hi) return;
      const q = Math.sqrt(Math.abs(r.v) / (mx || 1)), rr = Math.max(0.9, rMax * (0.45 + 0.55 * q)), cy = y(r.k).toFixed(1), cx = col.cx.toFixed(1);
      const c = n === 0 ? "#ffffff" : r.v > 0 ? "#a9c6ff" : "#ff9eac";              // light tints; the king glows white
      if (q > 0.45) glow.append(s("circle", { cx, cy, r: (rr * 2.4).toFixed(2), fill: r.v > 0 ? C_CALLS : C_PUTS, "fill-opacity": (0.1 + 0.14 * q).toFixed(2) }));
      gg.append(s("circle", { cx, cy, r: rr.toFixed(2), fill: c, "fill-opacity": (0.35 + 0.65 * q).toFixed(2) }));
    });
  }
  g.append(glow);
  g.append(gg);
}
// The newest snapshot's nodes, for the line above the chart and the king's tag: [{k, v}] or [].
function heaviest(gex) { const c = gexCells(gex); return c.last ? c.last.top.map(r => ({ ...r, at: c.last.at })) : []; }
function gexAt(gx, price) {                            // the crosshair's strike: its call and put gamma
  const r = gx.rows.reduce((b, r) => Math.abs(r.k - price) < Math.abs(b.k - price) ? r : b, gx.rows[0]);
  if (Math.abs(r.k - price) > gx.step) return null;
  return h("span", { class: "dim" }, `GEX ${num(r.k, r.k % 1 ? 1 : 0)}: calls ${gmoney(r.c)} · puts ${gmoney(r.p)} (${gx.at})`);
}

// Dark pool (Unusual Whales, SPY and QQQ; SPX shows SPY's moved onto the SPX scale): big prints as purple dots sized by
// dollars, and shares by price so far as bars from the left edge. Only prints up to the replay time are used.
const C_DP = "#b69cff", C_KING = "#ffd27a";
const dpCut = () => F.cut === null || F.cut === undefined ? "99:99" : tOf(F.cut);
const dpOn = w => F.dp === "both" || F.dp === w;
// The day's biggest dark pool prices so far (shares by price step), at least 3 steps apart; added up once per replay time.
function dpTop(dp, n) {
  const cut = dpCut(), key = cut + "|" + n;
  if (dp._key !== key) {
    const m = new Map(); for (const [t, b, sh] of dp.vol || []) if (t <= cut) m.set(b, (m.get(b) || 0) + sh);
    const top = [];
    for (const [k, sh] of [...m].sort((p, q) => q[1] - p[1])) { if (top.length >= n) break; if (!top.some(x => Math.abs(x.k - k) < 3 * (dp.step || 1))) top.push({ k, n: sh }); }
    dp._key = key; dp._top = top;
  }
  return dp._top;
}
// Big prints: the ones in the same candle at about the same price are one dot (size = dollars), set on the candle.
function dpPrints(dp, g, x, y, a, b, lo, hi, bk) {
  if (!dpOn("prints") || !dp.big) return null;
  const cut = dpCut(), mn = +F.dpmin || 1e7;
  const list = dp.big.filter(p => p[0].slice(0, 5) <= cut && p[3] >= mn);
  if (!list.length) return [];
  const by = new Map();
  for (const p of list) {
    const m = minOf(p[0].slice(0, 5)), m0 = Math.floor(m / bk) * bk, tick = p[1] * 0.0004, key = m0 + "|" + Math.round(p[1] / tick);
    const d = by.get(key) || { m0, n: 0, sh: 0, usd: 0, pv: 0, first: p[0], own: p[4] };
    d.n++; d.sh += p[2]; d.usd += p[3]; d.pv += p[1] * p[3]; by.set(key, d);
  }
  const dots = [...by.values()], mxd = Math.max(...dots.map(d => d.usd)), gg = s("g", { class: "dpprints" });
  for (const d of dots.sort((p, q) => q.usd - p.usd)) {
    const m = d.m0 + bk / 2, pv = d.pv / d.usd;
    if (m < a - 1 || m > b + 1 || pv < lo || pv > hi) continue;
    const r = 2.5 + 5 * Math.sqrt(d.usd / mxd);
    gg.append(s("circle", { cx: x(m), cy: y(pv), r, fill: C_DP, "fill-opacity": 0.16, stroke: C_DP, "stroke-width": 1, "stroke-opacity": 0.85 },
      s("title", {}, `${d.first} ET · ${d.n > 1 ? d.n + " prints, " : ""}${d.sh.toLocaleString("en-US")} ${dp.src}${dp.src !== F.ticker ? ` (≈ ${num(pv, 2)} ${F.ticker})` : ` at ${num(pv, 2)}`} · ${gmoney(d.usd)}`)));
  }
  g.append(gg);
  return list;
}
function dpIn(list, k) {                               // the hovered candle's dark pool prints
  const end = tOf(Math.min(SPAN, k.m0 + k.bk)), got = list.filter(p => p[0] >= k.t && p[0].slice(0, 5) < end);
  if (!got.length) return null;
  return h("span", { class: "fdp", style: `color:${C_DP}` }, `DP ${got.length} print${got.length > 1 ? "s" : ""} ${gmoney(got.reduce((t, p) => t + p[3], 0))}`);
}

// Right-hand labels: walls as small tags (dashed outline = all expirations), other levels as plain text. They are
// spread apart so none overlap, each with a short leader to its line; if there is no room, the least important go.
function placeTags(svg, tags, x0, top, bot, narrow) {
  const gap = 15, room = Math.floor((bot - top + 16) / gap);
  tags.sort((p, q) => p.rank - q.rank);
  const keep = tags.slice(0, Math.max(1, room)).sort((p, q) => p.at - q.at);
  for (let i = 1; i < keep.length; i++) keep[i].y = Math.max(keep[i].y, keep[i - 1].y + gap);
  const over = keep.length ? keep[keep.length - 1].y - (bot + 6) : 0;
  if (over > 0) { keep[keep.length - 1].y -= over; for (let i = keep.length - 2; i >= 0; i--) keep[i].y = Math.min(keep[i].y, keep[i + 1].y - gap); }
  for (const t of keep) {
    const tx = x0 + 9;
    if (t.solid || Math.abs(t.y - t.at) > 2)            // a leader only where a label had to move off its line
      svg.append(s("path", { d: `M${x0} ${t.at.toFixed(1)}L${x0 + 4} ${t.at.toFixed(1)}L${tx - 1} ${t.y.toFixed(1)}`, fill: "none", stroke: t.c, "stroke-width": 1, opacity: 0.45 }));
    if (t.pill && !t.solid) {
      svg.append(s("text", { x: tx + 1, y: t.y + 3.6, class: "ftag ftxt", fill: t.c, opacity: t.dash ? 0.7 : 1 }, t.text));
    } else if (t.pill) {
      const wd = Math.min(t.text.length * (narrow ? 6 : 6.1) + 12, narrow ? 64 : 120);
      svg.append(s("rect", { x: tx, y: t.y - 7.5, width: wd, height: 15, rx: t.solid ? 2 : 3, fill: t.c, "fill-opacity": t.solid ? 1 : 0.16,
        stroke: t.c, "stroke-opacity": 0.6, "stroke-dasharray": t.dash ? "3 2" : null }),
        s("text", { x: tx + 6, y: t.y + 3.6, class: "ftag", fill: t.solid ? "#000" : t.c }, t.text));
    } else svg.append(s("text", { x: tx + 1, y: t.y + 3.6, class: "fax flv" }, t.text));
  }
}

// The read under a chart: what the lines did over the last 10 minutes (15 minutes ago shown for context), in plain words, refreshed with the data.
const wide = () => matchMedia("(min-width:641px)").matches;   // phones get the short version first, details on tap
const CONF = { High: "var(--teal)", Medium: "var(--blue)", Low: "var(--faint)" };
function readBox(title, r) {
  if (!r) return null;
  return h("div", { class: "fread", role: "region", "aria-label": title },
    h("div", { class: "fread-h" }, h("span", { class: "k" }, `${title} · ${r.as_of || "–"} ET`),
      h("span", { class: "pill", style: `color:${CONF[r.confidence] || "var(--muted)"}` }, `${(r.confidence || "low").toUpperCase()} CONFIDENCE`)),
    h("p", { class: "fread-what" }, r.read),
    h("p", { class: "fread-mean" }, r.meaning),
    h("details", { class: "ckey", open: wide() }, h("summary", {}, "The numbers behind this read"),
    r.rows && r.rows.length ? h("div", { class: "scroll" }, h("table", { class: "ftable mono fread-t" },
      h("thead", {}, h("tr", {}, ["", "15m ago", `${r.window || 10}m ago`, "Now", `${r.window || 10}m change`].map(x => h("th", {}, x)))),
      h("tbody", {}, r.rows.map(row => h("tr", {}, row.map(x => h("td", {}, x))))))) : null,
    (r.flags || []).length ? h("ul", { class: "fread-flags" }, r.flags.map(f => h("li", {}, f))) : null,
    h("div", { class: "fread-grid" },
      r.reasons && r.reasons.length ? [h("span", { class: "k" }, "Why"), h("span", {}, r.reasons.join(" · "))] : null,
      r.confirms ? [h("span", { class: "k" }, "Confirms if"), h("span", {}, r.confirms)] : null,
      r.cancels ? [h("span", { class: "k" }, "Cancels if"), h("span", {}, r.cancels)] : null),
    h("div", { class: "fread-note" }, "A description of the flow, refreshed every minute. Not tested yet and not a signal.")));
}

// Under the price chart: where price sits against the levels. Distances only; no level is a target.
function levelBox(lv) {
  if (!lv.list || !lv.list.length || lv.last === null || lv.last === undefined) return null;
  const desc = (l, side) => l ? `${l.kind === "round" ? "Round number" : l.name} ${pfmt(l.p)}, ${pfmt(l.dist)} points ${side}` : `nothing saved ${side}`;
  const rows = []; let placed = false;
  for (const l of lv.list) {
    if (!placed && l.p <= lv.last) { rows.push(h("tr", { class: "flv-now" }, h("td", {}, "Price now"), h("td", {}, pfmt(lv.last)), h("td", {}, ""))); placed = true; }
    if (l.kind === "round" && Math.abs(l.p - lv.last) > (lv.last > 2000 ? 60 : 6)) continue;
    rows.push(h("tr", {}, h("td", {}, h("i", { class: "lg " + lvClass(l), style: `--c:${lvColor(l)}` }), l.kind === "round" ? "Round number" : l.name),
      h("td", {}, pfmt(l.p)), h("td", {}, (l.p >= lv.last ? "+" : "−") + num(Math.abs(l.p - lv.last), 2))));
  }
  if (!placed) rows.push(h("tr", { class: "flv-now" }, h("td", {}, "Price now"), h("td", {}, pfmt(lv.last)), h("td", {}, "")));
  return h("div", { class: "fread", role: "region", "aria-label": "Levels" },
    h("div", { class: "fread-h" }, h("span", { class: "k" }, "Levels")),
    h("p", { class: "fread-what" }, `Price ${pfmt(lv.last)}. Nearest above: ${desc(lv.near.above, "above")}. Nearest below: ${desc(lv.near.below, "below")}.`),
    h("details", {}, h("summary", { style: "cursor:pointer" }, "All levels"),
      h("div", { class: "scroll" }, h("table", { class: "ftable mono fread-t" },
        h("thead", {}, h("tr", {}, ["Level", "Price", "From price"].map(x => h("th", {}, x)))), h("tbody", {}, rows)))),
    h("details", { class: "ckey" }, h("summary", {}, "About walls and levels"),
    lv.walls_src ? h("div", { class: "fread-note" }, `Walls: the strike with the most call (or put) gamma within 3% of price, from open interest unless marked "volume". A wall moves only when another strike has 10% more gamma. Source: ${lv.walls_src}, last at ${lv.walls_at} ET, every 5 minutes. Our backtests found price was not pulled to walls more than chance.`) : null,
    h("div", { class: "fread-note" }, `Facts about price, not targets. Add your own levels in ${lv.file} on the PC, one per line, e.g. "SPX 6850 call wall".`)));
}

function stat(label, value, cls) { return h("div", {}, h("div", { class: "k" }, label), h("div", { class: "fstat mono " + (cls || "") }, value)); }
const last = a => a && a.length ? a[a.length - 1] : null;

function ageBanner(d) {
  if (!d.updated) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  if (d.day !== today) return h("div", { class: "banner" }, `Showing ${d.day}, the last day collected. Nothing has been collected today yet.`);
  const age = (Date.now() - new Date(d.updated).getTime()) / 60000;
  const etNow = new Date().toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" });
  if (age > 2 && etNow >= "09:32" && etNow <= "16:05")
    return h("div", { class: "banner err", role: "alert" }, `Warning: this data is ${Math.round(age)} minutes old. Check that scripts\\flow_read.py --live is still running on the PC.`);
  return null;
}

// One row of switches for what is drawn on the price chart; the finer choices sit behind Options.
function layerBar(tk) {
  const hasG = Object.values(tk.gex || {}).some(sn => Object.keys(sn).length), hasD = !!tk.dp;
  const set = (k, v, key) => { F[k] = v; store(key, v); render(); };
  const chip = (label, on, click, c, cls) => h("button", { class: "chip" + (cls ? " " + cls : ""), "aria-pressed": String(on), onclick: click, title: label },
    h("i", { class: "cdot", style: `background:${c}` }), h("span", { class: "cl" }, label), h("span", { class: "cs" }, label.replace("Dark pool", "DP")));
  const dpSet = w => { const p = w === "prints" ? !dpOn("prints") : dpOn("prints"), l = w === "levels" ? !dpOn("levels") : dpOn("levels");
    set("dp", p && l ? "both" : p ? "prints" : l ? "levels" : "off", "cup.flow.dp2"); };
  const gexScope = F.gex === "off" ? F.gexs || "zero" : F.gex;
  const row = h("div", { class: "layers", role: "group", "aria-label": "Show on the chart" },
    hasG ? chip("GEX map", F.gmap !== "off", () => set("gmap", F.gmap === "off" ? "on" : "off", "cup.flow.gmap"), C_CALLS) : null,
    hasG && F.gmap !== "off" ? h("select", { class: "pick npick", "aria-label": "GEX nodes shown", title: "How many GEX nodes: Top 3 and 7-10 keep strikes 25%+ of the king, Top 4-6 down to 10%",
      onchange: e => { F.ntop = +e.target.value; store("cup.flow.ntop", e.target.value); render(); } },
      [3, 4, 5, 6, 7, 8, 9, 10].map(n => h("option", { value: String(n), selected: n === NODE_TOP() ? "" : null }, `Top ${n}`))) : null,
    hasG ? chip("GEX bars", F.gex !== "off", () => set("gex", F.gex === "off" ? gexScope : "off", "cup.flow.gex"), C_CALLS) : null,
    hasD ? chip("Dark pool prints", dpOn("prints"), () => dpSet("prints"), C_DP) : null,
    hasD ? chip("Dark pool levels", dpOn("levels"), () => dpSet("levels"), C_DP) : null,
    (tk.levels || {}).walls && tk.levels.walls.length ? chip("Walls", F.walls !== "off", () => set("walls", F.walls === "off" ? "on" : "off", "cup.flow.walls"), C_PUTS) : null,
    chip("Levels", F.lvls !== "off", () => set("lvls", F.lvls === "off" ? "on" : "off", "cup.flow.lvls"), LV.today.c),
    hasG || hasD ? h("button", { class: "chip ghost", "aria-expanded": String(!!F.opts), onclick: () => { F.opts = !F.opts; render(); } }, F.opts ? "Options ▴" : "Options ▾") : null);
  const opts = F.opts && (hasG || hasD) ? h("div", { class: "layers opts" },
    hasG ? h("span", { class: "k" }, "GEX") : null,
    hasG ? seg("GEX expirations", [["zero", "0DTE"], ["all", "All exp"]], gexScope, id => { F.gexs = id; store("cup.flow.gexs", id); set("gex", id, "cup.flow.gex"); }) : null,
    hasG ? seg("GEX from", [["auto", "Volume (auto)"], ["oi", "Open interest"], ["vol", "Volume (5 min)"], ...(hasTape(tk.gex) ? [["tape", "Volume (1 min)"], ["dir", "Directional"]] : [])], F.gexb, id => set("gexb", id, "cup.flow.gexb2")) : null,
    hasD ? h("span", { class: "k" }, "Prints") : null,
    hasD ? seg("Smallest print shown", [["2000000", "$2M+"], ["5000000", "$5M+"], ["10000000", "$10M+"], ["25000000", "$25M+"]], String(F.dpmin), id => set("dpmin", id, "cup.flow.dpmin")) : null) : null;
  const hv = F.gmap !== "off" && hasG ? heaviest(tk.gex) : [];      // the nodes now, like Slayer's "Heaviest" line
  const heavy = hv.length ? h("div", { class: "heavy mono" }, h("span", { class: "k" }, `Heaviest · ${hv[0].at}`),
    ...hv.map((r, i) => h("span", {}, i ? null : h("b", { style: `color:${C_KING}` }, "★ "), num(r.k, r.k % 1 ? 1 : 0), " ",
      h("em", { style: `color:${r.v > 0 ? C_CALLS : C_PUTS}` }, (r.v > 0 ? "+" : "−") + gmoney(r.v))))) : null;
  return [row, opts, heavy];
}
// What everything on the chart is, out of the way until asked for.
function chartKey(tk, lv) {
  const sn = F.gex === "off" ? null : gexSnap(tk.gex), dp = tk.dp;
  return h("details", { class: "ckey" }, h("summary", {}, "What's on this chart"),
    h("div", { class: "legend" },
      h("span", {}, h("i", { class: "lg candle", style: `--c:${C_UP}` }), h("i", { class: "lg candle", style: `--c:${C_DOWN}` }),
        Object.keys(tk.ohlc || {}).length ? "Candles" : "Candles (built from 1-minute closes: no bars saved for this day)"),
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${LV.today.c};border-top-width:1px` }), "Today open / high / low"),
      h("span", {}, h("i", { class: "lg lg-dash", style: `--c:${LV.yesterday.c}` }), "Yesterday high / low / close"),
      h("span", {}, h("i", { class: "lg lg-dots", style: "--c:#80849c" }), "Round numbers"),
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${LV.yours.c}` }), "Your levels"),
      (lv.walls || []).length ? h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_CALLS}` }), h("i", { class: "lg lg-line", style: `--c:${C_PUTS}` }), "Call / put wall (solid 0DTE, dashed all expirations)") : null),
    h("ul", { class: "keylist" },
      F.gmap !== "off" && heaviest(tk.gex || {}).length ? h("li", {}, `GEX nodes (dots): from ${gname(tk.gex)}${GB(tk.gex) === "tape" ? " (worked out here every minute from today's 0DTE trades)" : ""}. On each candle, the net gamma per strike as of that candle's close (calls minus puts; blue +, red -); the KING node (white centre, ★ tag on the right) is the biggest, and only up to ${NODE_TOP() - 1} more strikes are shown, each at least ${Math.round(nodeMin() * 100)}% of the king's size. "Heaviest" above the chart lists them now. Whether price turns at them is being tested (backtest_gex_nodes.py, backtest_gex_volume_nodes.py).`) : null,
      sn ? h("li", {}, `GEX column (right): gamma exposure at each strike as of ${sn.at} ET. ${tapeOn(tk.gex) ? (GB(tk.gex) === "dir"
        ? "Directional, worked out here every minute from today's 0DTE trades: the dealers' side, signed (a customer buy = the dealer sold, short gamma). Blue = dealers long gamma at that strike, red = short. This assumes dealers take the other side of every trade."
        : "Volume, worked out here every minute from today's 0DTE trades (contracts traded so far x gamma), calls blue and puts red.")
        : `From ${GB(tk.gex) === "vol" ? "today's volume" : "open interest"}, ${F.gex === "all" ? "all expirations" : "0DTE"}, calls blue and puts red (Unusual Whales, every 5 minutes).`} The two biggest show their size. The map uses the same source. Our earlier research found open-interest GEX the better read of how wide the next hours will be; volume and directional did not beat it.`) : null,
      dp ? h("li", {}, `Dark pool: ${dp.src} trades off the exchanges of $100K or more${dp.src !== F.ticker ? `, moved onto the ${F.ticker} scale with that minute's ${F.ticker} / ${dp.src} price` : ""}. Purple lines (DP): the ${"prices"} with the most dark pool shares so far today (the label shows the shares; the thickest line is the biggest). Dots, when switched on: prints of ${gmoney(+F.dpmin || 1e7)} or more, those in the same candle at about the same price as one dot (size = dollars).${dp.away ? ` ${dp.away.toLocaleString("en-US")} prints priced away from the market at their time (average-price or late reports) are left off.` : ""}`) : null,
      h("li", {}, "Facts about price, not targets. Our tests have not found that price is pulled to walls; whether it reacts at GEX or dark pool levels has not been tested yet.")));
}
function seg(label, options, current, pick) {
  return h("div", { class: "seg", role: "group", "aria-label": label }, options.map(([id, text]) =>
    h("button", { "aria-pressed": String(id === current), onclick: () => pick(id) }, text)));
}

// ---- Past Flow: pick a saved day, and replay it to any time (only what was known by then is shown) ----
const todayET = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
async function loadPast(day) {
  if (!F.days) { const r = await getJSON("/api/flow/days"); F.days = (r.days || []).filter(x => x.day < todayET()); }
  if (!F.days.length) { F.data = { error: "No past days saved yet. Days collected with scripts\\flow_read.py show up here from the next day." }; return render(); }
  const want = day || F.day;
  F.day = F.days.some(x => x.day === want) ? want : F.days[0].day; store("cup.past.d", F.day);
  F.data = { loading: true, day: F.day }; F.cut = null; render();
  const got = await getJSON(`/api/flow?day=${F.day}&past=1`);
  if (got.day === F.day || got.error) { F.data = got; render(); }
}
const tOf = m => { const x = MIN0 + m; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
function levelsAt(lv, t, price, cutT) {
  const pts = t.map((x, i) => price[i]).filter(p => p !== null && p !== undefined);
  if (!lv || !pts.length) return lv;
  const hi = Math.max(...pts), lo = Math.min(...pts), last = pts[pts.length - 1];
  const walls = (lv.walls || []).map(w => { const k = w.t.filter(x => x <= cutT).length; return { ...w, t: w.t.slice(0, k), v: w.v.slice(0, k) }; });
  const list = (lv.list || []).filter(l => l.kind !== "wall")
    .map(l => l.name === "Today's high" ? { ...l, p: hi } : l.name === "Today's low" ? { ...l, p: lo } : l);
  for (const w of walls) { const v = w.v.filter(x => x !== null).pop(); if (v !== undefined) list.push({ p: v, name: w.name, kind: "wall", side: w.side, scope: w.scope, basis: "oi" }); }
  list.sort((a, b) => b.p - a.p);
  const ab = list.filter(l => l.p > last + 0.005), be = list.filter(l => l.p < last - 0.005), near = {};
  if (ab.length) { const a = ab[ab.length - 1]; near.above = { ...a, dist: a.p - last }; }
  if (be.length) { const b = be[0]; near.below = { ...b, dist: last - b.p }; }
  const wt = walls.flatMap(w => w.t).sort().pop();
  return { ...lv, list, walls, last, near, walls_at: wt || lv.walls_at };
}
function cutView(d) {                                // the day as it stood at F.cut (minutes after 09:30)
  if (!d || !d.tickers || F.cut === null) return d;
  const cutT = tOf(F.cut), out = { ...d, tickers: {} };
  for (const [name, tk] of Object.entries(d.tickers)) {
    const o = { ...tk };
    for (const sc of ["zero", "all"]) {
      const v = tk[sc]; if (!v) continue;
      const n = v.t.filter(x => x <= cutT).length, c = { ...v };
      for (const k of Object.keys(v)) if (Array.isArray(v[k]) && v[k].length === v.t.length) c[k] = v[k].slice(0, n);
      const keys = Object.keys(v.reads_at || {}).filter(k => k <= cutT).sort();
      c.reads = keys.length ? v.reads_at[keys[keys.length - 1]] : null;
      o[sc] = c;
    }
    const pv = o.zero && o.zero.t.length ? o.zero : o.all;
    o.levels = levelsAt(tk.levels, pv.t, pv.price, cutT);
    out.tickers[name] = o;
  }
  return out;
}
function dayTickers(list) {                            // "SPY, SPX, QQQ + 5 confluence"
  const conf = ["BLK", "VOO", "VTI", "UUP", "VIX"], main = list.filter(n => !conf.includes(n)), n = list.length - main.length;
  return main.join(", ") + (n ? `${main.length ? " + " : ""}${n} confluence` : "");
}
function setCut(m) { F.cut = m === null || m >= SPAN ? null : Math.max(15, Math.min(SPAN, m)); render(); }
// Phones: a small strip on the right edge to step the replay without scrolling back up to the slider.
function quickReplay() {
  const val = F.cut === null ? SPAN : F.cut;
  const b = (txt, dm, label) => h("button", { onclick: () => setCut(val + dm), "aria-label": label, disabled: (dm > 0 ? val >= SPAN : val <= 15) ? "" : null }, txt);
  return h("div", { class: "qreplay", role: "group", "aria-label": "Step the replay" },
    b("+15", 15, "15 minutes later"), b("+5", 5, "5 minutes later"),
    h("span", { class: "mono" }, F.cut === null ? "end" : t12(tOf(F.cut))),
    b("−5", -5, "5 minutes earlier"), b("−15", -15, "15 minutes earlier"));
}
// Desktop: the same replay controls inside the bar that stays pinned above the charts, so they're always in reach.
function pinnedReplay() {
  const val = F.cut === null ? SPAN : F.cut;
  const lab = h("span", { class: "mono rt" }, F.cut === null ? "Full day" : `${t12(tOf(F.cut))} ET`);
  const b = (txt, dm, label) => h("button", { class: "btn", onclick: () => setCut(val + dm), "aria-label": label, disabled: (dm > 0 ? val >= SPAN : val <= 15) ? "" : null }, txt);
  const slider = h("input", { type: "range", min: 15, max: SPAN, step: 5, value: val, class: "replay", "aria-label": "Replay to time",
    oninput: e => { lab.textContent = +e.target.value >= SPAN ? "Full day" : `${tOf(+e.target.value)} ET`; }, onchange: e => setCut(+e.target.value) });
  return h("div", { class: "treplay", role: "group", "aria-label": "Replay" }, h("span", { class: "k" }, "Replay"), lab,
    b("−15m", -15, "15 minutes earlier"), b("−5m", -5, "5 minutes earlier"), slider, b("+5m", 5, "5 minutes later"), b("+15m", 15, "15 minutes later"),
    h("button", { class: "btn", onclick: () => setCut(null), disabled: F.cut === null ? "" : null }, "Full day"),
    h("span", { class: "zhint" }, "← → keys step 5 min"));
}
addEventListener("keydown", e => {                      // Past Flow: arrow keys step the replay 5 minutes
  if (!F.past || F.story || !F.data || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || "")) return;
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault(); setCut((F.cut === null ? SPAN : F.cut) + (e.key === "ArrowRight" ? 5 : -5));
});
function pastBar(d) {
  const i = F.days.findIndex(x => x.day === F.day);
  const sel = h("select", { "aria-label": "Day", class: "pick", onchange: e => loadPast(e.target.value) },
    F.days.map(x => h("option", { value: x.day, selected: x.day === F.day ? "" : null }, `${x.day} (${new Date(x.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}) · ${dayTickers(x.tickers)}`)));
  const go = j => { if (j >= 0 && j < F.days.length) loadPast(F.days[j].day); };
  const days = h("div", { class: "zrow" }, h("button", { class: "btn", disabled: i >= F.days.length - 1 ? "" : null, onclick: () => go(i + 1), "aria-label": "Older day" }, "◀"), sel,
    h("button", { class: "btn", disabled: i <= 0 ? "" : null, onclick: () => go(i - 1), "aria-label": "Newer day" }, "▶"));
  if (!d || !d.tickers || matchMedia("(min-width:901px)").matches) return [days];   // computers: replay sits in the pinned bar
  return [days, ...replayRow()];
}
function replayRow() {
  const val = F.cut === null ? SPAN : F.cut;
  const lab = h("span", { class: "mono", style: "min-width:150px" }, F.cut === null ? "Replay: full day" : `Replay to ${tOf(F.cut)} ET`);
  const set = setCut;
  const slider = h("input", { type: "range", min: 15, max: SPAN, step: 5, value: val, class: "replay", "aria-label": "Replay to time",
    oninput: e => { lab.textContent = +e.target.value >= SPAN ? "Replay: full day" : `Replay to ${tOf(+e.target.value)} ET`; }, onchange: e => set(+e.target.value) });
  const rp = h("div", { class: "zrow" }, lab,
    h("button", { class: "btn rstep", onclick: () => set(val - 15), "aria-label": "15 minutes earlier" }, "−15m"),
    h("button", { class: "btn rstep", onclick: () => set(val - 5), "aria-label": "5 minutes earlier" }, "−5m"), slider,
    h("button", { class: "btn rstep", onclick: () => set(val + 5), "aria-label": "5 minutes later" }, "+5m"),
    h("button", { class: "btn rstep", onclick: () => set(val + 15), "aria-label": "15 minutes later" }, "+15m"),
    h("button", { class: "btn", onclick: () => set(null) }, "Full day"));
  return [rp, h("div", { class: "zhint" }, "Replay shows only what was known at that time: the charts stop there, the reads are the ones from then (saved every 5 minutes), and today's high and low are as they stood.")];
}

// ---- Confluence: each ticker's lean in stock terms (VIX and UUP flipped), next to the main ticker's own ----
const leanWord = x => x > 0 ? "▲ up" : x < 0 ? "▼ down" : "– none";
function confluenceBox(d, G) {
  const rows = G.main.concat(G.confluence).filter(n => d.tickers[n]);
  if (rows.length < 2 || !G.confluence.some(n => d.tickers[n])) return null;
  const mainT = G.main.includes(F.ticker) ? F.ticker : "SPX";
  const leanOf = (n, scope) => {
    const t = d.tickers[n], sc = scope === "zero" && t.zero && t.zero.t && t.zero.t.length ? "zero" : "all";
    const r = (t[sc] || {}).reads || {}, flip = G.inverse.includes(n) ? -1 : 1;
    const p = r.premium ? (r.premium.lean || 0) : null, g = r.greeks ? (r.greeks.lean || 0) : null;
    // The big arrow comes from the Greeks read only (the owner's pick, 2026-12-13, after the --lean backtest: Greeks
    // alone were the steadiest, premium alone the weakest). Premium is still shown under it, for context.
    const stock = g ? g * flip : 0;
    return { p, g, flip, stock, mixed: false, as: (r.greeks || r.premium || {}).as_of, sc };
  };
  const me = leanOf(mainT, F.scope);
  const conf = G.confluence.filter(n => d.tickers[n]).map(n => [n, leanOf(n, "all")]);
  const agree = conf.filter(([, x]) => me.stock && x.stock === me.stock).length;
  const against = conf.filter(([, x]) => me.stock && x.stock === -me.stock).length;
  const sum = me.stock ? `${mainT} leans ${me.stock > 0 ? "up" : "down"}: ${agree} of ${conf.length} confluence tickers lean the same way, ${against} the other way.`
    : `${mainT} has no clear lean right now (its Greeks read is flat).`;
  const word = x => x > 0 ? "up" : x < 0 ? "down" : "none";
  const pg = (k, v) => h("span", { class: v > 0 ? "up" : v < 0 ? "down" : "" }, `${k}${v === null ? "·" : v > 0 ? "▲" : v < 0 ? "▼" : "–"}`);
  const chip = (n, x, main) => h("span", { class: "cchip" + (main ? " main" : "") + (x.mixed ? " mixed" : x.stock > 0 ? " up" : x.stock < 0 ? " down" : ""),
      title: `${n}${x.flip < 0 ? " (flipped: usually moves against stocks)" : ""} · lean for stocks: ${x.mixed ? "mixed" : word(x.stock)} · premium ${x.p === null ? "n/a" : word(x.p)}, Greeks ${x.g === null ? "n/a" : word(x.g)} · as of ${x.as || "–"}` },
    h("span", { class: "ct" }, h("b", {}, n), h("i", {}, x.mixed ? "≈" : x.stock > 0 ? "▲" : x.stock < 0 ? "▼" : "–")),
    h("span", { class: "cpg" }, pg("P", x.p), pg("G", x.g)));
  // A neat row of chips that sits in each chart's header, left of the candle-size picker; hover a chip for its details.
  return h("div", { class: "cstrip", role: "group", "aria-label": "Confluence: " + sum, title: sum + " Each chip's arrow is that ticker's lean for stocks from its Greeks read (last 10 minutes); P and G underneath are its own premium and Greeks reads; VIX and UUP are flipped. Greeks only was the steadiest in the backtest but has not passed yet: not a signal." },
    chip(mainT, me, true), h("span", { class: "csep" }, me.stock ? `${agree}/${conf.length}` : "vs"),
    ...conf.map(([n, x]) => chip(n, x, false)));
}

function render() {
  if (F.story) return renderStory();
  if (F.past) document.body.classList.add("past");
  const d = (F.past ? cutView(F.data) : F.data) || {}, app = $("#app");
  resetCharts();
  app.replaceChildren(topbar(F.past ? "Past Flow" : "Flow Read", [h("span", {}, F.past ? (d.day ? `${d.day}` : "") : d.updated ? `Updated at ${hhmm(d.updated)} ET · ${d.day}` : "")]));
  if (F.past && F.days) app.append(h("section", { class: "panel pastbar", "aria-label": "Day and replay" }, ...pastBar(d)));
  if (F.past && d.tickers) app.append(quickReplay());
  if (d.loading) { app.append(h("div", { class: "empty" }, `Loading ${d.day}…`)); return; }
  if (d.error) { app.append(h("div", { class: "banner err" }, d.error)); return; }
  const names = Object.keys(d.tickers || {});
  if (!names.includes(F.ticker)) F.ticker = names[0];
  const G = d.groups || { main: ["SPY", "SPX", "QQQ"], confluence: [], inverse: [] };
  const tk = d.tickers[F.ticker], hasZero = !!(tk.zero && tk.zero.t && tk.zero.t.length);
  const sc = F.scope === "zero" && !hasZero ? "all" : F.scope;              // no 0DTE for this ticker: all expirations
  const v = tk[sc], other = tk[sc === "zero" ? "all" : "zero"];
  const warn = F.past ? null : ageBanner(d); if (warn) app.append(warn);
  const mv = F.past ? null : movesLine(); if (mv) app.append(mv);
  const pickT = id => { F.ticker = id; store("cup.flow.t", id); render(); };
  app.append(h("section", { class: "panel toolbar stick", "aria-label": "What to show" },
    h("div", { class: "grp" }, h("span", { class: "k" }, "Main"), seg("Ticker", G.main.filter(n => names.includes(n)).map(n => [n, n]), F.ticker, pickT)),
    G.confluence.some(n => names.includes(n)) ? h("div", { class: "grp" }, h("span", { class: "k" }, "Confluence"),
      seg("Confluence ticker", G.confluence.filter(n => names.includes(n)).map(n => [n, n]), F.ticker, pickT)) : null,
    hasZero ? seg("Expirations", (wide() ? [["zero", "0DTE only"], ["all", "All expirations"]] : [["zero", "0DTE"], ["all", "All exp"]]), sc, id => { F.scope = id; store("cup.flow.s", id); render(); }) : null,
    zoomButtons("Zoom the charts", f => zoomTo(f, F.hover ? (F.hover.m - F.view[0]) / (F.view[1] - F.view[0]) : 1), resetView),
    h("div", { class: "showing" }, `${F.ticker} · ${SCOPE[sc]}${hasZero ? "" : " (no 0DTE flow for this ticker)"} · running totals since 9:30 AM ET · ${v.source}`,
      h("span", { class: "zhint" }, " · drag the chart any way to move it · drag the price numbers to stretch · scroll or pinch to zoom · double-click to reset")),
    F.past ? pinnedReplay() : null));
  const conf = () => confluenceBox(d, G);              // a fresh copy for each chart header
  const lv = tk.levels || { list: [], near: {} };
  const hasPrem = v.calls.some(x => x !== null);
  const perMin = v.vol.map((x, i) => Math.max(0, x - (i ? v.vol[i - 1] : 0)));
  const share = sc === "zero" && other && last(other.vol) ? `${Math.round(100 * last(v.vol) / last(other.vol))}% of all volume is 0DTE` : "";
  const badge = (txt, val, c) => h("span", { class: "pbadge", style: `--c:${c}` }, h("b", {}, txt), h("span", { class: "mono" }, short(val, true)));
  const mtx = gexMatrix(tk, last(v.price.filter(x => x !== null && x !== undefined)));
  // The net premium pane under the price chart: the main ticker's, or VIX's / VIXW's (all expirations), picked here.
  // VIX and VIXW are always listed; one with no saved flow for this day is greyed out ("no data for this day").
  const hasT = n => !!(d.tickers[n] && (d.tickers[n].all || {}).t && d.tickers[n].all.t.length);
  const ptOpts = [["main", F.ticker], ...["VIX", "VIXW"].filter(n => n !== F.ticker).map(n => [n, n])];
  const okKey = k => k === "main" || hasT(k);
  const optEls = cur => ptOpts.map(([id, name]) => h("option", { value: id, selected: id === cur ? "" : null, disabled: okKey(id) ? null : "" },
    id === "main" ? `${name} · ${SCOPE[sc]}` : okKey(id) ? `${name} · all exp` : `${name} · no data for this day`));
  const ptKey = ptOpts.some(o => o[0] === F.pt) && okKey(F.pt) ? F.pt : "main";
  const pv = ptKey === "main" ? v : d.tickers[ptKey].all, pName = ptKey === "main" ? F.ticker : ptKey;
  const pHas = pv.calls.some(x => x !== null), pCalls = last(pv.calls), pPuts = last(pv.puts);
  const pPer = pv.vol.map((x, i) => Math.max(0, x - (i ? pv.vol[i - 1] : 0)));
  app.append(h("section", { class: "panel work", "aria-label": "Price and levels" },
    h("div", { class: "head" }, h("h2", {}, `${F.ticker} price and levels`),
      h("div", { class: "row hrow" }, conf(), h("span", { class: "sub" }, lv.prior_day ? `Yesterday = ${lv.prior_day}` : ""),
        seg("Candle size", [["auto", "Auto"], ["1", "1m"], ["5", "5m"], ["15", "15m"]], F.tf, id => { F.tf = id; store("cup.flow.tf", id); render(); }))),
    ...layerBar(tk),
    h("div", { class: "wgrid" + (mtx ? " hasmx" : "") },
      h("div", { class: "wmain" },
        h("div", { class: "fbox", id: "c-price" }),
        h("div", { class: "subpane" },
          h("div", { class: "subhead" }, h("span", { class: "k" }, "Net premium"),
            ptOpts.length > 1 ? h("select", { class: "pick ppick", "aria-label": "Net premium of", onchange: e => { F.pt = e.target.value; store("cup.flow.pt", F.pt); render(); } },
              optEls(ptKey)) :
              h("span", { class: "sub" }, pName),
            h("span", { class: "legend" },
              h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_CALLS}` }), "Calls"),
              h("span", {}, h("i", { class: "lg lg-dash", style: `--c:${C_PUTS}` }), "Puts"),
              h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_PRICE};border-top-width:1px` }), "Price")),
            pHas ? h("span", { class: "pbadges" }, badge("Calls", pCalls, C_CALLS), badge("Puts", pPuts, C_PUTS)) : null),
          h("div", { class: "fbox", id: "c-prem" }))),
      mtx),
    chartKey(tk, lv),
    levelBox(lv)));
  // The Premium and Greeks panels each pick their own ticker (the main one, VIX or VIXW), so VIX and VIXW can be read side by side.
  const sel = key => {
    const k = ptOpts.some(o => o[0] === F[key]) && okKey(F[key]) ? F[key] : "main";
    return { k, v: k === "main" ? v : d.tickers[k].all, name: k === "main" ? F.ticker : k, scope: k === "main" ? SCOPE[sc] : SCOPE.all };
  };
  const pickBox = (key, label, cur) => ptOpts.length > 1 ? h("select", { class: "pick ppick", "aria-label": label, onchange: e => { F[key] = e.target.value; store("cup.flow." + key, F[key]); render(); } },
    optEls(cur)) : null;
  const bp = sel("bp"), bv = bp.v, bCalls = last(bv.calls), bPuts = last(bv.puts), bNet = bv.calls.some(x => x !== null) ? bCalls + bPuts : null;
  app.append(h("section", { class: "panel", "aria-label": "Premium" },
    h("div", { class: "head" }, h("h2", {}, `${bp.name} premium · ${bp.scope}`), h("div", { class: "row hrow" }, pickBox("bp", "Premium of", bp.k), conf(), h("span", { class: "sub" }, bp.k === "main" ? share : ""))),
    h("div", { class: "fstats" }, stat("Net calls", short(bCalls, true)), stat("Net puts", short(bPuts, true)), stat("Net", short(bNet, true)),
      stat("Volume", last(bv.vol) === null ? "n/a" : last(bv.vol).toLocaleString("en-US")),
      stat("Side unknown", last(bv.unk) === null ? "n/a" : Math.round(100 * last(bv.unk)) + "%")),
    readBox("Premium read", (bv.reads || {}).premium)));
  const bg = sel("bg"), gv = bg.v;
  app.append(h("section", { class: "panel", "aria-label": "Greeks" },
    h("div", { class: "head" }, h("h2", {}, `${bg.name} Greeks · ${bg.scope}`), h("div", { class: "row hrow" }, pickBox("bg", "Greeks of", bg.k), conf())),
    h("div", { class: "fstats" }, stat("Delta, by direction", short(last(gv.delta)) + " shares"), stat("Vega, bought − sold", short(last(gv.vega))),
      stat("Vega traded", short(last(gv.vtraded), "plain"))),
    h("div", { class: "ggrid" },
      h("div", { class: "gcell" }, h("div", { class: "k" }, "Delta, by direction"), h("div", { class: "fbox", id: "c-delta" })),
      h("div", { class: "gcell" }, h("div", { class: "k" }, "Vega, bought − sold"), h("div", { class: "fbox", id: "c-vega" }))),
    readBox("Greeks read", (gv.reads || {}).greeks)));
  chart($("#c-price"), { t: v.t, label: "Price candles with today's, yesterday's, round and your levels", height: 470, hPhone: 400, plain: true, fmt: pfmt,
    levels: lv.list, walls: lv.walls || [], series: [{ name: "Price", color: C_LINE, vals: v.price }], candles: true, ohlc: tk.ohlc || {}, closes: v.price, gex: tk.gex, dp: tk.dp,
    empty: "No price saved for this day yet." });
  chart($("#c-prem"), { t: pv.t, label: `${pName} net call and net put premium (calls solid, puts dashed, price grey on its own scale, volume per minute as bars)`, money: true, height: 190, hPhone: 170, bars: pPer, price: pv.price,
    series: pHas ? [{ name: "Net calls", color: C_CALLS, vals: pv.calls }, { name: "Net puts", color: C_PUTS, dash: true, vals: pv.puts }] : [],
    empty: F.past ? "The 0DTE premium lines were not collected for this day (Unusual Whales only serves the trade tape for the latest day). To rebuild them from ThetaData, run scripts\\flow_read.py --backfill --yes on the PC, then restart the publisher. The Greeks below are there."
      : "The 0DTE premium lines are not available for this day (no trade tape was collected). The Greeks below are." });
  chart($("#c-delta"), { t: gv.t, label: `${bg.name} delta by direction`, height: 190, series: [{ name: "Delta, by direction", color: C_LINE, vals: gv.delta }] });
  chart($("#c-vega"), { t: gv.t, label: `${bg.name} vega bought minus sold`, height: 190, series: [{ name: "Vega, bought − sold", color: C_LINE, vals: gv.vega }] });
  const pick = v.t.map((t, i) => i).filter(i => v.t[i].endsWith(":00") || v.t[i].endsWith(":30") || i === v.t.length - 1);
  app.append(h("details", { class: "panel" }, h("summary", { style: "cursor:pointer;font-weight:600" }, "The numbers as a table (every 30 minutes)"),
    h("div", { class: "scroll" }, h("table", { class: "ftable mono" },
      h("thead", {}, h("tr", {}, ["Time", "Net calls", "Net puts", "Delta dir", "Vega b−s", "Vega traded", "Volume", "Price", "Unknown"].map(x => h("th", {}, x)))),
      h("tbody", {}, pick.map(i => h("tr", {}, [v.t[i], short(v.calls[i], true), short(v.puts[i], true), short(v.delta[i]), short(v.vega[i]),
        short(v.vtraded[i], "plain"), v.vol[i].toLocaleString("en-US"), v.price[i] === null ? "n/a" : num(v.price[i], 2),
        v.unk[i] === null ? "n/a" : Math.round(100 * v.unk[i]) + "%"].map(x => h("td", {}, x)))))))));
  updRange();
  for (const n of tk.notes || []) app.append(h("div", { class: "sub" }, "Note: " + n));
  app.append(h("div", { class: "sub" }, "Context only. This page describes the flow; it is not a signal and gives no trade instructions."));
}
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { for (const id in CH) CH[id].w = 0; drawAll(); }, 150); });
load(); if (!F.past) F.timer = setInterval(load, 30000);     // live (and Flow Story on today): every 30 s
