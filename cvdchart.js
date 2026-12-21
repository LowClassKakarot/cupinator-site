// CVD chart (Regime Engine tab: today, live; CVD Backtests tab: past days). Display only, never a signal.
"use strict";
// ---- CVD: SPY and SPXW 0DTE buying vs selling, every trade classified against the quote before it (display only).
// Candles = the all-trades CVD (and SPX / ES); big and small trades are lines. 1, 5 or 15-minute candles. The scan's
// marks are listed under the chart, not coloured on it (engine absorption-check: they don't predict the next move).
const CVD_TF = { tf: 5 };
try { const v = Number(localStorage.getItem("cvd_tf")); if ([1, 5, 15].includes(v)) CVD_TF.tf = v; } catch (e) { }
const CVD_STRIP = { v: "imb" };            // under each CVD: "imb" (imbalance), "decay" (decaying CVD) or "off"
try { const v = localStorage.getItem("cvd_strip"); if (["imb", "decay", "off"].includes(v)) CVD_STRIP.v = v; } catch (e) { }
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
  for (const key of ["es", "spy", "opt"]) if (c[key]) dec[key] = cvdDecay(c[key].c, upto);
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
    }
    b.agree = cvdAgree(c, e);
    out.push(b);
  }
  return out;
}

function cvdPanel(c, opts = {}) {
  const head = h("div", { class: "head" }, h("h2", {}, opts.title || "CVD: buying vs selling, trade by trade"),
    h("span", { class: "sub" }, c && c.day ? (opts.past ? new Date(c.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })
      : `${c.day} · as of ${hhmm(c.as_of)} ET`) : "SPY and SPXW 0DTE options"));
  if (!c || !c.times || !c.spx || !c.spx.o) return [head, h("div", { class: "empty", style: "margin-top:10px" },
    opts.empty || "Fills in during the session (9:31 AM–4:00 PM ET). For the last finished day, run:  engine cvd-day")];
  const seg = h("div", { role: "group", "aria-label": "Candle size", style: "display:inline-flex;border:1px solid var(--line2);border-radius:8px;overflow:hidden" },
    [1, 5, 15].map(tf => h("button", { type: "button", "aria-pressed": String(tf === CVD_TF.tf), class: "mono",
      style: `border:0;padding:5px 10px;font-size:12px;cursor:pointer;color:${tf === CVD_TF.tf ? "var(--ink)" : "var(--muted)"};background:${tf === CVD_TF.tf ? "var(--sel)" : "transparent"}`,
      onclick: () => { CVD_TF.tf = tf; try { localStorage.setItem("cvd_tf", tf); } catch (e) { }
        const el = document.getElementById("cvd-panel"); if (el) el.replaceChildren(...cvdPanel(c, opts)); } }, tf + "m")));
  const sw = (col, dash) => svgEl({ width: 22, height: 8, "aria-hidden": "true" }, `<line x1="1" y1="4" x2="21" y2="4" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}" stroke-linecap="round"/>`);
  const legend = h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin:10px 0 4px;font-size:12px", class: "sub" }, seg,
    h("span", { style: "display:inline-flex;align-items:center;gap:6px" },
      svgEl({ width: 18, height: 12, "aria-hidden": "true" }, `<rect x="2" y="2" width="5" height="8" rx="1" fill="var(--blue)"/><rect x="11" y="2" width="5" height="8" rx="1" fill="var(--coral)"/>`),
      "All trades (candles: up / down)"),
    CVD_LINES.map(([k, name, col, dash]) => h("span", { style: "display:inline-flex;align-items:center;gap:6px" }, sw(col, dash),
      name + (k === "big" ? " (" + [c.es ? `ES ≥ ${c.es_big || 20} contracts` : null, c.spy ? `SPY ≥ ${(c.spy_big / 1000).toFixed(0)}k shares` : null,
        c.opt ? `options ≥ ${c.opt_big} contracts` : null].filter(Boolean).join(", ") + ")" : ""))),
    h("span", {}, "▲▼ price and CVD disagree · untested, not a signal"),
    h("span", { style: "display:inline-flex;align-items:center;gap:6px" },
      svgEl({ width: 26, height: 12, "aria-hidden": "true" }, `<path d="M6 1 L11 6 L6 11 L1 6 Z" fill="var(--blue)"/><path d="M20 1 L25 6 L20 11 L15 6 Z" fill="var(--coral)"/>`),
      "Heavy options buying / selling, SPX hasn't followed yet (H15) · untested"));
  const strip = h("div", { role: "group", "aria-label": "Strip under each CVD", style: "display:inline-flex;border:1px solid var(--line2);border-radius:8px;overflow:hidden" },
    [["imb", "Imbalance"], ["decay", "Decaying CVD"], ["off", "Off"]].map(([v, name]) => h("button", { type: "button", "aria-pressed": String(v === CVD_STRIP.v),
      style: `border:0;padding:5px 10px;font-size:12px;cursor:pointer;color:${v === CVD_STRIP.v ? "var(--ink)" : "var(--muted)"};background:${v === CVD_STRIP.v ? "var(--sel)" : "transparent"}`,
      onclick: () => { CVD_STRIP.v = v; try { localStorage.setItem("cvd_strip", v); } catch (e) { }
        const el = document.getElementById("cvd-panel"); if (el) el.replaceChildren(...cvdPanel(c, opts)); } }, name)));
  const extras = h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:2px 0 4px;font-size:12px", class: "sub" },
    h("span", { style: "display:inline-flex;align-items:center;gap:8px" }, "Strip under each CVD:", strip),
    h("span", { style: "display:inline-flex;align-items:center;gap:6px" },
      svgEl({ width: 30, height: 10, "aria-hidden": "true" }, `<rect x="0" y="1" width="9" height="8" rx="1" fill="var(--blue)"/><rect x="10.5" y="1" width="9" height="8" rx="1" fill="var(--coral)"/><rect x="21" y="1" width="9" height="8" rx="1" fill="var(--line2)"/>`),
      "Top strip: ES, SPY and options CVD all up / all down / mixed (5-min change)"),
    h("span", { style: "font-weight:600;color:var(--gold)" }, UNTESTED));
  const box = h("div", { style: "position:relative;margin-top:4px" });
  const tip = h("div", { class: "mono", style: "position:absolute;top:0;pointer-events:none;display:none;background:var(--panel2);border:1px solid var(--line2);" +
    "border-radius:8px;padding:8px 10px;font-size:11.5px;line-height:1.5;white-space:nowrap;z-index:2" });
  const ev = cvdScan(c);
  box.append(svgCvd(c, cvdBuckets(c, CVD_TF.tf), tip, ev), tip);
  const note = h("div", { class: "fread-note", style: "margin-top:8px" },
    "Each trade is compared with the quote just before it (at the mid: the last price change decides), not guessed from a candle's colour. " +
    "Options count in deltas (contracts × delta × 100, SPX-share equivalents), multi-leg spreads left out. " +
    (opts.past ? cvdSourceNote(c) : "Limits: live SPY condition flags aren't mapped yet, so late or odd-lot SPY prints can't be dropped; options cover the contracts the collector streams (nearest the money). ") +
    `Scan list: "absorption" = a 5-minute CVD change at least ${SCAN.cvdK}× its typical size (the prior hour) while price moved less than half its typical 5-minute move the same way (or the other way). ` +
    (c.note || "Display only, never a buy or sell signal."));
  return [head, legend, extras, box, scanList(c, ev), hlrList(c), note];
}

function cvdSourceNote(c) {
  const s = c.sources || {}, name = { thetadata: "ThetaData", collector: "the live collector", massive: "Massive", alpaca: "Alpaca (late and odd-lot prints dropped)" };
  return "Data: " + [s.opt ? `options and SPX from ${name[s.opt]}` : null, s.es ? `ES from ${name[s.es]} (no true aggressor flag, so its side is inferred the same way)` : null,
    s.spy ? `SPY from ${name[s.spy]}` : null].filter(Boolean).join("; ") + ". ";
}

function scanList(c, ev) {
  const n = k => ev.filter(e => e.kind === k).length, nd = ev.filter(e => e.kind.startsWith("div")).length,
    ncu = ev.filter(e => e.kind.startsWith("cu_")).length;
  const wrap = h("div", { style: "margin-top:12px;border-top:1px solid var(--line);padding-top:10px" },
    h("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" },
      h("div", { style: "font-weight:600;font-size:13px" }, "Scan · every minute"),
      h("div", { class: "sub", style: "font-size:12px" }, `${ncu} options-flow-ahead (H15) · ${n("buyer")} buyer absorption · ${n("seller")} seller absorption · ${nd} divergences`)),
    h("div", { class: "sub", style: "font-size:12px;margin-top:4px" },
      "◆ Options-flow-ahead (H15): on the 255 past days SPX moved on in the flow's direction a bit more often than not over the next 15 minutes (about 55%; days already looked at). " +
      "It is being tested on live days from Dec 22; untested until then, not a signal." + (c.catchup_live ? " Live marks use the streamed contracts only; the after-close chart is the one that counts." : "")),
    h("div", { class: "sub", style: "font-size:12px;margin-top:4px" },
      "Tested on 255 past days (engine absorption-check): none of these predict the next move. After \u201cseller absorption\u201d price more often kept falling. A record of the minute, not a signal."));
  if (!ev.length) { wrap.append(h("div", { class: "sub", style: "font-size:12px;margin-top:6px" }, "Nothing flagged yet.")); return wrap; }
  const fmtP = (line, v) => v === null || v === undefined ? "" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2);
  const dot = k => h("span", { "aria-hidden": "true", style: `display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:8px;` +
    (k === "cu_up" ? "background:var(--blue);transform:rotate(45deg)" : k === "cu_dn" ? "background:var(--coral);transform:rotate(45deg)" : "background:var(--muted)") });
  wrap.append(h("div", { class: "scroll", style: "max-height:240px;overflow-y:auto;margin-top:6px" },
    h("table", { style: "width:100%;border-collapse:collapse;font-size:12.5px;min-width:480px" },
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
  const wrap = h("div", { style: "margin-top:12px;border-top:1px solid var(--line);padding-top:10px" },
    h("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" },
      h("div", { style: "font-weight:600;font-size:13px" }, "Hidden liquidity · SPY price levels"),
      h("div", { style: "font-size:12px;font-weight:600;color:var(--gold)" }, UNTESTED)),
    h("div", { class: "sub", style: "font-size:12px;margin-top:4px" },
      `Shares traded at a price ÷ the largest size ever shown there today. ${c.spy_hlr_levels ?? 0} level${c.spy_hlr_levels === 1 ? "" : "s"} at 3× or more` +
      (c.spy_hlr_levels > rows.length ? ` (top ${rows.length} shown)` : "") + ". Shown sizes are the best bid/offer only, so this overstates hidden size."));
  if (!rows.length) { wrap.append(h("div", { class: "sub", style: "font-size:12px;margin-top:6px" }, c.spy_hlr ? "No level at 3× or more." : "Needs quote sizes (rebuild this day's chart).")); return wrap; }
  const td = (v, right) => h("td", { class: right ? "mono" : "", style: `padding:5px 8px;border-bottom:1px solid var(--line);${right ? "text-align:right;" : ""}white-space:nowrap` }, v);
  const n = v => v.toLocaleString("en-US");
  wrap.append(h("div", { class: "scroll", style: "margin-top:6px" }, h("table", { style: "width:100%;border-collapse:collapse;font-size:12.5px;min-width:360px" },
    h("thead", {}, h("tr", {}, ["SPY price", "Shares traded", "Most ever shown", "Ratio"].map((x, i) =>
      h("th", { class: "sub", style: `padding:4px 8px;font-weight:500;font-size:11.5px;text-align:${i ? "right" : "left"}` }, x)))),
    h("tbody", {}, rows.map(r => h("tr", {}, h("td", { class: "mono", style: "padding:5px 8px;border-bottom:1px solid var(--line)" }, r.px.toFixed(2)), td(n(r.vol), true), td(n(r.shown), true), td(r.hlr.toFixed(1) + "×", true)))))));
  return wrap;
}

const bw2 = slot => Math.max(1, Math.min(10, slot * 0.7));
function svgCvd(c, B, tip, ev = []) {
  const narrow = window.innerWidth < 700, W = narrow ? 420 : 960, L = narrow ? 50 : 64, R = 8;
  const nAll = Math.ceil(c.times.length / CVD_TF.tf), pw = W - L - R, slot = pw / Math.max(nAll, 1);
  const xp = k => L + (k + 0.5) * slot;
  const panels = [{ key: "spx", title: "SPX", h: 130, fmt: v => v.toFixed(0) }];
  if (c.es && c.es_px) panels.push({ key: "es_px", title: "ES (front month)", h: 110, fmt: v => v.toFixed(0) },
    { key: "es", title: "ES CVD (contracts)", h: 120, cvd: true });
  if (c.spy) panels.push({ key: "spy", title: "SPY CVD (shares)", h: 130, cvd: true });
  if (c.opt) panels.push({ key: "opt", title: "SPXW 0DTE CVD (deltas)", h: 130, cvd: true });
  const GAP = 26, AX = 22, parts = [], SH = 34, SGAP = 18;
  let y0 = 18;
  if (B.some(b => b.agree !== null)) {                       // cross-market agreement strip (untested)
    parts.push(`<text x="${L}" y="${y0 - 6}" class="cvd-t">ES · SPY · options agree? <tspan class="cvd-u">untested</tspan></text>`);
    B.forEach((b, k) => { if (b.agree === null) return;
      const col = b.agree > 0 ? "var(--blue)" : b.agree < 0 ? "var(--coral)" : "var(--line2)";
      parts.push(`<rect x="${(L + k * slot + 0.5).toFixed(1)}" y="${y0}" width="${Math.max(0.5, slot - 1).toFixed(1)}" height="8" fill="${col}"/>`); });
    y0 += 8 + GAP;
  }
  for (const p of panels) {
    const vals = B.flatMap(b => b[p.key] ? [b[p.key].h, b[p.key].l, p.cvd ? b[p.key].big : null, p.cvd ? b[p.key].small : null] : []).filter(v => v !== null && Number.isFinite(v));
    let lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
    if (p.cvd) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const yy = v => y0 + p.h - (v - lo) / (hi - lo) * p.h;
    parts.push(`<text x="${L}" y="${y0 - 6}" class="cvd-t">${p.title}</text>`);
    for (const v of [lo + pad, (lo + hi) / 2, hi - pad])
      parts.push(`<line x1="${L}" x2="${W - R}" y1="${yy(v).toFixed(1)}" y2="${yy(v).toFixed(1)}" stroke="var(--line)"/>` +
        `<text x="${L - 6}" y="${(yy(v) + 4).toFixed(1)}" text-anchor="end" class="cvd-a">${p.cvd ? kfmt(v) : p.fmt(v)}</text>`);
    if (p.cvd) parts.push(`<line x1="${L}" x2="${W - R}" y1="${yy(0).toFixed(1)}" y2="${yy(0).toFixed(1)}" stroke="var(--line2)"/>`);
    const bw = Math.max(1, Math.min(10, slot * 0.7));
    B.forEach((b, k) => {
      const q = b[p.key]; if (!q || q.o === null || q.c === null) return;
      const up = q.c >= q.o, col = up ? "var(--blue)" : "var(--coral)", x = xp(k);
      if (q.h !== null && q.l !== null) parts.push(`<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${yy(q.h).toFixed(1)}" y2="${yy(q.l).toFixed(1)}" stroke="${col}" stroke-width="1"/>`);
      const top = yy(Math.max(q.o, q.c)), bot = yy(Math.min(q.o, q.c));
      parts.push(`<rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, bot - top).toFixed(1)}" fill="${col}"/>`);
    });
    if (p.cvd) for (const [k, , col, dash] of CVD_LINES.slice().reverse()) {
      let d = "", pen = false;
      B.forEach((b, i) => { const v = b[p.key] ? b[p.key][k] : null; if (v === null || v === undefined) { pen = false; return; }
        d += (pen ? "L" : "M") + xp(i).toFixed(1) + " " + yy(v).toFixed(1); pen = true; });
      parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="${dash}" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`);
    }
    if (p.key === "spx" || p.key === "opt") {               // H15 marks (untested)
      const seen = new Set();
      for (const m of c.catchup || []) {
        const k = Math.floor(m.i / CVD_TF.tf), b = B[k]; if (!b || !b[p.key] || seen.has(k + ":" + m.dir)) continue;
        seen.add(k + ":" + m.dir);
        const q = b[p.key], up = m.dir > 0, x = xp(k), y = up ? yy(q.l ?? q.c) + 11 : yy(q.h ?? q.c) - 11;
        parts.push(`<path d="M${x.toFixed(1)} ${(y - 6).toFixed(1)} L${(x + 6).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y + 6).toFixed(1)} L${(x - 6).toFixed(1)} ${y.toFixed(1)} Z" fill="${up ? "var(--blue)" : "var(--coral)"}" stroke="var(--panel)" stroke-width="1.5"><title>${c.times[m.i]} heavy options ${up ? "buying" : "selling"}, SPX hasn't followed yet (H15, untested)</title></path>`);
      }
    }
    if (p.cvd) {
      const seen = new Set();
      for (const m of (c.div || []).filter(m => m.line === p.key)) {
        const k = Math.floor(m.i / CVD_TF.tf), b = B[k]; if (!b || !b[p.key] || seen.has(k + ":" + m.dir)) continue;
        seen.add(k + ":" + m.dir);
        const x = xp(k), up = m.dir > 0, y = up ? yy(b[p.key].l) : yy(b[p.key].h);
        const a = up ? y + 4 : y - 4, e = up ? y + 12 : y - 12;
        parts.push(`<path d="M${x.toFixed(1)} ${a.toFixed(1)} L${(x - 5).toFixed(1)} ${e.toFixed(1)} L${(x + 5).toFixed(1)} ${e.toFixed(1)} Z" fill="var(--muted)" stroke="var(--panel)" stroke-width="1.5"><title>${c.times[m.i]} ${up ? "price lower, CVD higher" : "price higher, CVD lower"} (untested)</title></path>`);
      }
    }
    y0 += p.h;
    if (p.cvd && CVD_STRIP.v !== "off") {                  // imbalance bars or decaying CVD line (untested)
      const imb = CVD_STRIP.v === "imb", sv = B.map(b => b[p.key] ? (imb ? b[p.key].imb : b[p.key].decay) : null);
      const fin = sv.filter(v => v !== null && v !== undefined && Number.isFinite(v));
      if (fin.length) {
        const top = y0 + SGAP, m = imb ? 1 : Math.max(...fin.map(Math.abs)) || 1, ys = v => top + SH / 2 - v / m * SH / 2;
        parts.push(`<text x="${L}" y="${top - 5}" class="cvd-s">${imb ? "Imbalance: CVD change ÷ volume (−1 to +1)" : `Decaying CVD (${HALF_LIFE}-min half-life)`} · <tspan class="cvd-u">untested</tspan></text>`,
          `<line x1="${L}" x2="${W - R}" y1="${ys(0).toFixed(1)}" y2="${ys(0).toFixed(1)}" stroke="var(--line2)"/>`,
          `<text x="${L - 6}" y="${(ys(0) + 4).toFixed(1)}" text-anchor="end" class="cvd-a">0</text>`);
        if (imb) sv.forEach((v, k) => { if (v === null || v === undefined) return;
          const y = ys(Math.max(-1, Math.min(1, v))), a = Math.min(y, ys(0)), hh = Math.max(0.5, Math.abs(y - ys(0)));
          parts.push(`<rect x="${(xp(k) - bw2(slot) / 2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw2(slot).toFixed(1)}" height="${hh.toFixed(1)}" fill="${v >= 0 ? "var(--blue)" : "var(--coral)"}"/>`); });
        else {
          let d = "", pen = false;
          sv.forEach((v, k) => { if (v === null || v === undefined) { pen = false; return; } d += (pen ? "L" : "M") + xp(k).toFixed(1) + " " + ys(v).toFixed(1); pen = true; });
          parts.push(`<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"/>`);
        }
        y0 += SGAP + SH;
      }
    }
    y0 += GAP;
  }
  const H = y0 - GAP + AX, step = (narrow ? 120 : 60) / CVD_TF.tf;
  for (let k = 0; k < nAll; k += step) parts.push(`<text x="${xp(k).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="cvd-a">${c.times[k * CVD_TF.tf]}</text>`);
  parts.push(`<line id="cvd-x" x1="0" x2="0" y1="12" y2="${H - AX}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="2 3" visibility="hidden"/>`);
  const svg = svgEl({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `CVD chart, ${CVD_TF.tf}-minute candles: ` + panels.map(p => p.title).join(", "),
    style: "width:100%;height:auto;display:block;touch-action:pan-y" },
    `<style>.cvd-t{fill:var(--muted);font:600 12px var(--sans)}.cvd-s{fill:var(--muted);font:11px var(--sans)}.cvd-u{fill:var(--gold);font-weight:600}.cvd-a{fill:var(--faint);font:10.5px var(--mono)}</style>` + parts.join(""));
  const move = ev => {
    if (!B.length) return;
    const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width;
    const k = Math.max(0, Math.min(B.length - 1, Math.floor((x - L) / slot))), b = B[k];
    const ln = svg.querySelector("#cvd-x"); ln.setAttribute("x1", xp(k)); ln.setAttribute("x2", xp(k)); ln.setAttribute("visibility", "visible");
    const row = (lab, v) => `<div style="display:flex;justify-content:space-between;gap:14px"><span style="color:var(--muted)">${lab}</span><span>${v}</span></div>`;
    const chg = q => q && q.o !== null && q.c !== null ? ` (${kfmt(q.c - q.o)})` : "";
    let t = `<div style="font-weight:600;margin-bottom:2px">${b.t0}${b.t1 !== b.t0 ? "–" + b.t1 : ""} ET</div>`;
    for (const [key, lab] of [["spx", "SPX"], ["es_px", "ES"]]) if (b[key] && b[key].c !== null)
      t += row(`${lab} O / H / L / C`, [b[key].o, b[key].h, b[key].l, b[key].c].map(v => v === null ? "–" : v.toFixed(2)).join(" / "));
    for (const [key, lab] of [["es", "ES"], ["spy", "SPY"], ["opt", "Options"]]) if (b[key])
      t += row(`${lab} CVD`, kfmt(b[key].c) + chg(b[key])) + row(`${lab} big / small`, `${kfmt(b[key].big)} / ${kfmt(b[key].small)}`) +
        (b[key].imb !== null && b[key].imb !== undefined ? row(`${lab} imbalance · decaying`, `${(b[key].imb >= 0 ? "+" : "−") + Math.abs(b[key].imb).toFixed(2)} · ${kfmt(b[key].decay)}`) : "");
    if (b.agree !== null) t += row("CVDs agree? (untested)", b.agree > 0 ? "all up" : b.agree < 0 ? "all down" : "mixed");
    for (const e of ev.filter(e => e.i >= b.j && e.i <= b.e))
      t += `<div style="color:var(--muted)">${c.times[e.i]} ${LINE_NAME[e.line]}: ${EV_TEXT[e.kind]} (untested)</div>`;
    tip.innerHTML = t; tip.style.display = "block";
    const px = xp(k) / W * r.width, tw = tip.offsetWidth;
    if (narrow) { tip.style.left = "0"; tip.style.right = "0"; tip.style.whiteSpace = "normal"; tip.style.top = (r.height + 6) + "px"; }
    else tip.style.left = Math.max(0, Math.min(r.width - tw, px + 14 + tw > r.width ? px - tw - 14 : px + 14)) + "px";
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => { tip.style.display = "none"; svg.querySelector("#cvd-x").setAttribute("visibility", "hidden"); });
  return svg;
}

