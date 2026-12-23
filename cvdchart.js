// CVD chart (Regime Engine tab: today, live; CVD Backtests tab: past days). Display only, never a signal.
"use strict";
// ---- CVD: SPY and SPXW 0DTE buying vs selling, every trade classified against the quote before it (display only).
// Candles = the all-trades CVD (and SPX / ES); big and small trades are lines. 1, 5 or 15-minute candles. The scan's
// marks are listed under the chart, not coloured on it (engine absorption-check: they don't predict the next move).
const CVD_TF = { tf: 5 };
try { const v = Number(localStorage.getItem("cvd_tf")); if ([1, 5, 15].includes(v)) CVD_TF.tf = v; } catch (e) { }
const CVD_EXTRA = { decay: false, imb: false };   // extra charts open under the main one
try { const v = JSON.parse(localStorage.getItem("cvd_extra") || "{}"); for (const k in CVD_EXTRA) CVD_EXTRA[k] = !!v[k]; } catch (e) { }
const UNTESTED = "Untested, not a signal";
const HALF_LIFE = 10;                         // minutes, decaying CVD (Part 9 display feature)
const CVD_LINES = [["big", "Big trades", "var(--ink)", ""], ["small", "Small trades", "var(--dim)", "4 3"]];
function svgEl(attrs, inner) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.innerHTML = inner;
  return el;
}
const kfmt = v => v === null || v === undefined ? "–" : (v < 0 ? "−" : "+") + (Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(2) + "M"
  : Math.abs(v) >= 1e3 ? (Math.abs(v) / 1e3).toFixed(1) + "k" : String(Math.round(Math.abs(v))));

// ---- The scan: every minute, for each CVD and its price. Display only and untested (never a buy or sell signal).
// Buyer absorption: the 5-minute CVD change is at least 3x its typical size (median over the prior hour) upward, while
// price rose less than half its typical 5-minute move (or fell): the buying was soaked up. Seller absorption: the
// mirror. Only the first minute of a run is marked. Divergences (price and CVD disagreeing) come from the chart file.
const SCAN = { win: 5, look: 60, minN: 15, cvdK: 3, pxK: 0.5 };
const LINE_NAME = { es: "ES", spy: "SPY", opt: "Options" };
const PRICE_NAME = { es: "ES", spy: "SPY", opt: "SPX" };
function medAbs(a, from, to) {
  const v = [];
  for (let j = Math.max(0, from); j < to; j++) if (a[j] !== null) v.push(Math.abs(a[j]));
  if (v.length < SCAN.minN) return 0;
  v.sort((x, y) => x - y);
  return v[Math.floor(v.length / 2)];
}
function cvdScan(c) {
  const n = c.times.length, upto = Math.min(c.upto ?? n, n), ev = [];
  const pairs = [["es", c.es && c.es.c, c.es_px && c.es_px.c], ["spy", c.spy && c.spy.c, c.spy_px], ["opt", c.opt && c.opt.c, c.spx && c.spx.c]];
  for (const [line, cv, px] of pairs) {
    if (!cv || !px) continue;
    const d = (a, i) => (i >= SCAN.win && a[i] !== null && a[i] !== undefined && a[i - SCAN.win] !== null && a[i - SCAN.win] !== undefined) ? a[i] - a[i - SCAN.win] : null;
    const dc = [], dp = [];
    for (let i = 0; i < upto; i++) { dc.push(d(cv, i)); dp.push(d(px, i)); }
    let prev = 0;
    for (let i = 0; i < upto; i++) {
      let side = 0;
      if (dc[i] !== null && dp[i] !== null) {
        const mc = medAbs(dc, i - SCAN.look, i), mp = medAbs(dp, i - SCAN.look, i);      // prior minutes only
        if (mc > 0 && mp > 0) {
          if (dc[i] >= SCAN.cvdK * mc && dp[i] <= SCAN.pxK * mp) side = 1;
          else if (dc[i] <= -SCAN.cvdK * mc && dp[i] >= -SCAN.pxK * mp) side = -1;
        }
      }
      if (side && side !== prev) ev.push({ i, line, kind: side > 0 ? "buyer" : "seller", dc: dc[i], dp: dp[i] });
      prev = side;
    }
  }
  for (const m of c.div || []) ev.push({ i: m.i, line: m.line, kind: m.dir > 0 ? "div_up" : "div_dn" });
  for (const m of c.catchup || []) ev.push({ i: m.i, line: "opt", kind: m.dir > 0 ? "cu_up" : "cu_dn" });
  return ev.sort((a, b) => a.i - b.i || a.line.localeCompare(b.line));
}
const EV_TEXT = { cu_up: "Heavy options buying, SPX hasn't followed yet (H15)", cu_dn: "Heavy options selling, SPX hasn't followed yet (H15)",
  buyer: "Buyer absorption", seller: "Seller absorption", div_up: "Divergence: price lower, CVD higher", div_dn: "Divergence: price higher, CVD lower" };

// ---- Display-only extras (Part 9; untested): decaying CVD per minute, 5-minute change per minute.
function cvdDecay(cv, upto) {
  const k = Math.pow(0.5, 1 / HALF_LIFE), out = [];
  let acc = 0, prev = 0;
  for (let i = 0; i < upto; i++) {
    const v = cv[i];
    if (v === null || v === undefined) { out.push(null); continue; }
    acc = acc * k + (v - prev); prev = v; out.push(acc);
  }
  return out;
}
// Decaying CVD as candles, per minute: open = the value before the minute, close = after it, wicks = how far the
// minute's trades pushed it (the decay inside one minute is tiny, so it is applied at the minute's start).
function cvdDecayCandles(s, upto) {
  const k = Math.pow(0.5, 1 / HALF_LIFE), o = [], hi = [], lo = [], cl = [];
  let acc = 0, prev = 0;
  for (let i = 0; i < upto; i++) {
    const v = s.c[i];
    if (v === null || v === undefined) { o.push(null); hi.push(null); lo.push(null); cl.push(null); continue; }
    const start = acc * k, base = start - prev;           // value of the decayed total plus this minute's trades so far
    const op = acc, c = start + (v - prev);
    const hh = s.h && s.h[i] !== null && s.h[i] !== undefined ? base + s.h[i] : c, ll = s.l && s.l[i] !== null && s.l[i] !== undefined ? base + s.l[i] : c;
    o.push(op); cl.push(c); hi.push(Math.max(op, c, hh)); lo.push(Math.min(op, c, ll));
    acc = c; prev = v;
  }
  return { o, h: hi, l: lo, c: cl };
}
const chg5 = (cv, i) => i >= 5 && cv[i] !== null && cv[i - 5] !== null && cv[i] !== undefined && cv[i - 5] !== undefined ? cv[i] - cv[i - 5] : null;
// all up (+1), all down (-1), mixed (0), or null when fewer than two CVDs have a 5-minute change at minute i
function cvdAgree(c, i) {
  const s = ["es", "spy", "opt"].filter(k => c[k]).map(k => chg5(c[k].c, i)).filter(v => v !== null).map(Math.sign);
  if (s.length < 2) return null;
  return s.every(v => v > 0) ? 1 : s.every(v => v < 0) ? -1 : 0;
}

// Minutes -> candles of tf minutes (finished minutes only).
function cvdBuckets(c, tf) {
  const n = c.times.length, upto = Math.min(c.upto ?? n, n), out = [], dec = {};
  for (const key of ["es", "spy", "opt"]) if (c[key]) { dec[key] = cvdDecay(c[key].c, upto); dec[key + "_d"] = cvdDecayCandles(c[key], upto); }
  for (let j = 0; j < Math.min(upto, n); j += tf) {
    const e = Math.min(j + tf, upto) - 1, b = { j, e, t0: c.times[j], t1: c.times[e] };
    for (const key of ["spx", "es_px", "es", "spy", "opt"]) {
      const s = c[key]; if (!s) continue;
      const hs = s.h.slice(j, e + 1).filter(v => v !== null), ls = s.l.slice(j, e + 1).filter(v => v !== null);
      b[key] = { o: s.o[j], c: s.c[e], h: hs.length ? Math.max(...hs) : null, l: ls.length ? Math.min(...ls) : null,
        big: s.big ? s.big[e] : null, small: s.small ? s.small[e] : null };
      if (s.vol) {
        const v = s.vol.slice(j, e + 1).reduce((a, x) => a + (x || 0), 0);
        b[key].vol = v;
        b[key].imb = v > 0 && b[key].o !== null && b[key].c !== null ? (b[key].c - b[key].o) / v : null;
      }
      if (dec[key]) b[key].decay = dec[key][e];
      const d = dec[key + "_d"];
      if (d) {
        const hs = d.h.slice(j, e + 1).filter(v => v !== null), ls = d.l.slice(j, e + 1).filter(v => v !== null);
        b[key + "_d"] = { o: d.o[j], c: d.c[e], h: hs.length ? Math.max(...hs) : null, l: ls.length ? Math.min(...ls) : null };
      }
    }
    b.agree = cvdAgree(c, e);
    out.push(b);
  }
  return out;
}

// The extra charts open below the main one, each on its own card; which are open is remembered.
const CVD_EXTRAS = [
  { key: "decay", name: "Decaying CVD", what: "What decaying CVD is", sub: `recent buying vs selling, fading by half every ${HALF_LIFE} minutes` },
  { key: "imb", name: "Imbalance", what: "What imbalance is", sub: "how one-sided each candle's trading was, −1 (all selling) to +1 (all buying)" }];

const segBtns = (label, items, cur, pick) => h("div", { class: "seg cvd-seg", role: "group", "aria-label": label },
  items.map(([v, name]) => h("button", { type: "button", "aria-pressed": String(v === cur), onclick: () => pick(v) }, name)));
const legItem = (svg, text) => h("span", { class: "cvd-leg" }, svg, text);
const untestedTag = () => h("span", { class: "cvd-tag" }, UNTESTED);

// Replace a panel's content without the page jumping: hold its height until the new content is in.
function cvdSwap(el, nodes) {
  if (!el) return;
  el.style.minHeight = el.offsetHeight + "px";
  el.replaceChildren(...nodes);
  requestAnimationFrame(() => { el.style.minHeight = ""; });
}

function cvdPanel(c, opts = {}) {
  const head = h("div", { class: "head" }, h("h2", {}, opts.title || "CVD: buying vs selling, trade by trade"),
    h("span", { class: "sub" }, c && c.day ? (opts.past ? new Date(c.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })
      : `${c.day} · as of ${hhmm(c.as_of)} ET`) : "SPY and SPXW 0DTE options"));
  if (!c || !c.times || !c.spx || !c.spx.o) return [head, h("div", { class: "empty", style: "margin-top:10px" },
    opts.empty || "Fills in during the session (9:31 AM–4:00 PM ET). For the last finished day, run:  engine cvd-day")];
  const redraw = () => cvdSwap(document.getElementById("cvd-panel"), cvdPanel(c, opts));
  const tf = segBtns("Candle size", [[1, "1m"], [5, "5m"], [15, "15m"]], CVD_TF.tf, v => { CVD_TF.tf = v; store("cvd_tf", v); redraw(); });
  const sw = (col, dash) => svgEl({ width: 22, height: 8, "aria-hidden": "true" }, `<line x1="1" y1="4" x2="21" y2="4" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}" stroke-linecap="round"/>`);
  const candles = svgEl({ width: 18, height: 12, "aria-hidden": "true" }, `<rect x="2" y="2" width="5" height="8" rx="1" fill="var(--cvd-up)"/><rect x="11" y="2" width="5" height="8" rx="1" fill="var(--cvd-dn)"/>`);
  const legend = h("div", { class: "cvd-legend" },
    legItem(candles, "All trades (up / down)"),
    CVD_LINES.map(([k, name, col, dash]) => legItem(sw(col, dash),
      name + (k === "big" ? " (" + [c.es ? `ES ≥ ${c.es_big || 20}` : null, c.spy ? `SPY ≥ ${(c.spy_big / 1000).toFixed(0)}k sh` : null,
        c.opt ? `options ≥ ${c.opt_big}` : null].filter(Boolean).join(", ") + ")" : ""))),
    legItem(svgEl({ width: 14, height: 12, "aria-hidden": "true" }, `<path d="M7 1 L13 11 L1 11 Z" fill="var(--muted)"/>`), "price and CVD disagree"),
    legItem(svgEl({ width: 26, height: 12, "aria-hidden": "true" }, `<path d="M6 1 L11 6 L6 11 L1 6 Z" fill="var(--cvd-up)"/><path d="M20 1 L25 6 L20 11 L15 6 Z" fill="var(--cvd-dn)"/>`),
      "heavy options buying / selling, SPX not yet following (H15)"),
    legItem(svgEl({ width: 30, height: 10, "aria-hidden": "true" }, `<rect x="0" y="1" width="9" height="8" rx="1" fill="var(--cvd-up)"/><rect x="10.5" y="1" width="9" height="8" rx="1" fill="var(--cvd-dn)"/><rect x="21" y="1" width="9" height="8" rx="1" fill="var(--line2)"/>`),
      "top strip: ES, SPY, options all up / down / mixed"),
    untestedTag());
  const ev = cvdScan(c), B = cvdBuckets(c, CVD_TF.tf);
  const main = chartBox(c, B, ev, "cvd");
  // "More charts": separate from the main chart, each opens its own card further down.
  const cards = h("div", { class: "cvd-cards" });
  const togs = CVD_EXTRAS.map(x => h("button", { type: "button", class: "cvd-tog", "aria-pressed": String(!!CVD_EXTRA[x.key]), "aria-controls": "cvd-card-" + x.key,
    onclick: e => { CVD_EXTRA[x.key] = !CVD_EXTRA[x.key]; store("cvd_extra", JSON.stringify(CVD_EXTRA));
      e.currentTarget.setAttribute("aria-pressed", String(CVD_EXTRA[x.key])); fillCards(); if (CVD_EXTRA[x.key]) {
        const card = document.getElementById("cvd-card-" + x.key);
        if (card) card.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "nearest" }); } } },
    h("span", { class: "plus", "aria-hidden": "true" }, "+"), x.name));
  function fillCards() {
    cards.replaceChildren(...CVD_EXTRAS.filter(x => CVD_EXTRA[x.key]).map(x => h("div", { class: "cvd-card", id: "cvd-card-" + x.key },
      h("div", { class: "cvd-card-h" }, h("div", {}, h("h3", {}, x.name), h("div", { class: "sub" }, x.sub)),
        h("div", { style: "display:flex;align-items:center;gap:8px" }, untestedTag(),
          h("button", { type: "button", class: "cvd-x", "aria-label": "Close " + x.name, onclick: () => {
            CVD_EXTRA[x.key] = false; store("cvd_extra", JSON.stringify(CVD_EXTRA));
            togs.find(t => t.getAttribute("aria-controls") === "cvd-card-" + x.key).setAttribute("aria-pressed", "false"); fillCards(); } }, "×"))),
      chartBox(c, B, ev, x.key),
      h("details", { class: "cvd-explain", open: "" }, h("summary", {}, x.what), ...(x.key === "decay" ? decayExplain() : imbExplain())))));
  }
  fillCards();
  const more = h("div", { class: "cvd-more" },
    h("div", {}, h("div", { class: "cvd-more-t" }, "More charts"), h("div", { class: "sub" }, "Open below, same day and candle size")), h("div", { class: "cvd-togs" }, togs));
  const note = h("div", { class: "fread-note", style: "margin-top:14px" },
    "Each trade is compared with the quote just before it (at the mid: the last price change decides), not guessed from a candle's colour. " +
    "Options count in deltas (contracts × delta × 100, SPX-share equivalents), multi-leg spreads left out. " +
    (opts.past ? cvdSourceNote(c) : "Limits: live SPY condition flags aren't mapped yet, so late or odd-lot SPY prints can't be dropped; options cover the contracts the collector streams (nearest the money). ") +
    `Scan list: "absorption" = a 5-minute CVD change at least ${SCAN.cvdK}× its typical size (the prior hour) while price moved less than half its typical 5-minute move the same way (or the other way). ` +
    (c.note || "Display only, never a buy or sell signal."));
  return [head, h("div", { class: "cvd-bar" }, tf), legend, main, more, cards, scanList(c, ev), hlrList(c), note];
}

function chartBox(c, B, ev, mode) {
  const box = h("div", { class: "cvd-chartbox" }), tip = h("div", { class: "mono cvd-tip", role: "status" });
  const touch = matchMedia("(pointer: coarse)").matches;
  const hint = h("span", { class: "cvd-zhint" }, touch ? "Pinch to zoom · double-tap to zoom in or out" : "Ctrl + scroll or double-click to zoom");
  const reset = h("button", { type: "button", class: "cvd-zreset", onclick: () => svg._reset() }, "Reset zoom");
  const bar = h("div", { class: "cvd-zbar" }, hint, reset);
  const svg = svgCvd(c, B, tip, ev, mode, z => { bar.classList.toggle("zoomed", z); });
  box.append(svg, tip, bar);
  return box;
}

function imbExplain() {
  const p = t => h("p", {}, t);
  return [
    p("CVD tells you how much more was bought than sold. It doesn't tell you how much traded in total. A CVD rise of 10,000 means " +
      "something very different if 12,000 traded in that candle (almost all buying) than if 500,000 traded (a near tie)."),
    p("Imbalance divides the two: the candle's CVD change ÷ everything that traded in it. +1 = every trade was a buy at the ask, " +
      "−1 = every trade was a sell at the bid, 0 = buying and selling matched. +0.30 means buys beat sells by 30% of the candle's volume."),
    p("So a tall bar means the trading was one-sided, whatever the size. A short bar in a busy candle means a lot traded but neither side won. " +
      "Trades at the mid that couldn't be given a side count in the volume, so they pull it toward zero."),
    p("It is drawn as bars, not candles: it is one number per candle (that candle's buying vs selling), not a running total, so there is no open and close to draw. " +
      "Bars from 1-minute candles jump around a lot; 5 or 15 minutes are easier to read."),
    p("Options count in deltas, like their CVD. It has not been tested against what price did next: a display, not a buy or sell signal.")];
}

function decayExplain() {
  const p = t => h("p", {}, t);
  return [
    p("Normal CVD keeps a running total from the open: every buy at the ask adds, every sell at the bid subtracts, and nothing is ever forgotten. " +
      "By the afternoon it mostly shows what happened in the morning, so a big push at 10:00 can hide what buyers and sellers are doing now."),
    p(`Decaying CVD lets old trades fade. Each trade counts in full when it happens, then its weight halves every ${HALF_LIFE} minutes: ` +
      `half after ${HALF_LIFE} minutes, a quarter after ${2 * HALF_LIFE}, about 2% after an hour. What's left is the pressure of roughly the last ${HALF_LIFE}–${2 * HALF_LIFE} minutes.`),
    p("Above zero: buyers have been the more aggressive side lately. Below zero: sellers. The further from zero, the stronger the recent push."),
    p("It drifts back toward zero on its own when trading goes quiet. So a candle moving toward zero means the recent push is fading, " +
      "not that the other side has taken over. Crossing zero means the recent pressure has actually switched sides."),
    p("Candles: open = the value when the candle starts, close = when it ends (green if it rose, red if it fell), wicks = the furthest the trades pushed it inside the candle."),
    p("It is the same trades as the normal CVD, weighted differently. It has not been tested against what price did next: a display, not a buy or sell signal.")];
}

function cvdSourceNote(c) {
  const s = c.sources || {}, name = { thetadata: "ThetaData", collector: "the live collector", massive: "Massive", alpaca: "Alpaca (late and odd-lot prints dropped)" };
  return "Data: " + [s.opt ? `options and SPX from ${name[s.opt]}` : null, s.es ? `ES from ${name[s.es]} (no true aggressor flag, so its side is inferred the same way)` : null,
    s.spy ? `SPY from ${name[s.spy]}` : null].filter(Boolean).join("; ") + ". ";
}

function scanList(c, ev) {
  const n = k => ev.filter(e => e.kind === k).length, nd = ev.filter(e => e.kind.startsWith("div")).length,
    ncu = ev.filter(e => e.kind.startsWith("cu_")).length;
  const wrap = h("div", { class: "cvd-sec" },
    h("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" },
      h("div", { class: "cvd-sec-t" }, "Scan · every minute"),
      h("div", { class: "sub", style: "font-size:12px" }, `${ncu} options-flow-ahead (H15) · ${n("buyer")} buyer absorption · ${n("seller")} seller absorption · ${nd} divergences`)),
    h("div", { class: "sub", style: "font-size:12px;margin-top:4px" },
      "◆ Options-flow-ahead (H15): on the 255 past days SPX moved on in the flow's direction a bit more often than not over the next 15 minutes (about 55%; days already looked at). " +
      "It is being tested on live days from Dec 22; untested until then, not a signal." + (c.catchup_live ? " Live marks use the streamed contracts only; the after-close chart is the one that counts." : "")),
    h("div", { class: "sub", style: "font-size:12px;margin-top:4px" },
      "Tested on 255 past days (engine absorption-check): none of these predict the next move. After \u201cseller absorption\u201d price more often kept falling. A record of the minute, not a signal."));
  if (!ev.length) { wrap.append(h("div", { class: "sub", style: "font-size:12px;margin-top:6px" }, "Nothing flagged yet.")); return wrap; }
  const fmtP = (line, v) => v === null || v === undefined ? "" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2);
  const dot = k => h("span", { "aria-hidden": "true", style: `display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:8px;` +
    (k === "cu_up" ? "background:var(--cvd-up);transform:rotate(45deg)" : k === "cu_dn" ? "background:var(--cvd-dn);transform:rotate(45deg)" : "background:var(--muted)") });
  wrap.append(h("div", { class: "scroll", style: "max-height:240px;overflow-y:auto;margin-top:6px" },
    h("table", { class: "cvd-tbl", style: "width:100%;border-collapse:collapse;font-size:12.5px;min-width:480px" },
      h("tbody", {}, ev.slice().reverse().map(e => h("tr", {},
        h("td", { class: "mono", style: "padding:5px 8px 5px 0;border-bottom:1px solid var(--line);white-space:nowrap" }, t12(c.times[e.i])),
        h("td", { style: "padding:5px 8px;border-bottom:1px solid var(--line);white-space:nowrap" }, LINE_NAME[e.line]),
        h("td", { style: "padding:5px 8px;border-bottom:1px solid var(--line)" }, dot(e.kind), EV_TEXT[e.kind]),
        h("td", { class: "mono", style: "padding:5px 0 5px 8px;border-bottom:1px solid var(--line);text-align:right;color:var(--muted);white-space:nowrap" },
          e.dc !== undefined ? `CVD ${kfmt(e.dc)} · ${PRICE_NAME[e.line]} ${fmtP(e.line, e.dp)} (5 min)` : "")))))));
  return wrap;
}

// Hidden liquidity (SPY): shares traded at a price / the largest size ever shown there. 3 or more = more traded than
// was ever displayed (an iceberg or a reloading order). Display only, untested.
function hlrList(c) {
  if (!c.spy) return h("span");
  const rows = c.spy_hlr || [];
  const wrap = h("div", { class: "cvd-sec" },
    h("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" },
      h("div", { class: "cvd-sec-t" }, "Hidden liquidity · SPY price levels"),
      untestedTag()),
    h("div", { class: "sub", style: "font-size:12px;margin-top:4px" },
      `Shares traded at a price ÷ the largest size ever shown there today. ${c.spy_hlr_levels ?? 0} level${c.spy_hlr_levels === 1 ? "" : "s"} at 3× or more` +
      (c.spy_hlr_levels > rows.length ? ` (top ${rows.length} shown)` : "") + ". Shown sizes are the best bid/offer only, so this overstates hidden size."));
  if (!rows.length) { wrap.append(h("div", { class: "sub", style: "font-size:12px;margin-top:6px" }, c.spy_hlr ? "No level at 3× or more." : "Needs quote sizes (rebuild this day's chart).")); return wrap; }
  const td = (v, right) => h("td", { class: right ? "mono" : "", style: `padding:5px 8px;border-bottom:1px solid var(--line);${right ? "text-align:right;" : ""}white-space:nowrap` }, v);
  const n = v => v.toLocaleString("en-US");
  wrap.append(h("div", { class: "scroll", style: "margin-top:6px" }, h("table", { class: "cvd-tbl", style: "width:100%;border-collapse:collapse;font-size:12.5px;min-width:360px" },
    h("thead", {}, h("tr", {}, ["SPY price", "Shares traded", "Most ever shown", "Ratio"].map((x, i) =>
      h("th", { class: "sub", style: `padding:4px 8px;font-weight:500;font-size:11.5px;text-align:${i ? "right" : "left"}` }, x)))),
    h("tbody", {}, rows.map(r => h("tr", {}, h("td", { class: "mono", style: "padding:5px 8px;border-bottom:1px solid var(--line)" }, r.px.toFixed(2)), td(n(r.vol), true), td(n(r.shown), true), td(r.hlr.toFixed(1) + "×", true)))))));
  return wrap;
}

// ---- Zoom (all CVD charts share it, kept in minutes so changing candle size keeps the zoom). null = the whole day.
const CVD_VIEW = { v: null };
let cvdClipN = 0;
const ease3 = t => 1 - Math.pow(1 - t, 3);

function svgCvd(c, B, tip, ev = [], mode = "cvd", zbar = null) {
  const narrow = window.innerWidth < 700, W = narrow ? 420 : 960, L = narrow ? 50 : 64, R = 8;
  const tf = CVD_TF.tf, nAll = Math.max(1, Math.ceil(c.times.length / tf)), nMin = nAll * tf, pw = W - L - R;
  const minSpan = Math.min(nMin, Math.max(8 * tf, 20));
  const dv = mode === "decay", iv = mode === "imb", main = mode === "cvd";
  const dk = k => dv ? k + "_d" : k,
    dt = t => dv ? `Decaying ${t} · ${HALF_LIFE}-min half-life` : iv ? `${t.replace(/ CVD.*/, "")} imbalance: CVD change ÷ volume` : t;
  const panels = [{ key: "spx", title: "SPX", h: main ? 130 : 96, fmt: v => v.toFixed(0) }];
  if (c.es && c.es_px && main) panels.push({ key: "es_px", title: "ES (front month)", h: 110, fmt: v => v.toFixed(0) });
  if (c.es) panels.push({ key: dk("es"), title: dt("ES CVD (contracts)"), h: 120, cvd: true, base: "es" });
  if (c.spy) panels.push({ key: dk("spy"), title: dt("SPY CVD (shares)"), h: 130, cvd: true, base: "spy" });
  if (c.opt) panels.push({ key: dk("opt"), title: dt("SPXW 0DTE CVD (deltas)"), h: 130, cvd: true, base: "opt" });
  const GAP = 28, AX = 22, hasAgree = main && B.some(b => b.agree !== null);
  let yy0 = 20; const stripY = yy0; if (hasAgree) yy0 += 8 + GAP;
  for (const p of panels) { p.y0 = yy0; yy0 += p.h + GAP; }
  const H = yy0 - GAP + AX, clip = "cvdclip" + (++cvdClipN);
  const label = dv ? "Decaying CVD" : iv ? "Imbalance" : "CVD";
  const svg = svgEl({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${label} chart, ${tf}-minute candles: ` + panels.map(p => p.title).join(", "),
    style: "width:100%;height:auto;display:block;touch-action:pan-y;-webkit-user-select:none;user-select:none" }, "");
  const STYLE = `<style>.cvd-t{fill:var(--muted);font:600 12px var(--sans)}.cvd-u{fill:var(--gold);font-weight:600}.cvd-a{fill:var(--faint);font:10.5px var(--mono)}</style>` +
    `<defs><clipPath id="${clip}"><rect x="${L}" y="0" width="${pw}" height="${H}"/></clipPath></defs>`;

  let a = 0, span = nAll, slot = pw / nAll;                 // the view, in candles
  const xp = k => L + (k - a + 0.5) * slot;
  const yr = new Map();                                     // each panel's shown price range, eased toward the target
  const f1 = v => v.toFixed(1);

  function target(p, k0, k1) {
    if (p.cvd && iv) return null;
    let lo = Infinity, hi = -Infinity;
    for (let k = k0; k <= k1; k++) { const q = B[k] && B[k][p.key]; if (!q) continue;
      for (const v of [q.h, q.l, q.o, q.c, p.cvd && main ? q.big : null, p.cvd && main ? q.small : null])
        if (v !== null && v !== undefined && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
    if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
    if (p.cvd && !CVD_VIEW.v) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }   // the zero line on the whole day; zoomed, fit the candles
    if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.06;
    return { lo: lo - pad, hi: hi + pad };
  }

  function paint(smooth) {
    const v = CVD_VIEW.v;
    a = v ? v.m0 / tf : 0; span = v ? (v.m1 - v.m0) / tf : nAll; slot = pw / span;
    const k0 = Math.max(0, Math.floor(a) - 1), k1 = Math.min(B.length - 1, Math.ceil(a + span) + 1);
    const bw = Math.max(1, Math.min(narrow ? 16 : 18, slot * 0.7)), parts = [], clipped = [];
    let more = false;
    if (hasAgree) {
      parts.push(`<text x="${L}" y="${stripY - 6}" class="cvd-t">ES · SPY · options agree? <tspan class="cvd-u">untested</tspan></text>`);
      const d = { up: "", dn: "", mid: "" };
      for (let k = k0; k <= k1; k++) { const g = B[k] && B[k].agree; if (g === null || g === undefined) continue;
        d[g > 0 ? "up" : g < 0 ? "dn" : "mid"] += `M${f1(L + (k - a) * slot + 0.5)} ${stripY}h${f1(Math.max(0.5, slot - 1))}v8h${f1(-Math.max(0.5, slot - 1))}Z`; }
      clipped.push(`<path d="${d.up}" fill="var(--cvd-up)"/><path d="${d.dn}" fill="var(--cvd-dn)"/><path d="${d.mid}" fill="var(--line2)"/>`);
    }
    for (const p of panels) {
      const y0 = p.y0;
      parts.push(`<text x="${L}" y="${y0 - 8}" class="cvd-t">${p.title}</text>`);
      if (p.cvd && iv) {                                     // imbalance: bars on a fixed −1..+1 scale (untested)
        const ys = v => y0 + p.h / 2 - Math.max(-1, Math.min(1, v)) * p.h / 2;
        for (const v of [1, 0.5, -0.5, -1])
          parts.push(`<line x1="${L}" x2="${W - R}" y1="${f1(ys(v))}" y2="${f1(ys(v))}" stroke="var(--line)"/>` +
            `<text x="${L - 6}" y="${f1(ys(v) + 4)}" text-anchor="end" class="cvd-a">${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(v % 1 ? 1 : 0)}</text>`);
        parts.push(`<line x1="${L}" x2="${W - R}" y1="${f1(ys(0))}" y2="${f1(ys(0))}" stroke="var(--line2)"/>`,
          `<text x="${L - 6}" y="${f1(ys(0) + 4)}" text-anchor="end" class="cvd-a">0</text>`);
        let up = "", dn = "";
        for (let k = k0; k <= k1; k++) { const q = B[k] && B[k][p.base], v = q ? q.imb : null;
          if (v === null || v === undefined || !Number.isFinite(v)) continue;
          const y = ys(v), t = Math.min(y, ys(0)), hh = Math.max(0.5, Math.abs(y - ys(0)));
          const s = `M${f1(xp(k) - bw / 2)} ${f1(t)}h${f1(bw)}v${f1(hh)}h${f1(-bw)}Z`;
          if (v >= 0) up += s; else dn += s; }
        clipped.push(`<path d="${up}" fill="var(--cvd-up)"/><path d="${dn}" fill="var(--cvd-dn)"/>`);
        continue;
      }
      const tg = target(p, Math.max(0, Math.floor(a)), Math.min(B.length - 1, Math.ceil(a + span) - 1));   // fit what's on screen
      let cur = yr.get(p.key);
      if (!smooth || !cur) cur = { ...tg };
      else {
        const r = tg.hi - tg.lo;
        cur = { lo: cur.lo + (tg.lo - cur.lo) * 0.3, hi: cur.hi + (tg.hi - cur.hi) * 0.3 };
        if (Math.abs(cur.lo - tg.lo) < r * 0.002 && Math.abs(cur.hi - tg.hi) < r * 0.002) cur = { ...tg }; else more = true;
      }
      yr.set(p.key, cur);
      const { lo, hi } = cur, pad = (hi - lo) * 0.06 / 1.12;
      const yy = v => y0 + p.h - (v - lo) / (hi - lo) * p.h;
      for (const v of [lo + pad, (lo + hi) / 2, hi - pad])
        parts.push(`<line x1="${L}" x2="${W - R}" y1="${f1(yy(v))}" y2="${f1(yy(v))}" stroke="var(--line)"/>` +
          `<text x="${L - 6}" y="${f1(yy(v) + 4)}" text-anchor="end" class="cvd-a">${p.cvd ? kfmt(v) : p.fmt(v)}</text>`);
      if (p.cvd && lo < 0 && hi > 0) parts.push(`<line x1="${L}" x2="${W - R}" y1="${f1(yy(0))}" y2="${f1(yy(0))}" stroke="var(--line2)"/>`);
      const s = { wu: "", wd: "", bu: "", bd: "" };           // candles as four paths: fast to redraw while zooming
      for (let k = k0; k <= k1; k++) {
        const q = B[k] && B[k][p.key]; if (!q || q.o === null || q.c === null || q.o === undefined || q.c === undefined) continue;
        const up = q.c >= q.o, x = xp(k);
        if (q.h !== null && q.l !== null) s[up ? "wu" : "wd"] += `M${f1(x)} ${f1(yy(q.h))}V${f1(yy(q.l))}`;
        const top = yy(Math.max(q.o, q.c)), bot = yy(Math.min(q.o, q.c));
        s[up ? "bu" : "bd"] += `M${f1(x - bw / 2)} ${f1(top)}h${f1(bw)}v${f1(Math.max(1, bot - top))}h${f1(-bw)}Z`;
      }
      clipped.push(`<path d="${s.wu}" stroke="var(--cvd-up)" fill="none"/><path d="${s.wd}" stroke="var(--cvd-dn)" fill="none"/>` +
        `<path d="${s.bu}" fill="var(--cvd-up)"/><path d="${s.bd}" fill="var(--cvd-dn)"/>`);
      if (p.cvd && main) for (const [k, , col, dash] of CVD_LINES.slice().reverse()) {
        let d = "", pen = false;
        for (let i = k0; i <= k1; i++) { const v = B[i] && B[i][p.key] ? B[i][p.key][k] : null; if (v === null || v === undefined) { pen = false; continue; }
          d += (pen ? "L" : "M") + f1(xp(i)) + " " + f1(yy(v)); pen = true; }
        clipped.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="${dash}" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`);
      }
      if (p.key === "spx" || p.key === "opt" || p.key === "opt_d") {   // H15 marks (untested)
        const seen = new Set();
        for (const m of c.catchup || []) {
          const k = Math.floor(m.i / tf), b = B[k]; if (k < k0 || k > k1 || !b || !b[p.key] || seen.has(k + ":" + m.dir)) continue;
          seen.add(k + ":" + m.dir);
          const q = b[p.key], up = m.dir > 0, x = xp(k), y = up ? yy(q.l ?? q.c) + 11 : yy(q.h ?? q.c) - 11;
          clipped.push(`<path d="M${f1(x)} ${f1(y - 6)} L${f1(x + 6)} ${f1(y)} L${f1(x)} ${f1(y + 6)} L${f1(x - 6)} ${f1(y)} Z" fill="${up ? "var(--cvd-up)" : "var(--cvd-dn)"}" stroke="var(--panel)" stroke-width="1.5"><title>${t12(c.times[m.i])} heavy options ${up ? "buying" : "selling"}, SPX hasn't followed yet (H15, untested)</title></path>`);
        }
      }
      if (p.cvd) {
        const seen = new Set();
        for (const m of (c.div || []).filter(m => m.line === p.base)) {
          const k = Math.floor(m.i / tf), b = B[k]; if (k < k0 || k > k1 || !b || !b[p.key] || seen.has(k + ":" + m.dir)) continue;
          seen.add(k + ":" + m.dir);
          const x = xp(k), up = m.dir > 0, y = up ? yy(b[p.key].l) : yy(b[p.key].h);
          const a2 = up ? y + 4 : y - 4, e = up ? y + 12 : y - 12;
          clipped.push(`<path d="M${f1(x)} ${f1(a2)} L${f1(x - 5)} ${f1(e)} L${f1(x + 5)} ${f1(e)} Z" fill="var(--muted)" stroke="var(--panel)" stroke-width="1.5"><title>${t12(c.times[m.i])} ${up ? "price lower, CVD higher" : "price higher, CVD lower"} (untested)</title></path>`);
        }
      }
    }
    // time labels: a step that fits the zoom (about 4 on a phone, 8 on a computer)
    const want = narrow ? 4 : 8, spanMin = span * tf;
    const step = [5, 10, 15, 30, 60, 120].find(s => spanMin / s <= want) || 120;
    const m0 = a * tf, m1 = m0 + spanMin;
    for (let m = Math.ceil(m0 / step) * step; m <= m1; m += step) {
      if (m >= c.times.length) break;
      const x = L + (m / tf - a) * slot;
      if (x < L + 14 || x > W - R - 14) continue;
      parts.push(`<text x="${f1(x)}" y="${H - 6}" text-anchor="middle" class="cvd-a">${t12(c.times[m]).replace(/:00 /, " ")}</text>`);
    }
    svg.innerHTML = STYLE + parts.join("") + `<g clip-path="url(#${clip})">${clipped.join("")}` +
      `<rect class="cvd-xh" x="0" y="12" width="${f1(Math.max(1, slot))}" height="${H - AX - 12}" fill="var(--ink)" opacity="0" rx="2"/></g>`;
    xh = svg.querySelector(".cvd-xh");
    if (shown >= 0) { xh.setAttribute("x", f1(L + (shown - a) * slot)); xh.setAttribute("opacity", ".07"); }
    if (zbar) zbar(!!CVD_VIEW.v);
    return more;
  }

  let frame = 0, xh = null, shown = -1;
  const redraw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (paint(true)) redraw(); }); };

  // ---- the tooltip (as before)
  const show = (k, r, cy) => {
    const b = B[k];
    shown = k;
    xh.setAttribute("x", f1(L + (k - a) * slot)); xh.setAttribute("width", f1(Math.max(1, slot))); xh.setAttribute("opacity", ".07");
    const row = (lab, v) => `<div class="cvd-row"><span>${lab}</span><span>${v}</span></div>`;
    const chg = q => q && q.o !== null && q.c !== null && q.o !== undefined ? ` (${kfmt(q.c - q.o)})` : "";
    let t = `<div class="cvd-tip-h">${t12r(b.t0, b.t1)} ET</div>`;
    for (const [key, lab] of [["spx", "SPX"], ["es_px", "ES"]]) if (b[key] && b[key].c !== null && (main || key === "spx"))
      t += row(`${lab} O / H / L / C`, [b[key].o, b[key].h, b[key].l, b[key].c].map(v => v === null ? "–" : v.toFixed(2)).join(" / "));
    for (const [key, lab] of [["es", "ES"], ["spy", "SPY"], ["opt", "Options"]]) if (b[key]) {
      if (main) t += row(`${lab} CVD`, kfmt(b[key].c) + chg(b[key])) + row(`${lab} big / small`, `${kfmt(b[key].big)} / ${kfmt(b[key].small)}`);
      if (dv && b[key + "_d"]) t += row(`${lab} decaying CVD`, kfmt(b[key + "_d"].c) + chg(b[key + "_d"]));
      if (iv) t += row(`${lab} imbalance`, b[key].imb === null || b[key].imb === undefined ? "–" : (b[key].imb >= 0 ? "+" : "−") + Math.abs(b[key].imb).toFixed(2));
    }
    if (main && b.agree !== null) t += row("CVDs agree? (untested)", b.agree > 0 ? "all up" : b.agree < 0 ? "all down" : "mixed");
    if (main) for (const e of ev.filter(e => e.i >= b.j && e.i <= b.e))
      t += `<div class="cvd-tip-ev">${t12(c.times[e.i])} ${LINE_NAME[e.line]}: ${EV_TEXT[e.kind]} (untested)</div>`;
    tip.innerHTML = t; tip.classList.add("on");
    const px = xp(k) / W * r.width, tw = tip.offsetWidth;
    if (narrow) { tip.style.left = "0"; tip.style.right = "0"; tip.style.top = (r.height + 6) + "px"; tip.classList.add("wide"); }
    else { tip.style.left = Math.max(0, Math.min(r.width - tw, px + 14 + tw > r.width ? px - tw - 14 : px + 14)) + "px";
      tip.style.top = Math.max(0, Math.min(r.height - tip.offsetHeight, cy - r.top - tip.offsetHeight / 2)) + "px"; }
  };
  const hide = () => { shown = -1; tip.classList.remove("on"); if (xh) xh.setAttribute("opacity", "0"); };
  const svgX = (cx, r) => (cx - r.left) * W / r.width;
  const candleAt = (cx, r) => Math.max(0, Math.min(B.length - 1, Math.floor((svgX(cx, r) - L) / slot + a)));
  let raf = 0;
  const tipAt = (cx, cy) => { if (!B.length) return; cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { const r = svg.getBoundingClientRect(); show(candleAt(cx, r), r, cy); }); };

  // ---- zooming
  const view = () => CVD_VIEW.v || { m0: 0, m1: nMin };
  const setView = (m0, s) => {
    s = Math.max(minSpan, Math.min(nMin, s));
    if (s >= nMin - 0.01) CVD_VIEW.v = null;
    else { m0 = Math.max(0, Math.min(nMin - s, m0)); CVD_VIEW.v = { m0, m1: m0 + s }; }
    redraw();
  };
  const minAt = (cx, r) => ((svgX(cx, r) - L) / slot + a) * tf;     // the minute under a screen point
  let anim = 0;
  const stopAnim = () => { cancelAnimationFrame(anim); anim = 0; };
  const animateTo = (m0, s) => {                                   // a short glide instead of a jump
    stopAnim();
    const v = view(), f0 = v.m0, s0 = v.m1 - v.m0, t0 = performance.now(), dur = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260;
    const stepA = now => { const t = dur ? Math.min(1, (now - t0) / dur) : 1, e = ease3(t);
      setView(f0 + (m0 - f0) * e, s0 + (s - s0) * e);
      if (t < 1) anim = requestAnimationFrame(stepA); else { anim = 0; done(); } };
    anim = requestAnimationFrame(stepA);
  };
  const toggleAt = (cx, r) => {                                    // double-tap: zoom in there, or back out
    if (CVD_VIEW.v) { animateTo(0, nMin); return; }
    const m = minAt(cx, r), s = Math.max(minSpan, nMin / 3.5), f = (svgX(cx, r) - L) / pw;
    animateTo(m - f * s, s);
  };
  const done = () => dispatchEvent(new CustomEvent("cvd-view", { detail: svg }));   // the other CVD charts follow
  const onView = e => { if (!svg.isConnected) { removeEventListener("cvd-view", onView); return; } if (e.detail !== svg) redraw(); };
  addEventListener("cvd-view", onView);

  const pts = new Map();
  let g = null, lastTap = { t: 0, x: 0 }, press = 0;
  const pinchInfo = () => { const [p1, p2] = [...pts.values()]; return { d: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, x: (p1.x + p2.x) / 2 }; };
  svg.addEventListener("pointerdown", e => {
    stopAnim(); if (g && g.fling) { cancelAnimationFrame(g.fling); g = null; }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = svg.getBoundingClientRect();
    if (pts.size === 2) {                                           // two fingers: pinch (and move sideways at the same time)
      clearTimeout(press); hide();
      const { d, x } = pinchInfo(), v = view();
      g = { type: "pinch", d0: d, s0: v.m1 - v.m0, anchor: minAt(x, r) };
      return;
    }
    if (pts.size > 2) return;
    try { svg.setPointerCapture(e.pointerId); } catch (x) { }
    const touch = e.pointerType !== "mouse";
    if (CVD_VIEW.v && (touch || e.button === 0)) {                    // zoomed: drag pans; hold still to read candles
      const v = view();
      g = { type: "pan", x0: e.clientX, y0: e.clientY, m0: v.m0, s: v.m1 - v.m0, moved: false, hist: [[performance.now(), e.clientX]] };
      if (touch) press = setTimeout(() => { if (g && g.type === "pan" && !g.moved) { g.type = "scrub"; if (navigator.vibrate) navigator.vibrate(8); tipAt(e.clientX, e.clientY); } }, 350);
      else tipAt(e.clientX, e.clientY);
    } else { g = { type: "scrub", x0: e.clientX, y0: e.clientY, moved: false }; tipAt(e.clientX, e.clientY); }
  });
  svg.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) { if (e.pointerType === "mouse") tipAt(e.clientX, e.clientY); return; }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = svg.getBoundingClientRect();
    if (g && g.type === "pinch" && pts.size === 2) {
      const { d, x } = pinchInfo(), s = Math.max(minSpan, Math.min(nMin, g.s0 * g.d0 / d)), f = (svgX(x, r) - L) / pw;
      setView(g.anchor - f * s, s);
      return;
    }
    if (!g) return;
    if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 8) g.moved = true;
    if (g.type === "pan") {
      if (!g.moved) return;
      clearTimeout(press); hide();
      const perMin = pw / g.s * r.width / W;                         // screen pixels per minute
      setView(g.m0 - (e.clientX - g.x0) / perMin, g.s);
      g.hist.push([performance.now(), e.clientX]); if (g.hist.length > 6) g.hist.shift();
    } else tipAt(e.clientX, e.clientY);
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId); clearTimeout(press);
    const r = svg.getBoundingClientRect();
    if (g && g.type === "pinch") {
      if (pts.size === 1) {                                           // one finger left down: carry on panning from here
        const [p] = [...pts.values()], v = view();
        g = CVD_VIEW.v ? { type: "pan", x0: p.x, y0: p.y, m0: v.m0, s: v.m1 - v.m0, moved: true, hist: [[performance.now(), p.x]] } : null;
      } else g = null;
      done(); return;
    }
    if (pts.size) return;
    const was = g; g = null;
    if (e.type === "pointercancel") { hide(); return; }
    if (was && !was.moved) {                                          // a tap: two quick taps toggle the zoom
      const now = performance.now();
      if (now - lastTap.t < 320 && Math.abs(e.clientX - lastTap.x) < 30) { lastTap.t = 0; hide(); toggleAt(e.clientX, r); return; }
      lastTap = { t: now, x: e.clientX };
    }
    if (e.pointerType !== "mouse") hide();
    if (was && was.type === "pan" && was.moved) {                    // let go while moving: glide a little, then stop
      const h0 = was.hist[0], h1 = was.hist[was.hist.length - 1], dtm = h1[0] - h0[0];
      const perMin = pw / was.s * r.width / W;
      let vel = dtm > 0 && performance.now() - h1[0] < 80 ? (h1[1] - h0[1]) / dtm / perMin : 0;   // minutes per ms
      if (Math.abs(vel) * 16 < 0.05 || matchMedia("(prefers-reduced-motion: reduce)").matches) { done(); return; }
      let tPrev = performance.now();
      const fl = { type: "fling" };
      const stepF = now => { const dtf = now - tPrev; tPrev = now;
        const v = view(); setView(v.m0 - vel * dtf, v.m1 - v.m0); vel *= Math.pow(0.94, dtf / 16);
        const nv = view(); if (Math.abs(vel) * 16 < 0.02 || nv.m0 <= 0 || nv.m1 >= nMin) { g = null; done(); return; }
        fl.fling = requestAnimationFrame(stepF); };
      fl.fling = requestAnimationFrame(stepF); g = fl;
    } else done();
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !pts.size) { cancelAnimationFrame(raf); hide(); } });
  svg.addEventListener("dblclick", e => { e.preventDefault(); });
  svg.addEventListener("wheel", e => {                               // computer: Ctrl + scroll (or a trackpad pinch) zooms, sideways scroll pans
    if (!e.ctrlKey && !(CVD_VIEW.v && Math.abs(e.deltaX) > Math.abs(e.deltaY))) return;
    e.preventDefault(); stopAnim();
    const r = svg.getBoundingClientRect(), v = view(), s0 = v.m1 - v.m0;
    if (e.ctrlKey) { const s = Math.max(minSpan, Math.min(nMin, s0 * Math.exp(e.deltaY * 0.01))), m = minAt(e.clientX, r), f = (svgX(e.clientX, r) - L) / pw;
      setView(m - f * s, s); }
    else setView(v.m0 + e.deltaX / (pw / s0 * r.width / W), s0);
    clearTimeout(svg._wt); svg._wt = setTimeout(done, 200);
  }, { passive: false });
  svg._reset = () => animateTo(0, nMin);
  paint(false);
  return svg;
}


// ---- Charm map (display only, untested): time across, SPX level up the side; each cell = dollars dealers would buy
// (green) or sell (red) over the next 30 minutes from time decay alone, if SPX were at that level then. White line = SPX.
function charmBox(c, onCol) {
  const m = c.charm;
  if (!m || !m.flow || !m.flow.length) return h("div", { class: "empty", style: "margin-top:8px" },
    c.sources ? "No charm map for this day yet. On the PC run:  engine cvd-history" : "The charm map starts once the session has open interest and a few minutes of trades.");
  const box = h("div", { class: "cvd-chartbox" }), tip = h("div", { class: "mono cvd-tip", role: "status" });
  box.append(svgCharm(c, m, tip, onCol), tip, charmScale(m));
  return box;
}
function charmMax(m) {
  const a = m.flow.flat().filter(v => v !== null && Number.isFinite(v)).map(Math.abs).sort((x, y) => x - y);
  return a.length ? Math.max(1, a[Math.floor(a.length * 0.98)]) : 1;          // 98th percentile, so one spike can't wash out the rest
}
const mfmt = v => v === null || v === undefined ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + "$" + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(2) + "B" : Math.abs(v).toFixed(0) + "M");
function charmScale(m) {
  const mx = charmMax(m);
  return h("div", { class: "cvd-scale" },
    h("span", {}, "dealers sell " + mfmt(-mx)), h("span", { class: "bar", "aria-hidden": "true" }), h("span", {}, "buy " + mfmt(mx)),
    h("span", { class: "sub", style: "margin-left:auto" }, "next 30 min · 5-min columns · 5-pt rows"));
}
function svgCharm(c, m, tip, onCol) {
  const narrow = window.innerWidth < 700, W = narrow ? 420 : 960, L = narrow ? 50 : 64, R = 8, T = 10, AX = 22;
  const nMin = c.times.length, pw = W - L - R, xm = i => L + (i + 0.5) / nMin * pw;
  const lv = m.levels, nL = lv.length, H0 = narrow ? Math.max(220, nL * 7) : Math.max(300, Math.min(520, nL * 9)), cellH = H0 / nL;
  const yl = v => T + (lv[nL - 1] + 2.5 - v) / (lv[nL - 1] - lv[0] + 5) * H0;            // levels are row centres
  const mx = charmMax(m), parts = [];
  const cw = 5 / nMin * pw;
  m.flow.forEach((col, j) => {
    const x = L + (m.i[j] - 4) / nMin * pw;
    col.forEach((v, r) => { if (v === null || !Number.isFinite(v) || v === 0) return;
      const a = Math.min(1, Math.sqrt(Math.abs(v) / mx));
      if (a < 0.04) return;
      parts.push(`<rect x="${x.toFixed(1)}" y="${(yl(lv[r]) - cellH / 2).toFixed(1)}" width="${(cw + 0.4).toFixed(1)}" height="${(cellH + 0.4).toFixed(1)}" fill="${v > 0 ? "var(--cvd-up)" : "var(--cvd-dn)"}" fill-opacity="${(a * 0.92).toFixed(2)}" shape-rendering="crispEdges"/>`); });
  });
  const step = narrow ? 20 : 10, first = Math.ceil(lv[0] / step) * step;
  for (let v = first; v <= lv[nL - 1]; v += step)
    parts.push(`<line x1="${L}" x2="${W - R}" y1="${yl(v).toFixed(1)}" y2="${yl(v).toFixed(1)}" stroke="var(--line)"/>` +
      `<text x="${L - 6}" y="${(yl(v) + 4).toFixed(1)}" text-anchor="end" class="cvd-a">${v.toFixed(0)}</text>`);
  const sc = (c.spx && c.spx.c) || [];                                      // SPX path on top
  let d = "", pen = false;
  sc.forEach((v, i) => { if (v === null || v === undefined || v < lv[0] - 2.5 || v > lv[nL - 1] + 2.5) { pen = false; return; }
    d += (pen ? "L" : "M") + xm(i).toFixed(1) + " " + yl(v).toFixed(1); pen = true; });
  parts.push(`<path d="${d}" fill="none" stroke="#000" stroke-width="4" stroke-linejoin="round" opacity=".55"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`);
  const H = T + H0 + AX, tstep = narrow ? 120 : 60;
  for (let i = 0; i < nMin; i += tstep) parts.push(`<text x="${xm(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="cvd-a">${t12(c.times[i]).replace(/:00 /, " ")}</text>`);
  parts.push(`<rect class="cvd-hc" x="0" y="0" width="${cw.toFixed(1)}" height="${cellH.toFixed(1)}" fill="none" stroke="#fff" stroke-width="1.2" opacity="0"/>`);
  const svg = svgEl({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Charm map: dealer buying or selling over the next 30 minutes by SPX level and time, ${t12(m.times[0])} to ${t12(m.times[m.times.length - 1])}`,
    style: "width:100%;height:auto;display:block;touch-action:pan-y" },
    `<style>.cvd-a{fill:var(--faint);font:10.5px var(--mono)}</style>` + parts.join(""));
  const hc = svg.querySelector(".cvd-hc");
  let raf = 0;
  const move = e => {
    const cx = e.clientX, cy = e.clientY;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = svg.getBoundingClientRect(), x = (cx - r.left) * W / r.width, y = (cy - r.top) * H / r.height;
      const mi = (x - L) / pw * nMin;
      let j = m.i.findIndex(i => mi <= i + 0.5); if (j < 0) j = m.i.length - 1;
      const lvl = lv[nL - 1] + 2.5 - (y - T) / H0 * (lv[nL - 1] - lv[0] + 5);
      const rI = Math.max(0, Math.min(nL - 1, Math.round((lvl - lv[0]) / (lv[1] - lv[0] || 5))));
      const v = m.flow[j][rI], i = m.i[j], spx = sc[i];
      hc.setAttribute("x", (L + (i - 4) / nMin * pw).toFixed(1)); hc.setAttribute("y", (yl(lv[rI]) - cellH / 2).toFixed(1)); hc.setAttribute("opacity", ".9");
      const row = (a, b) => `<div class="cvd-row"><span>${a}</span><span>${b}</span></div>`;
      tip.innerHTML = `<div class="cvd-tip-h">${t12r(c.times[i - 4] || m.times[j], m.times[j])} ET · SPX ${lv[rI].toFixed(0)}</div>` +
        row("dealers, next 30 min", v === null || v === undefined ? "–" : (v > 0 ? "buy " : v < 0 ? "sell " : "") + mfmt(v).replace(/^[+−]/, "")) +
        row("SPX was", spx === null || spx === undefined ? "–" : spx.toFixed(2)) +
        `<div class="cvd-tip-ev">if SPX were at ${lv[rI].toFixed(0)} then · untested</div>`;
      tip.classList.add("on");
      if (onCol) onCol(j);
      const tw = tip.offsetWidth, px = cx - r.left;
      if (narrow) { tip.style.left = "0"; tip.style.right = "0"; tip.style.top = (r.height + 6) + "px"; tip.classList.add("wide"); }
      else { tip.style.left = Math.max(0, Math.min(r.width - tw, px + 16 + tw > r.width ? px - tw - 16 : px + 16)) + "px";
        tip.style.top = Math.max(0, Math.min(r.height - tip.offsetHeight, cy - r.top - tip.offsetHeight / 2)) + "px"; }
    });
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => { cancelAnimationFrame(raf); tip.classList.remove("on"); hc.setAttribute("opacity", "0"); if (onCol) onCol(null); });
  return svg;
}
function charmExplain(c) {
  const p = t => h("p", {}, t);
  return [
    p("Charm is how an option's delta changes just because time passes. On 0DTE it is fast: as the day goes on, options that are out of the money lose their delta, " +
      "options in the money head toward a full one. The dealers on the other side hedge that delta with SPX futures, so time alone makes them buy or sell."),
    p("Each square shows that flow: the dollars dealers would buy (green) or sell (red) over the next 30 minutes from time passing alone, IF SPX were at that level at that time. " +
      "Brighter = bigger. The white line is where SPX actually was, so the squares right around the line are the flow that was really in play."),
    p("How to read it: a green zone means that if price sits there, dealers' hedging from time decay is buying; a red zone, selling. Where green above meets red below (or the reverse) " +
      "the flow pushes toward or away from that level, which is the 'pinning' people talk about into the afternoon. The flow grows into the close because charm speeds up as expiry gets near."),
    p("Built from: start-of-day open interest on SPXW 0DTE, plus our estimate of contracts opened during the day (aggressive buys and sells), each strike's volatility from its trades, " +
      "and an assumption about the dealer side (dealers long the calls and short the puts customers hold). Real dealer books aren't public, so this is a model, not a record. " +
      (!c.sources ? "Live, it uses the contracts the collector streams and is redrawn every 5 minutes. " : "") +
      "What we have tested so far: charm says little about direction (H9 and H5 came out near zero on past days), but bigger charm went with a smaller close (Nov 29 study). " +
      "Untested as drawn here: a display, not a buy or sell signal.")];
}
