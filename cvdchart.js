// CVD chart (Regime Engine tab: today, live; CVD Backtests tab: past days). Display only, never a signal.
"use strict";
// ---- CVD: SPY and SPXW 0DTE buying vs selling, every trade classified against the quote before it (display only).
// Candles = the all-trades CVD (and SPX / ES); big and small trades are lines. 1, 5 or 15-minute candles. The scan's
// marks are listed under the chart, not coloured on it (engine absorption-check: they don't predict the next move).
const CVD_TF = { tf: 5 };
try { const v = Number(localStorage.getItem("cvd_tf")); if ([1, 5, 15].includes(v)) CVD_TF.tf = v; } catch (e) { }
const CVD_EXTRA = { decay: false, imb: false };   // extra charts open under the main one (decaying CVD, imbalance)
try { const v = JSON.parse(localStorage.getItem("cvd_extra") || "{}"); CVD_EXTRA.decay = !!v.decay; CVD_EXTRA.imb = !!v.imb; } catch (e) { }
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
  box.append(svgCvd(c, B, tip, ev, mode), tip);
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
        h("td", { class: "mono", style: "padding:5px 8px 5px 0;border-bottom:1px solid var(--line);white-space:nowrap" }, c.times[e.i]),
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

function svgCvd(c, B, tip, ev = [], mode = "cvd") {
  const narrow = window.innerWidth < 700, W = narrow ? 420 : 960, L = narrow ? 50 : 64, R = 8;
  const nAll = Math.ceil(c.times.length / CVD_TF.tf), pw = W - L - R, slot = pw / Math.max(nAll, 1);
  const xp = k => L + (k + 0.5) * slot;
  const dv = mode === "decay", iv = mode === "imb", main = mode === "cvd";
  const dk = k => dv ? k + "_d" : k,
    dt = t => dv ? `Decaying ${t} · ${HALF_LIFE}-min half-life` : iv ? `${t.replace(/ CVD.*/, "")} imbalance: CVD change ÷ volume` : t;
  const panels = [{ key: "spx", title: "SPX", h: main ? 130 : 96, fmt: v => v.toFixed(0) }];
  if (c.es && c.es_px && main) panels.push({ key: "es_px", title: "ES (front month)", h: 110, fmt: v => v.toFixed(0) });
  if (c.es) panels.push({ key: dk("es"), title: dt("ES CVD (contracts)"), h: 120, cvd: true, base: "es" });
  if (c.spy) panels.push({ key: dk("spy"), title: dt("SPY CVD (shares)"), h: 130, cvd: true, base: "spy" });
  if (c.opt) panels.push({ key: dk("opt"), title: dt("SPXW 0DTE CVD (deltas)"), h: 130, cvd: true, base: "opt" });
  const GAP = 28, AX = 22, parts = [];
  let y0 = 20;
  if (main && B.some(b => b.agree !== null)) {               // cross-market agreement strip (untested)
    parts.push(`<text x="${L}" y="${y0 - 6}" class="cvd-t">ES · SPY · options agree? <tspan class="cvd-u">untested</tspan></text>`);
    B.forEach((b, k) => { if (b.agree === null) return;
      const col = b.agree > 0 ? "var(--cvd-up)" : b.agree < 0 ? "var(--cvd-dn)" : "var(--line2)";
      parts.push(`<rect x="${(L + k * slot + 0.5).toFixed(1)}" y="${y0}" width="${Math.max(0.5, slot - 1).toFixed(1)}" height="8" rx="1" fill="${col}"/>`); });
    y0 += 8 + GAP;
  }
  const bw = Math.max(1, Math.min(10, slot * 0.7));
  for (const p of panels) {
    if (p.cvd && iv) {                                       // imbalance: bars on a fixed −1..+1 scale (untested)
      const ys = v => y0 + p.h / 2 - Math.max(-1, Math.min(1, v)) * p.h / 2;
      parts.push(`<text x="${L}" y="${y0 - 8}" class="cvd-t">${p.title}</text>`);
      for (const v of [1, 0.5, -0.5, -1])
        parts.push(`<line x1="${L}" x2="${W - R}" y1="${ys(v).toFixed(1)}" y2="${ys(v).toFixed(1)}" stroke="var(--line)"/>` +
          `<text x="${L - 6}" y="${(ys(v) + 4).toFixed(1)}" text-anchor="end" class="cvd-a">${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(v % 1 ? 1 : 0)}</text>`);
      parts.push(`<line x1="${L}" x2="${W - R}" y1="${ys(0).toFixed(1)}" y2="${ys(0).toFixed(1)}" stroke="var(--line2)"/>`,
        `<text x="${L - 6}" y="${(ys(0) + 4).toFixed(1)}" text-anchor="end" class="cvd-a">0</text>`);
      B.forEach((b, k) => { const v = b[p.base] ? b[p.base].imb : null; if (v === null || v === undefined || !Number.isFinite(v)) return;
        const y = ys(v), a = Math.min(y, ys(0)), hh = Math.max(0.5, Math.abs(y - ys(0)));
        parts.push(`<rect x="${(xp(k) - bw / 2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="${bw > 4 ? 1.5 : 0}" fill="${v >= 0 ? "var(--cvd-up)" : "var(--cvd-dn)"}"/>`); });
      y0 += p.h + GAP;
      continue;
    }
    const vals = B.flatMap(b => b[p.key] ? [b[p.key].h, b[p.key].l, p.cvd && main ? b[p.key].big : null, p.cvd && main ? b[p.key].small : null] : []).filter(v => v !== null && v !== undefined && Number.isFinite(v));
    let lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
    if (p.cvd) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const yy = v => y0 + p.h - (v - lo) / (hi - lo) * p.h;
    parts.push(`<text x="${L}" y="${y0 - 8}" class="cvd-t">${p.title}</text>`);
    for (const v of [lo + pad, (lo + hi) / 2, hi - pad])
      parts.push(`<line x1="${L}" x2="${W - R}" y1="${yy(v).toFixed(1)}" y2="${yy(v).toFixed(1)}" stroke="var(--line)"/>` +
        `<text x="${L - 6}" y="${(yy(v) + 4).toFixed(1)}" text-anchor="end" class="cvd-a">${p.cvd ? kfmt(v) : p.fmt(v)}</text>`);
    if (p.cvd) parts.push(`<line x1="${L}" x2="${W - R}" y1="${yy(0).toFixed(1)}" y2="${yy(0).toFixed(1)}" stroke="var(--line2)"/>`);
    B.forEach((b, k) => {
      const q = b[p.key]; if (!q || q.o === null || q.c === null || q.o === undefined || q.c === undefined) return;
      const up = q.c >= q.o, col = up ? "var(--cvd-up)" : "var(--cvd-dn)", x = xp(k);
      if (q.h !== null && q.l !== null) parts.push(`<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${yy(q.h).toFixed(1)}" y2="${yy(q.l).toFixed(1)}" stroke="${col}" stroke-width="1"/>`);
      const top = yy(Math.max(q.o, q.c)), bot = yy(Math.min(q.o, q.c));
      parts.push(`<rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, bot - top).toFixed(1)}" rx="${bw > 4 ? 1 : 0}" fill="${col}"/>`);
    });
    if (p.cvd && main) for (const [k, , col, dash] of CVD_LINES.slice().reverse()) {
      let d = "", pen = false;
      B.forEach((b, i) => { const v = b[p.key] ? b[p.key][k] : null; if (v === null || v === undefined) { pen = false; return; }
        d += (pen ? "L" : "M") + xp(i).toFixed(1) + " " + yy(v).toFixed(1); pen = true; });
      parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="${dash}" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`);
    }
    if (p.key === "spx" || p.key === "opt" || p.key === "opt_d") {   // H15 marks (untested)
      const seen = new Set();
      for (const m of c.catchup || []) {
        const k = Math.floor(m.i / CVD_TF.tf), b = B[k]; if (!b || !b[p.key] || seen.has(k + ":" + m.dir)) continue;
        seen.add(k + ":" + m.dir);
        const q = b[p.key], up = m.dir > 0, x = xp(k), y = up ? yy(q.l ?? q.c) + 11 : yy(q.h ?? q.c) - 11;
        parts.push(`<path d="M${x.toFixed(1)} ${(y - 6).toFixed(1)} L${(x + 6).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y + 6).toFixed(1)} L${(x - 6).toFixed(1)} ${y.toFixed(1)} Z" fill="${up ? "var(--cvd-up)" : "var(--cvd-dn)"}" stroke="var(--panel)" stroke-width="1.5"><title>${c.times[m.i]} heavy options ${up ? "buying" : "selling"}, SPX hasn't followed yet (H15, untested)</title></path>`);
      }
    }
    if (p.cvd) {
      const seen = new Set();
      for (const m of (c.div || []).filter(m => m.line === p.base)) {
        const k = Math.floor(m.i / CVD_TF.tf), b = B[k]; if (!b || !b[p.key] || seen.has(k + ":" + m.dir)) continue;
        seen.add(k + ":" + m.dir);
        const x = xp(k), up = m.dir > 0, y = up ? yy(b[p.key].l) : yy(b[p.key].h);
        const a = up ? y + 4 : y - 4, e = up ? y + 12 : y - 12;
        parts.push(`<path d="M${x.toFixed(1)} ${a.toFixed(1)} L${(x - 5).toFixed(1)} ${e.toFixed(1)} L${(x + 5).toFixed(1)} ${e.toFixed(1)} Z" fill="var(--muted)" stroke="var(--panel)" stroke-width="1.5"><title>${c.times[m.i]} ${up ? "price lower, CVD higher" : "price higher, CVD lower"} (untested)</title></path>`);
      }
    }
    y0 += p.h + GAP;
  }
  const H = y0 - GAP + AX, step = (narrow ? 120 : 60) / CVD_TF.tf;
  for (let k = 0; k < nAll; k += step) parts.push(`<text x="${xp(k).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="cvd-a">${c.times[k * CVD_TF.tf]}</text>`);
  parts.push(`<rect class="cvd-xh" x="0" y="12" width="${Math.max(1, slot).toFixed(1)}" height="${H - AX - 12}" fill="var(--ink)" opacity="0" rx="2"/>`);
  const label = dv ? "Decaying CVD" : iv ? "Imbalance" : "CVD";
  const svg = svgEl({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${label} chart, ${CVD_TF.tf}-minute candles: ` + panels.map(p => p.title).join(", "),
    style: "width:100%;height:auto;display:block;touch-action:pan-y" },
    `<style>.cvd-t{fill:var(--muted);font:600 12px var(--sans)}.cvd-u{fill:var(--gold);font-weight:600}.cvd-a{fill:var(--faint);font:10.5px var(--mono)}</style>` + parts.join(""));
  const xh = svg.querySelector(".cvd-xh");
  let raf = 0, last = -1;
  const show = (k, r, cy) => {
    const b = B[k];
    xh.setAttribute("x", (L + k * slot).toFixed(1)); xh.setAttribute("opacity", ".07");
    const place = () => { if (!narrow) tip.style.top = Math.max(0, Math.min(r.height - tip.offsetHeight, cy - r.top - tip.offsetHeight / 2)) + "px"; };
    if (k === last) { place(); return; } last = k;
    const row = (lab, v) => `<div class="cvd-row"><span>${lab}</span><span>${v}</span></div>`;
    const chg = q => q && q.o !== null && q.c !== null && q.o !== undefined ? ` (${kfmt(q.c - q.o)})` : "";
    let t = `<div class="cvd-tip-h">${b.t0}${b.t1 !== b.t0 ? "–" + b.t1 : ""} ET</div>`;
    for (const [key, lab] of [["spx", "SPX"], ["es_px", "ES"]]) if (b[key] && b[key].c !== null && (main || key === "spx"))
      t += row(`${lab} O / H / L / C`, [b[key].o, b[key].h, b[key].l, b[key].c].map(v => v === null ? "–" : v.toFixed(2)).join(" / "));
    for (const [key, lab] of [["es", "ES"], ["spy", "SPY"], ["opt", "Options"]]) if (b[key]) {
      if (main) t += row(`${lab} CVD`, kfmt(b[key].c) + chg(b[key])) + row(`${lab} big / small`, `${kfmt(b[key].big)} / ${kfmt(b[key].small)}`);
      if (dv && b[key + "_d"]) t += row(`${lab} decaying CVD`, kfmt(b[key + "_d"].c) + chg(b[key + "_d"]));
      if (iv) t += row(`${lab} imbalance`, b[key].imb === null || b[key].imb === undefined ? "–" : (b[key].imb >= 0 ? "+" : "−") + Math.abs(b[key].imb).toFixed(2));
    }
    if (main && b.agree !== null) t += row("CVDs agree? (untested)", b.agree > 0 ? "all up" : b.agree < 0 ? "all down" : "mixed");
    if (main) for (const e of ev.filter(e => e.i >= b.j && e.i <= b.e))
      t += `<div class="cvd-tip-ev">${c.times[e.i]} ${LINE_NAME[e.line]}: ${EV_TEXT[e.kind]} (untested)</div>`;
    tip.innerHTML = t; tip.classList.add("on");
    const px = xp(k) / W * r.width, tw = tip.offsetWidth;
    if (narrow) { tip.style.left = "0"; tip.style.right = "0"; tip.style.top = (r.height + 6) + "px"; tip.classList.add("wide"); }
    else { tip.style.left = Math.max(0, Math.min(r.width - tw, px + 14 + tw > r.width ? px - tw - 14 : px + 14)) + "px"; place(); }
  };
  const move = e => {
    if (!B.length) return;
    const cx = e.clientX, cy = e.clientY;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {                       // at most one update per frame: smooth on slow PCs and phones
      const r = svg.getBoundingClientRect(), x = (cx - r.left) * W / r.width;
      show(Math.max(0, Math.min(B.length - 1, Math.floor((x - L) / slot))), r, cy);
    });
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => { cancelAnimationFrame(raf); last = -1; tip.classList.remove("on"); xh.setAttribute("opacity", "0"); });
  return svg;
}
