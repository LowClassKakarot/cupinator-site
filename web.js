// The confluence web, drawn as a network: six layer columns, curved connections between methods (the same
// connections as the owner's Cupinator Confluence Map), and, on the Live page, the signal's own path lit up in
// the order the bot checked it. Dashboard only; the bot never reads this file.
"use strict";
// [from, to, type]: c = confirms / feeds into, t = provides a target, g = gates (allows or blocks)
const WEB_EDGES = [
  ["gex","sweep","g"],["gex","r80","g"],["gex","orbf","g"],["gex","ibx","g"],["gex","sqz","g"],["gex","pull","g"],["gex","walls","c"],
  ["trend","pull","c"],["trend","ibx","g"],["trend","orbf","g"],["trend","rs","c"],["trend","trail","g"],
  ["vix","vixdiv","c"],["vix","trend","c"],["em","scale","t"],["em","orbf","c"],["em","sweep","g"],["em","tp","t"],
  ["cal","dnft","g"],["cal","dir","g"],["cal","sqz","c"],["tide","dnft","c"],["tide","dir","c"],["tide","sweeps","c"],["tide","trend","c"],
  ["tod","orbf","c"],["tod","ibx","c"],["tod","time","c"],["tod","r80","c"],
  ["dnflv","sweep","c"],["dnflv","smt","c"],["dnflv","vixdiv","c"],["dnflv","dnft","c"],["dnflv","fvg","c"],["dnflv","tp","t"],
  ["pdl","sweep","c"],["pdl","scale","t"],["vp","r80","c"],["vp","scale","t"],["vp","sweep","c"],["ib","ibx","c"],["ib","scale","t"],
  ["avwap","pull","c"],["avwap","trail","c"],["avwap","scale","t"],["avwap","fvg","c"],["walls","sweep","c"],["walls","scale","t"],["walls","smt","c"],
  ["dp","sweep","c"],["dp","scale","t"],["sweep","dnft","c"],["sweep","tick","c"],["sweep","sweeps","c"],["r80","dnft","c"],["r80","rvol","c"],
  ["ibx","rvol","c"],["ibx","dir","c"],["ibx","sweeps","c"],["orbf","tick","c"],["orbf","dnft","c"],["smt","dnft","c"],["smt","tick","c"],
  ["vixdiv","dnft","c"],["vixdiv","tick","c"],["fvg","dnft","c"],["fvg","dir","c"],["sqz","rvol","c"],["sqz","dir","c"],
  ["pull","dnft","c"],["pull","dir","c"],["pull","tick","c"],["rs","dir","c"],["rs","sweeps","c"],["rs","scm","c"],
  ["dnft","skyy","c"],["dnft","qual","c"],["dir","scm","c"],["dir","qual","c"],["tick","skyy","c"],["sweeps","skyy","c"],["sweeps","scm","c"],
  ["rvol","skyy","c"],["ibx","wae","c"],["sqz","wae","c"],["pull","wae","c"],["trend","wae","g"],["wae","skyy","c"],["wae","scm","c"],
  ["skyy","tp","c"],["skyy","time","c"],["scm","scale","c"],["scm","trail","c"],["qual","time","c"],["iv","skyy","c"],["iv","scm","c"],
];
const SVGNS = "http://www.w3.org/2000/svg";
function sv(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

// short labels so the round web stays readable
const SHORT = { trend: "Trend read", gex: "Gamma regime", vix: "VIX1D / VIX", em: "Expected move", cal: "Event calendar",
  tide: "Market Tide", tod: "Time window", dnflv: "DNF levels", pdl: "Prior day / ON", vp: "Volume profile", ib: "Initial balance",
  avwap: "VWAP bands", walls: "Call / put wall", dp: "Dark pool", sweep: "Sweep + reclaim", r80: "80% rule", ibx: "IB breakout",
  orbf: "Failed ORB", smt: "SMT divergence", vixdiv: "VIX divergence", fvg: "FVG retest", sqz: "Squeeze", pull: "Pullback",
  rs: "RS leader", dnft: "DNF trigger", dir: "Direction Layer", tick: "TICK", sweeps: "Flow sweeps", wae: "WAE", rvol: "Rel. volume",
  skyy: "SkyySPX", scm: "Contract Method", qual: "Quality filter", iv: "Contract IV", tp: "DNF TPs", scale: "Target ladder",
  time: "Time stop", trail: "VWAP trail" };

/* drawWeb(host, opt): a round spider web. The hub is the signal; each ring is a layer, L0 context in the middle
   out to L5 exit on the edge, so a signal's path spirals outward as the bot works through the layers.
   opt.layers   ["Context", ...]                 opt.methods  {id: {name, layer, bot?}}
   opt.ids      which methods to draw            opt.original Set of outlined ids (the original strategies)
   opt.state    id -> {cls, title}               cls: pass | fail | info | skipped | check | queued | idle
                                                 | in_bot | passed | failed | too_few | forward_only | testing | not_tested
   opt.path     ids in check order (lit trail)   opt.current  id being checked now (pulses)
   opt.selected id                               opt.onPick   id -> void
   opt.focus    true: dim the threads not touching opt.path / opt.selected
   opt.hub      [line1, line2] text in the middle */
function drawWeb(host, opt) {
  const R = [108, 188, 268, 348, 428, 500], SPOKES = 24, size = 1220, c = size / 2;
  const rings = opt.layers.map((_, L) => opt.ids.filter(id => opt.methods[id] && opt.methods[id].layer === L));
  const pos = {};
  // turn each ring so its methods sit between the inner rings' methods (labels don't collide)
  const taken = [];
  const gapTo = (a, list) => Math.min(Math.PI, ...list.map(b => { const d = Math.abs(((a - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); return d; }));
  rings.forEach((ids, L) => {
    let start = -Math.PI / 2, best = -1;
    const n = Math.max(ids.length, 1);
    for (let k = 0; k < 36 && taken.length; k++) {
      const s0 = -Math.PI / 2 + (k / 36) * (2 * Math.PI / n);
      const score = Math.min(...ids.map((_, j) => gapTo(s0 + (2 * Math.PI * j) / n, taken)));
      if (score > best) { best = score; start = s0; }
    }
    ids.forEach((_, j) => taken.push(start + (2 * Math.PI * j) / n));
    ids.forEach((id, j) => {
      const a = start + (2 * Math.PI * j) / ids.length;
      pos[id] = { x: c + R[L] * Math.cos(a), y: c + R[L] * Math.sin(a), a, L };
    });
  });
  // a thread between two points, bowed toward the hub like silk
  const thread = (p, q, pull = 0.18) => {
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    return `M${p.x.toFixed(1)},${p.y.toFixed(1)} Q${(mx + (c - mx) * pull).toFixed(1)},${(my + (c - my) * pull).toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}`;
  };
  const svg = sv("svg", { viewBox: `0 0 ${size} ${size}`, class: "webnet", role: "img",
    "aria-label": "Confluence web: six rings of methods, context in the middle out to exits on the edge" });
  // the silk: spokes and sagging rings
  const silk = sv("g", { class: "wn-silk" });
  for (let k = 0; k < SPOKES; k++) {
    const a = (2 * Math.PI * k) / SPOKES;
    silk.append(sv("line", { x1: c, y1: c, x2: c + (R[5] + 34) * Math.cos(a), y2: c + (R[5] + 34) * Math.sin(a) }));
  }
  for (const r of [56, ...R, R[5] + 34]) {
    let d = "";
    for (let k = 0; k <= SPOKES; k++) {
      const a = (2 * Math.PI * k) / SPOKES, p = { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
      if (k === 0) { d = `M${p.x.toFixed(1)},${p.y.toFixed(1)}`; continue; }
      const a0 = (2 * Math.PI * (k - 1)) / SPOKES, p0 = { x: c + r * Math.cos(a0), y: c + r * Math.sin(a0) };
      const mx = (p0.x + p.x) / 2, my = (p0.y + p.y) / 2;
      d += ` Q${(mx + (c - mx) * 0.06).toFixed(1)},${(my + (c - my) * 0.06).toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }
    silk.append(sv("path", { d, class: R.includes(r) ? "ring" : "" }));
  }
  svg.append(silk);
  opt.layers.forEach((name, L) => svg.append(sv("text", { x: c, y: c - R[L] + 30, class: "wn-ring", "text-anchor": "middle" },
    `L${L} ${name.toUpperCase()}`)));
  const hot = new Set(opt.path || []);
  if (opt.selected) hot.add(opt.selected);
  const gE = sv("g", { class: "wn-edges" });
  for (const [a, b, ty] of WEB_EDGES) {
    if (!pos[a] || !pos[b]) continue;
    const on = opt.focus && ((hot.has(a) && hot.has(b)) || (opt.selected && (a === opt.selected || b === opt.selected)));
    gE.append(sv("path", { d: thread(pos[a], pos[b], 0.35), class: `wn-edge ${ty}${opt.focus ? (on ? " on" : " off") : ""}` }));
  }
  svg.append(gE);
  const trail = (opt.path || []).filter(id => pos[id]);
  const hubP = { x: c, y: c };
  if (trail.length) {
    const gT = sv("g", { class: "wn-trail" });
    gT.append(sv("path", { d: thread(hubP, pos[trail[0]], 0), class: "wn-step" + (trail.length === 1 ? " last" : "") }));
    for (let i = 1; i < trail.length; i++) {
      if (trail[i] === trail[i - 1]) continue;
      gT.append(sv("path", { d: thread(pos[trail[i - 1]], pos[trail[i]], 0.3), class: "wn-step" + (i === trail.length - 1 ? " last" : "") }));
    }
    svg.append(gT);
  }
  // the hub
  const hub = opt.hub || ["CONFLUENCE", "WEB"];
  svg.append(sv("g", { class: "wn-hub" }, sv("circle", { cx: c, cy: c, r: 46 }),
    sv("text", { x: c, y: c - 3, "text-anchor": "middle", class: "h1" }, hub[0]),
    sv("text", { x: c, y: c + 14, "text-anchor": "middle", class: "h2" }, hub[1] || "")));
  const gN = sv("g", { class: "wn-nodes" });
  for (const id of opt.ids) {
    const p = pos[id];
    if (!p) continue;
    const st = (opt.state && opt.state(id)) || { cls: "idle" };
    const cls = ["wn-node", st.cls, opt.original && opt.original.has(id) ? "orig" : "", id === opt.current ? "now" : "",
      id === opt.selected ? "sel" : "", opt.methods[id].bot ? "bot" : ""].filter(Boolean).join(" ");
    const cos = Math.cos(p.a), sin = Math.sin(p.a);
    const anchor = Math.abs(cos) < 0.35 ? "middle" : cos > 0 ? "start" : "end";
    const lx = p.x + cos * 15, ly = p.y + sin * 15 + (Math.abs(cos) < 0.35 ? (sin > 0 ? 9 : -2) : 4);
    const label = SHORT[id] || opt.methods[id].name;
    const g = sv("g", { class: cls, tabindex: opt.onPick ? 0 : null, role: opt.onPick ? "button" : null,
      "aria-label": `${opt.methods[id].name}${st.title ? ": " + st.title : ""}`,
      onclick: opt.onPick ? () => opt.onPick(id) : null,
      onkeydown: opt.onPick ? e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); opt.onPick(id); } } : null },
      sv("title", {}, `${opt.methods[id].name}${st.title ? " · " + st.title : ""}`),
      sv("circle", { cx: p.x, cy: p.y, r: 16, class: "wn-hit" }),
      sv("circle", { cx: p.x, cy: p.y, r: 8.5, class: "wn-dot" }),
      sv("text", { x: lx, y: ly, "text-anchor": anchor, class: "wn-label" }, label));
    gN.append(g);
  }
  svg.append(gN);
  host.replaceChildren(svg);
  zoomWeb(host, svg, size);
}

// Pinch, drag, scroll-wheel and the − + Reset buttons on the web. The view is kept per web (by its box's id), so the
// Live page's replays and refreshes don't snap it back.
const WEBVIEW = {};
function zoomWeb(host, svg, size) {
  const key = host.id || "web";
  const v = WEBVIEW[key] || (WEBVIEW[key] = { x: 0, y: 0, w: size });
  const clamp = () => {
    v.w = Math.min(size, Math.max(size / 6, v.w));
    v.x = Math.min(size - v.w, Math.max(0, v.x)); v.y = Math.min(size - v.w, Math.max(0, v.y));
  };
  const apply = () => { clamp(); svg.setAttribute("viewBox", `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.w.toFixed(1)}`); };
  const zoom = (f, at) => {
    const r = svg.getBoundingClientRect(), k = v.w / (r.width || 1);
    const px = at ? at[0] : r.width / 2, py = at ? at[1] : r.height / 2;
    const cx = v.x + px * k, cy = v.y + py * k, w = Math.min(size, Math.max(size / 6, v.w * f));
    v.x = cx - (cx - v.x) * w / v.w; v.y = cy - (cy - v.y) * w / v.w; v.w = w; apply();
  };
  const reset = () => { v.x = 0; v.y = 0; v.w = size; apply(); g.refresh(); };
  const g = gestures(host, {
    lock: () => v.w < size - 1,
    onPan: (dx, dy) => { const k = v.w / (svg.getBoundingClientRect().width || 1); v.x -= dx * k; v.y -= dy * k; apply(); },
    onZoom: zoom, onReset: reset });
  apply();
  host.append(zoomButtons("Zoom the web", f => { zoom(f); g.refresh(); }, reset),
    h("div", { class: "zhint" }, "Pinch or scroll to zoom · drag to move · double-tap to reset"));
}

// legend chips: [kind, color, label]; kind = dot | ring | line | dash | dots | gold
function webLegend(items) {
  return h("div", { class: "legend" }, items.map(([kind, color, label]) =>
    h("span", {}, h("i", { class: "lg lg-" + kind, style: `--c:${color}` }), label)));
}
