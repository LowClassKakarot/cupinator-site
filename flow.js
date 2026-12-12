// Flow Read page: per-minute options flow for SPY, SPX and QQQ. Context only; nothing here is a trade instruction.
"use strict";
const F = { data: null, ticker: store("cup.flow.t") || "SPX", scope: store("cup.flow.s") || "zero", timer: null, view: [0, 390], hover: null };
const C_CALLS = "#4c9bf0", C_PUTS = "#eb6f14", C_LINE = "#e9e3dc", C_PRICE = "#8a8179", C_GRID = "#232325";
// Price levels: grey family for the day's own levels, gold for the owner's. Dash pattern tells the kinds apart.
const LV = { today: { c: "#a39a91", dash: null, w: 1, tag: "Today" }, yesterday: { c: "#a39a91", dash: "6 4", w: 1, tag: "Yesterday" },
  round: { c: "#57514b", dash: "2 4", w: 1, tag: "Round" }, yours: { c: "#d9b44a", dash: null, w: 1.5, tag: "Yours" } };
const LVSHORT = { "Today's open": "Open", "Today's high": "High", "Today's low": "Low", "Yesterday's high": "Y high",
  "Yesterday's low": "Y low", "Yesterday's close": "Y close" };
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
  const d = await getJSON("/api/flow");
  if (F.data && !d.error && F.data.updated === d.updated && F.data.day === d.day) return;   // nothing new: leave the charts be
  F.data = d; render();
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
const clampView = () => {
  let [a, b] = F.view, w = Math.min(SPAN, Math.max(10, b - a));
  a = Math.min(SPAN - w, Math.max(0, a)); F.view = [a, a + w];
};
function tstep(span) { return [5, 10, 15, 30, 60, 120].find(st => span / st <= 7) || 120; }
const hm = m => { const t = MIN0 + Math.round(m); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

function chart(host, o) {
  CH[host.id] = { host, o };
  draw(host.id);
  gestures(host, {
    onPan: dx => { const [a, b] = F.view; const sh = -dx * (b - a) / (CH[host.id].pw || 1); F.view = [a + sh, b + sh]; clampView(); drawAll(); },
    onZoom: (f, at) => zoomAt(f, at ? (at[0] - CH[host.id].L) / (CH[host.id].pw || 1) : 0.5),
    onHover: p => hoverAt(host.id, p[0]), onTap: p => hoverAt(host.id, p[0]),
    onLeave: () => { F.hover = null; drawAll(); }, onReset: resetView });
}
function zoomAt(f, frac) {
  const [a, b] = F.view, fr = Math.min(1, Math.max(0, frac)), m = a + fr * (b - a), w = Math.min(SPAN, Math.max(10, (b - a) * f));
  F.view = [m - fr * w, m - fr * w + w]; clampView(); drawAll();
}
function resetView() { F.view = [0, SPAN]; F.hover = null; drawAll(); }
function hoverAt(id, px) {
  const c = CH[id]; if (!c || !c.pw) return;
  const [a, b] = F.view;
  F.hover = { id, m: a + (px - c.L) / c.pw * (b - a) }; drawAll();
}
function drawAll() { for (const id in CH) if (document.body.contains(CH[id].host)) draw(id); }

function draw(id) {
  const { host, o } = CH[id];
  const W = Math.max(280, host.clientWidth || 900), narrow = W < 520;
  const H = narrow ? Math.round((o.height || 260) * 0.8) : (o.height || 260), L = narrow ? 58 : 62, R = o.levels ? (narrow ? 62 : 104) : o.price ? (narrow ? 48 : 58) : 10, T = 10, B = 22;
  const VB = o.bars ? (narrow ? 26 : 34) : 0, ph = H - T - B - VB, pw = W - L - R;
  CH[id].L = L; CH[id].pw = pw;
  const [a, b] = F.view;
  const vis = o.t.map((t, i) => i).filter(i => { const m = minOf(o.t[i]); return m >= a - 1 && m <= b + 1; });
  let vals = o.series.flatMap(x => vis.map(i => x.vals[i])).filter(v => v !== null && v !== undefined);
  if (o.levels && vals.length) {                     // keep the levels near the price on screen, and the nearest above/below
    const vlo = Math.min(...vals), vhi = Math.max(...vals), r = Math.max(vhi - vlo, vhi * 0.0015), cur = vals[vals.length - 1];
    const ab = o.levels.filter(l => l.p > cur).pop(), be = o.levels.find(l => l.p < cur);
    vals = vals.concat(o.levels.filter(l => l.p >= vlo - r * 0.35 && l.p <= vhi + r * 0.35 || l === ab || l === be).map(l => l.p));
  }
  const fmt = o.fmt || (v => short(v, o.money));
  if (!o.series.length || !vals.length) { host.replaceChildren(h("div", { class: "empty" }, o.series.length ? "Nothing in this part of the day. Tap Reset." : o.empty || "No data for this view.")); return; }
  const full = b - a >= SPAN - 0.5;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!o.plain && (full || (lo <= 0 && hi >= 0) || Math.min(Math.abs(lo), Math.abs(hi)) < (hi - lo) * 0.5)) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1; lo -= pad; hi += pad;
  const x = m => L + pw * (m - a) / (b - a), y = v => T + ph * (hi - v) / (hi - lo);
  const clip = "clip-" + id;
  const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.label, class: "fchart" },
    s("defs", {}, s("clipPath", { id: clip }, s("rect", { x: L, y: 0, width: pw, height: H }))));
  for (const v of ticks(lo, hi, narrow ? 3 : 4)) {
    svg.append(s("line", { x1: L, x2: L + pw, y1: y(v), y2: y(v), stroke: v === 0 && !o.plain ? "#6e6760" : C_GRID, "stroke-width": 1 }),
      s("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end", class: "fax" }, o.fmt ? num(v, v > 2000 ? 0 : 1) : short(v, o.money)));
  }
  const st = tstep((b - a) * (narrow ? 1.8 : 1));
  for (let m = Math.ceil((a + 0.01) / st) * st; m <= b; m += st) {
    const px = x(m);
    svg.append(s("line", { x1: px, x2: px, y1: T, y2: T + ph, stroke: C_GRID, "stroke-width": 1 }),
      s("text", { x: px, y: H - 6, "text-anchor": px > L + pw - 20 ? "end" : "middle", class: "fax" }, hm(m)));
  }
  const g = s("g", { "clip-path": `url(#${clip})` });
  if (o.bars) {
    const mx = Math.max(1, ...vis.map(i => o.bars[i])), bw = Math.max(1, pw / (b - a) - 0.6);
    for (const i of vis) { const bh = VB * 0.9 * o.bars[i] / mx; g.append(s("rect", { x: x(minOf(o.t[i])) - bw / 2, y: T + ph + VB - bh, width: bw, height: bh, fill: "#4a4540" })); }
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
  if (o.levels) {                                    // level lines first, so the price line sits on top
    const used = [];
    for (const l of [...o.levels].sort((p, q) => ["yours", "yesterday", "today", "round"].indexOf(p.kind) - ["yours", "yesterday", "today", "round"].indexOf(q.kind))) {
      const ly = y(l.p); if (ly < T - 1 || ly > T + ph + 1) continue;
      const st = LV[l.kind] || LV.round;
      g.append(s("line", { x1: L, x2: L + pw, y1: ly, y2: ly, stroke: st.c, "stroke-width": st.w, "stroke-dasharray": st.dash }));
      if (l.kind === "round" || used.some(u => Math.abs(u - ly) < 12)) continue;   // no overlapping labels; the line still shows
      used.push(ly);
      let name = l.kind === "yours" ? l.name : (LVSHORT[l.name] || l.name);
      if (name.length > (narrow ? 8 : 9)) name = name.slice(0, narrow ? 7 : 8) + "…";
      svg.append(s("line", { x1: L + pw, x2: L + pw + 4, y1: ly, y2: ly, stroke: st.c, "stroke-width": st.w }),
        s("text", { x: L + pw + 6, y: ly + 4, class: "fax flv" }, narrow ? name : `${name} ${num(l.p, l.p > 2000 ? 0 : 2)}`));
    }
  }
  for (const se of o.series) {
    let d = ""; for (const i of vis) { const v = se.vals[i]; if (v !== null && v !== undefined) d += (d ? "L" : "M") + x(minOf(o.t[i])).toFixed(1) + " " + y(v).toFixed(1); }
    if (d) g.append(s("path", { d, fill: "none", stroke: se.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-dasharray": se.dash ? "6 4" : null }));
  }
  svg.append(g);
  const kids = [svg];
  if (F.hover) {
    let i = null;
    for (const k of vis) if (minOf(o.t[k]) <= F.hover.m) i = k;
    if (i === null && vis.length) i = vis[0];
    if (i !== null) {
      const cx = x(minOf(o.t[i]));
      svg.append(s("line", { x1: cx, x2: cx, y1: T, y2: T + ph + VB, stroke: "#958c84", "stroke-width": 1 }));
      for (const se of o.series) if (se.vals[i] !== null && se.vals[i] !== undefined) svg.append(s("circle", { cx, cy: y(se.vals[i]), r: 3.5, fill: se.color, stroke: "#141415", "stroke-width": 2 }));
      if (F.hover.id === id) {
        const tw = 190, left = cx + 14 + tw > W ? Math.max(0, cx - tw - 14) : cx + 14;
        kids.push(h("div", { class: "ftip", style: `left:${left}px;top:${T + 6}px` },
          h("div", { class: "mono", style: "color:var(--muted)" }, o.t[i] + " ET"),
          ...o.series.map(se => h("div", {}, h("i", { class: "lg " + (se.dash ? "lg-dash" : "lg-line"), style: `--c:${se.color}` }), `${se.name}: ${fmt(se.vals[i])}`)),
          o.price ? h("div", {}, `Price: ${o.price[i] === null ? "n/a" : num(o.price[i], 2)}`) : null,
          o.bars ? h("div", {}, `Volume that minute: ${Math.round(o.bars[i]).toLocaleString("en-US")}`) : null));
      }
    }
  }
  host.replaceChildren(...kids);
}

// The read under a chart: what the lines did over the last 10 minutes (15 minutes ago shown for context), in plain words, refreshed with the data.
const CONF = { High: "var(--teal)", Medium: "var(--blue)", Low: "var(--faint)" };
function readBox(title, r) {
  if (!r) return null;
  return h("div", { class: "fread", role: "region", "aria-label": title },
    h("div", { class: "fread-h" }, h("span", { class: "k" }, `${title} · ${r.as_of || "–"} ET`),
      h("span", { class: "pill", style: `color:${CONF[r.confidence] || "var(--muted)"}` }, `${(r.confidence || "low").toUpperCase()} CONFIDENCE`)),
    h("p", { class: "fread-what" }, r.read),
    h("p", { class: "fread-mean" }, r.meaning),
    r.rows && r.rows.length ? h("div", { class: "scroll" }, h("table", { class: "ftable mono fread-t" },
      h("thead", {}, h("tr", {}, ["", "15m ago", `${r.window || 10}m ago`, "Now", `${r.window || 10}m change`].map(x => h("th", {}, x)))),
      h("tbody", {}, r.rows.map(row => h("tr", {}, row.map(x => h("td", {}, x))))))) : null,
    (r.flags || []).length ? h("ul", { class: "fread-flags" }, r.flags.map(f => h("li", {}, f))) : null,
    h("div", { class: "fread-grid" },
      r.reasons && r.reasons.length ? [h("span", { class: "k" }, "Why"), h("span", {}, r.reasons.join(" · "))] : null,
      r.confirms ? [h("span", { class: "k" }, "Confirms if"), h("span", {}, r.confirms)] : null,
      r.cancels ? [h("span", { class: "k" }, "Cancels if"), h("span", {}, r.cancels)] : null),
    h("div", { class: "fread-note" }, "A description of the flow, refreshed every minute. Not tested yet and not a signal."));
}

// Under the price chart: where price sits against the levels. Distances only; no level is a target.
function levelBox(lv) {
  if (!lv.list || !lv.list.length || lv.last === null || lv.last === undefined) return null;
  const desc = (l, side) => l ? `${l.kind === "round" ? "Round number" : l.name} ${pfmt(l.p)}, ${pfmt(l.dist)} points ${side}` : `nothing saved ${side}`;
  const rows = []; let placed = false;
  for (const l of lv.list) {
    if (!placed && l.p <= lv.last) { rows.push(h("tr", { class: "flv-now" }, h("td", {}, "Price now"), h("td", {}, pfmt(lv.last)), h("td", {}, ""))); placed = true; }
    if (l.kind === "round" && Math.abs(l.p - lv.last) > (lv.last > 2000 ? 60 : 6)) continue;
    rows.push(h("tr", {}, h("td", {}, h("i", { class: "lg " + (l.kind === "yesterday" ? "lg-dash" : l.kind === "round" ? "lg-dots" : "lg-line"), style: `--c:${(LV[l.kind] || LV.round).c}` }), l.kind === "round" ? "Round number" : l.name),
      h("td", {}, pfmt(l.p)), h("td", {}, (l.p >= lv.last ? "+" : "−") + num(Math.abs(l.p - lv.last), 2))));
  }
  if (!placed) rows.push(h("tr", { class: "flv-now" }, h("td", {}, "Price now"), h("td", {}, pfmt(lv.last)), h("td", {}, "")));
  return h("div", { class: "fread", role: "region", "aria-label": "Levels" },
    h("div", { class: "fread-h" }, h("span", { class: "k" }, "Levels")),
    h("p", { class: "fread-what" }, `Price ${pfmt(lv.last)}. Nearest above: ${desc(lv.near.above, "above")}. Nearest below: ${desc(lv.near.below, "below")}.`),
    h("details", {}, h("summary", { style: "cursor:pointer" }, "All levels"),
      h("div", { class: "scroll" }, h("table", { class: "ftable mono fread-t" },
        h("thead", {}, h("tr", {}, ["Level", "Price", "From price"].map(x => h("th", {}, x)))), h("tbody", {}, rows)))),
    h("div", { class: "fread-note" }, `Facts about price, not targets. Add your own levels in ${lv.file} on the PC, one per line, e.g. "SPX 6850 call wall".`));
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

function seg(label, options, current, pick) {
  return h("div", { class: "seg", role: "group", "aria-label": label }, options.map(([id, text]) =>
    h("button", { "aria-pressed": String(id === current), onclick: () => pick(id) }, text)));
}

function render() {
  const d = F.data || {}, app = $("#app");
  for (const k in CH) delete CH[k];
  app.replaceChildren(topbar("Flow Read", [h("span", {}, d.updated ? `Updated at ${hhmm(d.updated)} ET · ${d.day}` : "")]));
  if (d.error) { app.append(h("div", { class: "banner err" }, d.error)); return; }
  const names = Object.keys(d.tickers || {});
  if (!names.includes(F.ticker)) F.ticker = names[0];
  const tk = d.tickers[F.ticker], v = tk[F.scope], other = tk[F.scope === "zero" ? "all" : "zero"];
  const warn = ageBanner(d); if (warn) app.append(warn);
  app.append(h("div", { class: "row", style: "align-items:center;gap:10px 16px" },
    seg("Ticker", ["SPY", "SPX", "QQQ"].filter(n => names.includes(n)).map(n => [n, n]), F.ticker, id => { F.ticker = id; store("cup.flow.t", id); render(); }),
    seg("Expirations", [["zero", "0DTE only"], ["all", "All expirations"]], F.scope, id => { F.scope = id; store("cup.flow.s", id); render(); }),
    h("span", { class: "sub" }, `Showing: ${F.ticker} · ${SCOPE[F.scope]} · running totals since 09:30 ET · ${v.source}`)));
  app.append(h("div", { class: "zrow" }, zoomButtons("Zoom the charts", f => zoomAt(f, F.hover ? (F.hover.m - F.view[0]) / (F.view[1] - F.view[0]) : 1), resetView),
    h("span", { class: "zhint" }, "Drag a chart to move through the day · pinch or scroll to zoom · double-tap to reset. All the charts move together.")));
  const lv = tk.levels || { list: [], near: {} };
  app.append(h("section", { class: "panel", "aria-label": "Price and levels" },
    h("div", { class: "head" }, h("h2", {}, `${F.ticker} price and levels`), h("span", { class: "sub" }, lv.prior_day ? `Yesterday = ${lv.prior_day}` : "")),
    h("div", { class: "legend", style: "margin:6px 0 4px" },
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_LINE}` }), "Price"),
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${LV.today.c};border-top-width:1px` }), "Today open / high / low"),
      h("span", {}, h("i", { class: "lg lg-dash", style: `--c:${LV.yesterday.c}` }), "Yesterday high / low / close"),
      h("span", {}, h("i", { class: "lg lg-dots", style: `--c:#8a8179` }), "Round numbers"),
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${LV.yours.c};border-top-width:1.5px` }), "Your levels")),
    h("div", { class: "fbox", id: "c-price" }),
    levelBox(lv)));
  const hasPrem = v.calls.some(x => x !== null);
  const calls = last(v.calls), puts = last(v.puts), net = hasPrem ? calls + puts : null;
  const perMin = v.vol.map((x, i) => Math.max(0, x - (i ? v.vol[i - 1] : 0)));
  const share = F.scope === "zero" && last(other.vol) ? `${Math.round(100 * last(v.vol) / last(other.vol))}% of all volume is 0DTE` : "";
  app.append(h("section", { class: "panel", "aria-label": "Premium" },
    h("div", { class: "head" }, h("h2", {}, `${F.ticker} premium · ${SCOPE[F.scope]}`), h("span", { class: "sub" }, share)),
    h("div", { class: "fstats" }, stat("Net calls", short(calls, true)), stat("Net puts", short(puts, true)), stat("Net", short(net, true)),
      stat("Volume", last(v.vol) === null ? "n/a" : last(v.vol).toLocaleString("en-US")),
      stat("Side unknown", last(v.unk) === null ? "n/a" : Math.round(100 * last(v.unk)) + "%")),
    h("div", { class: "legend", style: "margin:6px 0 4px" },
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_CALLS}` }), "Net calls"),
      h("span", {}, h("i", { class: "lg lg-dash", style: `--c:${C_PUTS}` }), "Net puts (dashed)"),
      h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_PRICE};border-top-width:1px` }), "Price (own scale, right)"),
      h("span", {}, h("i", { class: "sw", style: "background:#4a4540" }), "Volume per minute")),
    h("div", { class: "fbox", id: "c-prem" }),
    readBox("Premium read", (v.reads || {}).premium)));
  app.append(h("section", { class: "panel", "aria-label": "Greeks" },
    h("div", { class: "head" }, h("h2", {}, `${F.ticker} Greeks · ${SCOPE[F.scope]}`)),
    h("div", { class: "fstats" }, stat("Delta, by direction", short(last(v.delta)) + " shares"), stat("Vega, bought − sold", short(last(v.vega))),
      stat("Vega traded", short(last(v.vtraded), "plain"))),
    h("div", { class: "k", style: "margin-top:10px" }, "Delta, by direction"), h("div", { class: "fbox", id: "c-delta" }),
    h("div", { class: "k", style: "margin-top:10px" }, "Vega, bought − sold"), h("div", { class: "fbox", id: "c-vega" }),
    readBox("Greeks read", (v.reads || {}).greeks)));
  chart($("#c-price"), { t: v.t, label: "Price with today's, yesterday's, round and your levels", height: 240, plain: true, fmt: pfmt,
    levels: lv.list, series: [{ name: "Price", color: C_LINE, vals: v.price }], empty: "No price saved for this day yet." });
  chart($("#c-prem"), { t: v.t, label: "Net call and net put premium", money: true, height: 300, bars: perMin, price: v.price,
    series: hasPrem ? [{ name: "Net calls", color: C_CALLS, vals: v.calls }, { name: "Net puts", color: C_PUTS, dash: true, vals: v.puts }] : [],
    empty: "The 0DTE premium lines are not available for this day (no trade tape was collected). The Greeks below are." });
  chart($("#c-delta"), { t: v.t, label: "Delta by direction", height: 190, series: [{ name: "Delta, by direction", color: C_LINE, vals: v.delta }] });
  chart($("#c-vega"), { t: v.t, label: "Vega bought minus sold", height: 190, series: [{ name: "Vega, bought − sold", color: C_LINE, vals: v.vega }] });
  const pick = v.t.map((t, i) => i).filter(i => v.t[i].endsWith(":00") || v.t[i].endsWith(":30") || i === v.t.length - 1);
  app.append(h("details", { class: "panel" }, h("summary", { style: "cursor:pointer;font-weight:600" }, "The numbers as a table (every 30 minutes)"),
    h("div", { class: "scroll" }, h("table", { class: "ftable mono" },
      h("thead", {}, h("tr", {}, ["Time", "Net calls", "Net puts", "Delta dir", "Vega b−s", "Vega traded", "Volume", "Price", "Unknown"].map(x => h("th", {}, x)))),
      h("tbody", {}, pick.map(i => h("tr", {}, [v.t[i], short(v.calls[i], true), short(v.puts[i], true), short(v.delta[i]), short(v.vega[i]),
        short(v.vtraded[i], "plain"), v.vol[i].toLocaleString("en-US"), v.price[i] === null ? "n/a" : num(v.price[i], 2),
        v.unk[i] === null ? "n/a" : Math.round(100 * v.unk[i]) + "%"].map(x => h("td", {}, x)))))))));
  for (const n of tk.notes || []) app.append(h("div", { class: "sub" }, "Note: " + n));
  app.append(h("div", { class: "sub" }, "Context only. This page describes the flow; it is not a signal and gives no trade instructions."));
}
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(drawAll, 150); });
load(); F.timer = setInterval(load, 30000);
