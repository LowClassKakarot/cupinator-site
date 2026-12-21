// CVD chart (Regime Engine tab: today, live; CVD Backtests tab: past days). Display only, never a signal.
"use strict";
// ---- CVD: SPY and SPXW 0DTE buying vs selling, every trade classified against the quote before it (display only).
// Candles = the all-trades CVD (and SPX); big and small trades are lines. 1, 5 or 15-minute candles.
const CVD_TF = { tf: 5 };
try { const v = Number(localStorage.getItem("cvd_tf")); if ([1, 5, 15].includes(v)) CVD_TF.tf = v; } catch (e) { }
const CVD_LINES = [["big", "Big trades", "var(--ink)", ""], ["small", "Small trades", "var(--dim)", "4 3"]];
function svgEl(attrs, inner) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.innerHTML = inner;
  return el;
}
const kfmt = v => v === null || v === undefined ? "–" : (v < 0 ? "−" : "+") + (Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(2) + "M"
  : Math.abs(v) >= 1e3 ? (Math.abs(v) / 1e3).toFixed(1) + "k" : String(Math.round(Math.abs(v))));

// Minutes -> candles of tf minutes (finished minutes only).
function cvdBuckets(c, tf) {
  const n = c.times.length, upto = c.upto ?? n, out = [];
  for (let j = 0; j < Math.min(upto, n); j += tf) {
    const e = Math.min(j + tf, upto) - 1, b = { j, e, t0: c.times[j], t1: c.times[e] };
    for (const key of ["spx", "es_px", "es", "spy", "opt"]) {
      const s = c[key]; if (!s) continue;
      const hs = s.h.slice(j, e + 1).filter(v => v !== null), ls = s.l.slice(j, e + 1).filter(v => v !== null);
      b[key] = { o: s.o[j], c: s.c[e], h: hs.length ? Math.max(...hs) : null, l: ls.length ? Math.min(...ls) : null,
        big: s.big ? s.big[e] : null, small: s.small ? s.small[e] : null };
    }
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
    h("span", {}, "▲▼ price and CVD disagree · untested, not a signal"));
  const box = h("div", { style: "position:relative;margin-top:4px" });
  const tip = h("div", { class: "mono", style: "position:absolute;top:0;pointer-events:none;display:none;background:var(--panel2);border:1px solid var(--line2);" +
    "border-radius:8px;padding:8px 10px;font-size:11.5px;line-height:1.5;white-space:nowrap;z-index:2" });
  box.append(svgCvd(c, cvdBuckets(c, CVD_TF.tf), tip), tip);
  const note = h("div", { class: "fread-note", style: "margin-top:8px" },
    "Each trade is compared with the quote just before it (at the mid: the last price change decides), not guessed from a candle's colour. " +
    "Options count in deltas (contracts × delta × 100, SPX-share equivalents), multi-leg spreads left out. " +
    (opts.past ? cvdSourceNote(c) : "Limits: live SPY condition flags aren't mapped yet, so late or odd-lot SPY prints can't be dropped; options cover the contracts the collector streams (nearest the money). ") +
    (c.note || "Display only, never a buy or sell signal."));
  return [head, legend, box, note];
}

function cvdSourceNote(c) {
  const s = c.sources || {}, name = { thetadata: "ThetaData", collector: "the live collector", massive: "Massive", alpaca: "Alpaca (late and odd-lot prints dropped)" };
  return "Data: " + [s.opt ? `options and SPX from ${name[s.opt]}` : null, s.es ? `ES from ${name[s.es]} (no true aggressor flag, so its side is inferred the same way)` : null,
    s.spy ? `SPY from ${name[s.spy]}` : null].filter(Boolean).join("; ") + ". ";
}

function svgCvd(c, B, tip) {
  const narrow = window.innerWidth < 700, W = narrow ? 420 : 960, L = narrow ? 50 : 64, R = 8;
  const nAll = Math.ceil(c.times.length / CVD_TF.tf), pw = W - L - R, slot = pw / Math.max(nAll, 1);
  const xp = k => L + (k + 0.5) * slot;
  const panels = [{ key: "spx", title: "SPX", h: 130, fmt: v => v.toFixed(0) }];
  if (c.es && c.es_px) panels.push({ key: "es_px", title: "ES (front month)", h: 110, fmt: v => v.toFixed(0) },
    { key: "es", title: "ES CVD (contracts)", h: 120, cvd: true });
  if (c.spy) panels.push({ key: "spy", title: "SPY CVD (shares)", h: 130, cvd: true });
  if (c.opt) panels.push({ key: "opt", title: "SPXW 0DTE CVD (deltas)", h: 130, cvd: true });
  const GAP = 26, AX = 22, parts = [];
  let y0 = 18;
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
    y0 += p.h + GAP;
  }
  const H = y0 - GAP + AX, step = (narrow ? 120 : 60) / CVD_TF.tf;
  for (let k = 0; k < nAll; k += step) parts.push(`<text x="${xp(k).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="cvd-a">${c.times[k * CVD_TF.tf]}</text>`);
  parts.push(`<line id="cvd-x" x1="0" x2="0" y1="12" y2="${H - AX}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="2 3" visibility="hidden"/>`);
  const svg = svgEl({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `CVD chart, ${CVD_TF.tf}-minute candles: ` + panels.map(p => p.title).join(", "),
    style: "width:100%;height:auto;display:block;touch-action:pan-y" },
    `<style>.cvd-t{fill:var(--muted);font:600 12px var(--sans)}.cvd-a{fill:var(--faint);font:10.5px var(--mono)}</style>` + parts.join(""));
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
      t += row(`${lab} CVD`, kfmt(b[key].c) + chg(b[key])) + row(`${lab} big / small`, `${kfmt(b[key].big)} / ${kfmt(b[key].small)}`);
    for (const m of (c.div || []).filter(m => m.i >= b.j && m.i <= b.e)) t += `<div style="color:var(--muted)">${c.times[m.i]} ${{ es: "ES", spy: "SPY", opt: "Options" }[m.line]}: price and CVD disagree (untested)</div>`;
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

