// Flow Read page: per-minute options flow for SPY, SPX and QQQ. Context only; nothing here is a trade instruction.
"use strict";
const F = { data: null, ticker: store("cup.flow.t") || "SPX", scope: store("cup.flow.s") || "zero", timer: null };
const C_CALLS = "#4c9bf0", C_PUTS = "#eb6f14", C_LINE = "#e9e3dc", C_PRICE = "#8a8179", C_GRID = "#232325";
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

async function load() { F.data = await getJSON("/api/flow"); render(); }

function ticks(lo, hi, n = 4) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

// One chart: lines on one left axis with a zero line. Optional thin price line on its own right scale and volume
// bars along the bottom (premium panel only, as the owner asked). Crosshair + tooltip on hover.
function chart(host, o) {
  const W = Math.max(320, host.clientWidth || 900), H = o.height || 260, L = 62, R = o.price ? 58 : 14, T = 10, B = 22;
  const VB = o.bars ? 34 : 0, ph = H - T - B - VB, pw = W - L - R;
  const vals = o.series.flatMap(x => x.vals).filter(v => v !== null && v !== undefined);
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  if (!vals.length) { host.replaceChildren(h("div", { class: "empty" }, o.empty || "No data for this view.")); return; }
  const pad = (hi - lo) * 0.08 || 1; lo -= lo < 0 ? pad : 0; hi += hi > 0 ? pad : 0;
  const x = i => L + pw * minOf(o.t[i]) / SPAN, y = v => T + ph * (hi - v) / (hi - lo);
  const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.label, class: "fchart" });
  for (const v of ticks(lo, hi)) {
    svg.append(s("line", { x1: L, x2: L + pw, y1: y(v), y2: y(v), stroke: v === 0 ? "#6e6760" : C_GRID, "stroke-width": 1 }),
      s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", class: "fax" }, short(v, o.money)));
  }
  for (let m = 30; m <= SPAN; m += 60) {
    const px = L + pw * m / SPAN, hh = Math.floor((MIN0 + m) / 60);
    svg.append(s("line", { x1: px, x2: px, y1: T, y2: T + ph, stroke: C_GRID, "stroke-width": 1 }));
    if (pw < 420 && hh % 2) continue;                       // a narrow screen labels every second hour
    svg.append(s("text", { x: px, y: H - 6, "text-anchor": m === SPAN ? "end" : "middle", class: "fax" }, `${hh}:00`));
  }
  if (o.bars) {
    const mx = Math.max(1, ...o.bars), bw = Math.max(1, pw / SPAN - 0.6);
    o.bars.forEach((v, i) => { const bh = VB * 0.9 * v / mx; svg.append(s("rect", { x: x(i) - bw / 2, y: T + ph + VB - bh, width: bw, height: bh, fill: "#4a4540" })); });
  }
  if (o.price) {
    const ps = o.price.filter(v => v !== null && v !== undefined);
    if (ps.length) {
      const plo = Math.min(...ps), phi = Math.max(...ps), pr = (phi - plo) || 1, py = v => T + ph * (phi + pr * 0.05 - v) / (pr * 1.1);
      let d = ""; o.price.forEach((v, i) => { if (v !== null && v !== undefined) d += (d ? "L" : "M") + x(i).toFixed(1) + " " + py(v).toFixed(1); });
      svg.append(s("path", { d, fill: "none", stroke: C_PRICE, "stroke-width": 1 }));
      for (const v of [plo, phi]) svg.append(s("text", { x: L + pw + 6, y: py(v) + 4, class: "fax" }, num(v, v > 2000 ? 0 : 2)));
      svg.append(s("text", { x: L + pw + 6, y: T + ph / 2 + 4, class: "fax", fill: C_PRICE }, "price"));
    }
  }
  for (const se of o.series) {
    let d = ""; se.vals.forEach((v, i) => { if (v !== null && v !== undefined) d += (d ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); });
    if (d) svg.append(s("path", { d, fill: "none", stroke: se.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-dasharray": se.dash ? "6 4" : null }));
  }
  const cross = s("line", { y1: T, y2: T + ph + VB, stroke: "#958c84", "stroke-width": 1, visibility: "hidden" });
  const hit = s("rect", { x: L, y: T, width: pw, height: ph + VB, fill: "transparent" });
  svg.append(cross, hit);
  const tip = h("div", { class: "ftip", hidden: true });
  const move = ev => {
    const box = svg.getBoundingClientRect(), m = Math.round((ev.clientX - box.left - L) / pw * SPAN);
    let i = 0; for (let k = 0; k < o.t.length; k++) if (minOf(o.t[k]) <= m) i = k;
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.replaceChildren(h("div", { class: "mono", style: "color:var(--muted)" }, o.t[i] + " ET"),
      ...o.series.map(se => h("div", {}, h("i", { class: "lg " + (se.dash ? "lg-dash" : "lg-line"), style: `--c:${se.color}` }), `${se.name}: ${short(se.vals[i], o.money)}`)),
      o.price ? h("div", {}, `Price: ${o.price[i] === null ? "n/a" : num(o.price[i], 2)}`) : null,
      o.bars ? h("div", {}, `Volume that minute: ${Math.round(o.bars[i]).toLocaleString("en-US")}`) : null);
    const left = x(i) + 14 + 190 > W ? x(i) - 204 : x(i) + 14;
    tip.style.cssText = `left:${left}px;top:${T + 6}px`;
  };
  hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
  hit.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; });
  host.replaceChildren(svg, tip);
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
    h("div", { class: "fbox", id: "c-prem" })));
  app.append(h("section", { class: "panel", "aria-label": "Greeks" },
    h("div", { class: "head" }, h("h2", {}, `${F.ticker} Greeks · ${SCOPE[F.scope]}`)),
    h("div", { class: "fstats" }, stat("Delta, by direction", short(last(v.delta)) + " shares"), stat("Vega, bought − sold", short(last(v.vega))),
      stat("Vega traded", short(last(v.vtraded), "plain"))),
    h("div", { class: "k", style: "margin-top:10px" }, "Delta, by direction"), h("div", { class: "fbox", id: "c-delta" }),
    h("div", { class: "k", style: "margin-top:10px" }, "Vega, bought − sold"), h("div", { class: "fbox", id: "c-vega" })));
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
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => F.data && render(), 150); });
load(); F.timer = setInterval(load, 30000);
