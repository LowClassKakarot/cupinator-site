// Regime Engine page: plan, progress and (from Phase 4) the engine's live read. Display only.
// Reads /api/regime: data/regime_engine/status.json once the engine writes it (the example file before). On the site it
// comes inside the locked live file, like every other page. No trade buttons, no Discord hooks, no strategy code, and no
// formulas: the plan and its formulas stay in the bot folder (docs/regime-engine-plan.pdf).
"use strict";
const RE = { data: null, err: null };
const STATE = { not_started: ["NOT STARTED", "var(--faint)"], now: ["IN PROGRESS", "var(--blue)"], in_progress: ["IN PROGRESS", "var(--blue)"],
  done: ["PASSED", "var(--teal)"], passed: ["PASSED", "var(--teal)"], failed: ["FAILED", "var(--coral)"] };

async function load() {
  const d = await getJSON("/api/regime");
  if (d && d.error) { RE.err = d.error; RE.data = null; } else { RE.err = null; RE.data = d; }
  render();
}

const card = (k, v, sub, color) => h("div", { class: "panel tight" }, h("div", { class: "k" }, k),
  h("div", { class: "big", style: color ? `color:${color}` : "" }, v), h("div", { class: "sub" }, sub));
const panel = (title, sub, ...kids) => h("section", { class: "panel", "aria-label": title },
  h("div", { class: "head" }, h("h2", {}, title), sub ? h("span", { class: "sub" }, sub) : null), ...kids);
const notLive = () => h("div", { class: "empty", style: "margin-top:10px" }, "Not live yet: Phase 4");

function render() {
  const d = RE.data || {}, app = $("#app"), ph = d.phase || {}, live = d.live || {};
  app.replaceChildren(topbar("Regime Engine", [h("span", {}, "Research only"),
    h("span", {}, d.updated ? "status.json " + d.updated.slice(0, 16).replace("T", " ") : "")]));
  app.append(h("div", { class: "banner" }, "Research tool, not a strategy. It reads market data and scores it; it sends no orders, " +
    "no alerts and no Discord messages, and has no link to SkyySPX, DNF or bangers."));
  if (RE.err) app.append(h("div", { class: "banner" }, RE.err));
  if (d.example) app.append(h("div", { class: "banner" }, "status.json is still the example file. Every number below fills in once the engine runs."));

  // ---- where the build stands
  const done = (d.checklist || []).filter(c => c.done).length, total = (d.checklist || []).length;
  const st = STATE[ph.state] || STATE.not_started;
  app.append(h("section", { class: "cards4", "aria-label": "Status" },
    card("Current phase", "Phase " + (ph.current ?? 0), ph.name || "", st[1]),
    card("Phase state", st[0], (d.phases || [])[ph.current ?? 0] ? "Gate: " + d.phases[ph.current ?? 0].gate : ""),
    card("Checklist", `${done} / ${total}`, "items done"),
    card("Live read", live.is_live ? "Live" : "Not live", live.is_live ? "as of " + hhmm(live.as_of) : "Runs weekdays 9:31 AM–4:00 PM ET", live.is_live ? "var(--teal)" : null)));

  app.append(h("section", { class: "panel", id: "cvd-panel", "aria-label": "CVD" }, ...cvdPanel(live.cvd)));

  app.append(panel("Phases and gates", "No phase starts until the one before it passes its gate · about 4–5 months",
    h("div", { class: "scroll", style: "margin-top:10px" }, h("div", { class: "steps", style: "grid-template-columns:repeat(5,minmax(150px,1fr));min-width:780px" },
      (d.phases || []).map(p => {
        const s = STATE[p.state] || STATE.not_started, cur = p.n === ph.current;
        return h("div", { class: "step" + (p.state === "done" || p.state === "passed" ? " done" : ""),
            style: cur ? "background:rgba(122,167,255,.10);border-color:var(--blue)" : "" },
          h("div", { class: "mono", style: `font-size:11px;color:${cur ? "var(--blue)" : s[1]}` }, `PHASE ${p.n} · ${s[0]}`),
          h("div", { style: "font-size:13px;font-weight:600;margin-top:2px" }, p.name),
          h("div", { class: "sub", style: "font-size:12px;margin-top:4px" }, "◆ " + p.gate));
      })))));

  // ---- one-page summary + regime map
  app.append(h("div", { class: "row" },
    h("section", { class: "panel grow", "aria-label": "Summary" }, h("h2", {}, "Summary"),
      h("p", { class: "sub", style: "margin:6px 0 10px" }, "A standalone engine that scores urgency, emotion and dealer positioning every minute " +
        "(1-minute bars, reads aimed at 5–30 minute moves). SPX/SPXW first, then SPY and QQQ; VIX and VIXW are inputs only. " +
        "Regular session, 9:30 AM–4:00 PM ET. Output: a regime label, scores, dealer positioning and flagged events, on this page and in its own log."),
      h("div", { class: "k", style: "margin-bottom:6px" }, "The four scores"),
      [["U", "Urgency", "How urgent the options flow is"],
       ["D", "Options direction", "Which way the options flow leans"],
       ["C", "Cash / futures", "Which way shares and futures push"],
       ["E", "Emotion", "How the market feels"]].map(([a, b, c]) =>
        h("div", { style: "display:grid;grid-template-columns:28px minmax(110px,150px) minmax(0,1fr);gap:8px;padding:7px 0;border-top:1px solid var(--line);font-size:13px" },
          h("span", { class: "mono", style: "font-weight:600" }, a), h("span", {}, b), h("span", { class: "sub" }, c))),
      h("div", { class: "k", style: "margin:14px 0 6px" }, "Flagged events (logged, never alerted)"),
      h("ul", { class: "sub", style: "margin:0;padding-left:18px" },
        ["Hidden build-up: pressure building while price barely moves",
         "Absorption: heavy flow that price soaks up",
         "Exhaustion: urgent flow fading while fear stays high",
         "Options vs. cash divergence: options and shares pushing opposite ways",
         "Regime change: a new regime that holds"].map(t => h("li", {}, t))),
      h("div", { class: "k", style: "margin:14px 0 6px" }, "Before any live use, all must hold"),
      h("ul", { class: "sub", style: "margin:0;padding-left:18px" },
        ["Regimes show different 15-min forward return distributions out of sample",
         "Flagged events beat chance across ≥ 3 months of out-of-sample days",
         "4+ weeks of live readings match the backtest",
         "No single parameter change flips a result"].map(t => h("li", {}, t)))),
    h("section", { class: "panel side", "aria-label": "Regime map" }, h("h2", {}, "Regime map"),
      h("div", { class: "sub", style: "margin:4px 0 10px" }, "Urgency × emotion. Each minute gets one regime."),
      regimeMap(live.is_live && live.now ? live.now.regime : null))));

  // ---- checklist + documents
  app.append(h("div", { class: "row" },
    h("div", { class: "grow" }, panel("Checklist", `${done} of ${total} done`, h("div", { style: "margin-top:8px" }, (d.checklist || []).map(c =>
      h("div", { style: "display:grid;grid-template-columns:22px 1fr;gap:6px;padding:6px 0;border-top:1px solid var(--line);font-size:13px" },
        h("span", { class: "mono", style: `color:${c.done ? "var(--teal)" : "var(--faint)"}` }, c.done ? "☑" : "☐"),
        h("span", { style: c.done ? "color:var(--muted)" : "" }, c.item,
          c.detail ? h("span", { class: "sub", style: "display:block;margin-top:2px" }, c.detail) : null)))))),
    h("section", { class: "panel side", "aria-label": "Documents" }, h("h2", {}, "Documents"),
      h("div", { style: "display:flex;flex-direction:column;gap:10px;margin-top:10px" },
        h("span", { class: "mono" }, "docs\\regime-engine-plan.pdf"),
        h("span", { class: "sub", style: "margin-top:-8px" }, "The plan: summary, then one section per phase"),
        h("span", { class: "mono" }, "docs\\regime-engine-quantpad.md"),
        h("span", { class: "sub", style: "margin-top:-8px" }, "In the bot folder on your PC (kept off the site)")))));

  // ---- Phase 4 live dashboard (placeholders until the engine writes live data)
  app.append(h("div", { class: "k", style: "margin-top:6px" }, "Live dashboard · Phase 4"));
  app.append(h("div", { class: "row" },
    h("div", { class: "grow" }, panel("Now", "GEX sign and distance to the gamma flip (the one confirmed finding)", nowGex(live.gex_line))),
    h("div", { class: "side" }, panel("GEX forward test", "Live days from Dec 15 · rule written down before they were scored", gexCard(live.gex_forward)),
      panel("Part 5 forward test", "VIXW timing and greeks vs premium · counts only until the evaluation", part5Card(live.part5_forward)),
      panel("Part 7 forward test", "Straddle decay, liquidity, charm forecast · counts only until the evaluation", part7Card(live.part7_forward)))));
  app.append(panel("Regime timeline", "Today's regimes as colored bands under the SPX price", notLive()));
  app.append(h("div", { class: "row" },
    h("div", { class: "grow" }, panel("Event log", "Each flagged event and the SPX move that followed", notLive())),
    h("div", { class: "side" }, panel("Feature breakdown", "Which inputs drive U and E right now", notLive()))));
}

// The GEX context line: GEX below zero = moves likely larger than usual, above = quieter (size only, never direction).
function nowGex(g) {
  if (!g || !g.as_of) return notLive();
  const t = new Date(g.as_of), today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const fresh = t.toLocaleDateString("en-CA", { timeZone: "America/New_York" }) === today && (Date.now() - t.getTime()) / 60000 <= 5;
  const c = g.gex_sign === "-" ? "var(--gold)" : "var(--teal)";
  const row = (k, v) => h("div", { style: "display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13px" },
    h("span", { class: "sub" }, k), h("span", { class: "mono" }, v));
  return h("div", { style: "margin-top:8px" },
    h("div", { style: `font-size:17px;font-weight:600;color:${fresh ? c : "var(--faint)"}` }, fresh ? g.text : "No live read right now"),
    h("div", { class: "sub", style: "margin:2px 0 8px" }, (fresh ? "As of " : "Last read ") + hhmm(g.as_of) + " ET" + (fresh ? "" : " · " + g.as_of.slice(0, 10))),
    row("GEX", g.gex === null ? "–" : (g.gex < 0 ? "−" : "+") + "$" + (Math.abs(g.gex) / 1e9).toFixed(1) + "B per 1%"),
    row("Gamma flip", g.gamma_flip === null ? "none within 3%" : String(Math.round(g.gamma_flip))),
    row("Distance to the flip", g.distance_to_flip_pct === null ? "–" : `${Math.abs(g.distance_to_flip_pct).toFixed(2)}% ${g.distance_to_flip_pct > 0 ? "above" : "below"} price`),
    row("SPX", g.spx === null ? "–" : g.spx.toFixed(2)),
    h("div", { class: "fread-note", style: "margin-top:8px" }, g.note || "Context only: says nothing about direction."));
}

function gexCard(c) {
  if (!c) return notLive();
  const row = (k, v) => h("div", { style: "display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13px" },
    h("span", { class: "sub" }, k), h("span", { class: "mono" }, v));
  const v = c.verdict, col = v === "PASS" ? "var(--teal)" : v === "FAIL" ? "var(--coral)" : "var(--blue)";
  return h("div", { style: "margin-top:8px" },
    h("div", { style: `font-size:17px;font-weight:600;color:${col}` }, v ? v : "Collecting"),
    h("div", { class: "sub", style: "margin:2px 0 8px" }, v ? "Evaluated once, by the written rule" :
      `No verdict until the evaluation · ${c.days_to_evaluation} trading days to go (at least)`),
    row("Live days scored", String(c.live_days)),
    row("GEX-below episodes", `${c.episodes} on ${c.episode_days} days (need 15 on 10)`),
    c.running ? row("Running size, below / above zero", `${c.running.below ?? "–"} / ${c.running.above ?? "–"}`) : null,
    h("div", { class: "fread-note", style: "margin-top:8px" }, c.rule || ""));
}

// Part 5 (VIXW timing, greeks vs premium): counts toward the written minimums, never results before the evaluation.
function part5Card(c) {
  if (!c) return notLive();
  const row = (k, v) => h("div", { style: "display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13px" },
    h("span", { class: "sub" }, k), h("span", { class: "mono" }, v));
  const r = c.results, n = c.need || {};
  const res = k => h("span", { style: `color:${r[k] === "PASS" ? "var(--teal)" : "var(--coral)"}` }, r[k]);
  return h("div", { style: "margin-top:8px" },
    h("div", { style: `font-size:17px;font-weight:600;color:${r ? "var(--gold)" : "var(--blue)"}` }, r ? "Evaluated" : "Collecting"),
    h("div", { class: "sub", style: "margin:2px 0 8px" }, r ? "Evaluated once, by the written rules" :
      `No results until the evaluation · ${c.days_to_evaluation} trading days to go (at least)`),
    row("Live days scored", `${c.live_days} of ${n.live_days ?? 60}`),
    row("VIXW beyond ±1, days", `morning ${c.h4_days_am} · afternoon ${c.h4_days_pm} (need ${n.h4_days_each_window ?? 30} each)`),
    row("VIXW spikes", `${c.spikes} on ${c.spike_days} days (need ${n.spikes ?? 25} on ${n.spike_days ?? 15})`),
    r ? row("H4 VIXW flips by time of day", res("H4")) : null,
    r ? row("H4b spikes keep one direction", res("H4b")) : null,
    r ? row("H5 greeks beat premium", res("H5")) : null,
    h("div", { class: "fread-note", style: "margin-top:8px" }, c.rule || ""));
}

// Part 7 (H7 straddle decay, H8 liquidity withdrawal, H9 charm flow forecast): counts only before the evaluation.
function part7Card(c) {
  if (!c) return notLive();
  const row = (k, v) => h("div", { style: "display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13px" },
    h("span", { class: "sub" }, k), h("span", { class: "mono" }, v));
  const r = c.results, n = c.need || {};
  const res = k => h("span", { style: `color:${r[k] === "PASS" ? "var(--teal)" : "var(--coral)"}` }, r[k]);
  return h("div", { style: "margin-top:8px" },
    h("div", { style: `font-size:17px;font-weight:600;color:${r ? "var(--gold)" : "var(--blue)"}` }, r ? "Evaluated" : "Collecting"),
    h("div", { class: "sub", style: "margin:2px 0 8px" }, r ? "Evaluated once, by the written rules (Holm-corrected with the other live tests)" :
      `No results until the evaluation · ${c.days_to_evaluation} trading days to go (at least)`),
    row("Live days scored", `${c.live_days} of ${n.live_days ?? 60}`),
    row("H7 days with a top-fifth reading", `${c.h7_top_days} (need ${n.h7_top_days ?? 40})`),
    row("H8 liquidity events", `${c.h8_events} on ${c.h8_event_days} days (need ${n.h8_events ?? 25} on ${n.h8_event_days ?? 15})`),
    row("H9 afternoon days, |z| ≥ 1", `${c.h9_days} (need ${n.h9_days ?? 30})`),
    r ? row("H7 straddle decay → bigger moves", res("H7")) : null,
    r ? row("H8 liquidity pulled → bigger moves", res("H8")) : null,
    r ? row("H9 charm flow → direction", res("H9")) : null,
    h("div", { class: "fread-note", style: "margin-top:8px" }, c.rule || ""));
}

function regimeMap(cur) {
  const cell = (name, note, hi) => h("div", { style: `padding:14px 10px;border-radius:8px;text-align:center;border:1px solid ${cur && cur === name ? "var(--blue)" : "var(--line2)"};` +
      `background:${hi ? "rgba(122,167,255,.08)" : "var(--panel2)"}` },
    h("div", { style: "font-weight:600;font-size:13.5px" }, name), h("div", { class: "sub", style: "font-size:11.5px;margin-top:2px" }, note));
  const lab = t => h("div", { class: "mono", style: "font-size:11px;color:var(--dim);align-self:center;text-align:right" }, t);
  return h("div", {},
    h("div", { style: "display:grid;grid-template-columns:54px 1fr 1fr;gap:6px" },
      lab("U > 1.5"), cell("Chase", "urgent flow, little fear", true), cell("Capitulation", "urgent flow, high fear", true),
      lab("U ≤ 1.5"), cell("Low urgency, low fear", "name not in plan text", false), cell("Low urgency, high fear", "name not in plan text", false),
      h("span", {}), lab2("E ≤ 1.0"), lab2("E > 1.0 (high fear)")),
    h("div", { class: "sub", style: "font-size:11.5px;margin-top:8px" }, "Quadrant names other than Capitulation and Chase, and which of those two is high-fear, are open questions."));
}
const lab2 = t => h("div", { class: "mono", style: "font-size:11px;color:var(--dim);text-align:center" }, t);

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
    for (const key of ["spx", "spy", "opt"]) {
      const s = c[key]; if (!s) continue;
      const hs = s.h.slice(j, e + 1).filter(v => v !== null), ls = s.l.slice(j, e + 1).filter(v => v !== null);
      b[key] = { o: s.o[j], c: s.c[e], h: hs.length ? Math.max(...hs) : null, l: ls.length ? Math.min(...ls) : null,
        big: s.big ? s.big[e] : null, small: s.small ? s.small[e] : null };
    }
    out.push(b);
  }
  return out;
}

function cvdPanel(c) {
  const head = h("div", { class: "head" }, h("h2", {}, "CVD: buying vs selling, trade by trade"),
    h("span", { class: "sub" }, c ? `${c.day} · as of ${hhmm(c.as_of)} ET` : "SPY and SPXW 0DTE options"));
  if (!c || !c.times || !c.spx || !c.spx.o) return [head, h("div", { class: "empty", style: "margin-top:10px" },
    "Fills in during the session (9:31 AM–4:00 PM ET). For the last finished day, run:  engine cvd-day")];
  const seg = h("div", { role: "group", "aria-label": "Candle size", style: "display:inline-flex;border:1px solid var(--line2);border-radius:8px;overflow:hidden" },
    [1, 5, 15].map(tf => h("button", { type: "button", "aria-pressed": String(tf === CVD_TF.tf), class: "mono",
      style: `border:0;padding:5px 10px;font-size:12px;cursor:pointer;color:${tf === CVD_TF.tf ? "var(--ink)" : "var(--muted)"};background:${tf === CVD_TF.tf ? "var(--sel)" : "transparent"}`,
      onclick: () => { CVD_TF.tf = tf; try { localStorage.setItem("cvd_tf", tf); } catch (e) { }
        const el = document.getElementById("cvd-panel"); if (el) el.replaceChildren(...cvdPanel(c)); } }, tf + "m")));
  const sw = (col, dash) => svgEl({ width: 22, height: 8, "aria-hidden": "true" }, `<line x1="1" y1="4" x2="21" y2="4" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}" stroke-linecap="round"/>`);
  const legend = h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin:10px 0 4px;font-size:12px", class: "sub" }, seg,
    h("span", { style: "display:inline-flex;align-items:center;gap:6px" },
      svgEl({ width: 18, height: 12, "aria-hidden": "true" }, `<rect x="2" y="2" width="5" height="8" rx="1" fill="var(--blue)"/><rect x="11" y="2" width="5" height="8" rx="1" fill="var(--coral)"/>`),
      "All trades (candles: up / down)"),
    CVD_LINES.map(([k, name, col, dash]) => h("span", { style: "display:inline-flex;align-items:center;gap:6px" }, sw(col, dash),
      name + (k === "big" ? ` (SPY ≥ ${(c.spy_big / 1000).toFixed(0)}k shares, options ≥ ${c.opt_big} contracts)` : ""))),
    h("span", {}, "▲▼ price and CVD disagree · untested, not a signal"));
  const box = h("div", { style: "position:relative;margin-top:4px" });
  const tip = h("div", { class: "mono", style: "position:absolute;top:0;pointer-events:none;display:none;background:var(--panel2);border:1px solid var(--line2);" +
    "border-radius:8px;padding:8px 10px;font-size:11.5px;line-height:1.5;white-space:nowrap;z-index:2" });
  box.append(svgCvd(c, cvdBuckets(c, CVD_TF.tf), tip), tip);
  const note = h("div", { class: "fread-note", style: "margin-top:8px" },
    "Each trade is compared with the quote just before it (at the mid: the last price change decides), not guessed from a candle's colour. " +
    "Options count in deltas (contracts × delta × 100, SPX-share equivalents), multi-leg spreads left out. " +
    "Limits: live SPY condition flags aren't mapped yet, so late or odd-lot SPY prints can't be dropped; options cover the contracts the collector streams (nearest the money). " +
    (c.note || "Display only, never a buy or sell signal."));
  return [head, legend, box, note];
}

function svgCvd(c, B, tip) {
  const narrow = window.innerWidth < 700, W = narrow ? 420 : 960, L = narrow ? 50 : 64, R = 8;
  const nAll = Math.ceil(c.times.length / CVD_TF.tf), pw = W - L - R, slot = pw / Math.max(nAll, 1);
  const xp = k => L + (k + 0.5) * slot;
  const panels = [{ key: "spx", title: "SPX", h: 130, fmt: v => v.toFixed(0) }];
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
  const svg = svgEl({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `CVD chart, ${CVD_TF.tf}-minute candles: SPX, SPY CVD and SPXW 0DTE options CVD`,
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
    if (b.spx && b.spx.c !== null) t += row("SPX O / H / L / C", [b.spx.o, b.spx.h, b.spx.l, b.spx.c].map(v => v === null ? "–" : v.toFixed(2)).join(" / "));
    for (const [key, lab] of [["spy", "SPY"], ["opt", "Options"]]) if (b[key])
      t += row(`${lab} CVD`, kfmt(b[key].c) + chg(b[key])) + row(`${lab} big / small`, `${kfmt(b[key].big)} / ${kfmt(b[key].small)}`);
    for (const m of (c.div || []).filter(m => m.i >= b.j && m.i <= b.e)) t += `<div style="color:var(--muted)">${c.times[m.i]} ${m.line === "spy" ? "SPY" : "Options"}: price and CVD disagree (untested)</div>`;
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

// Refresh only the CVD panel each minute (the rest of the page stays put).
setInterval(async () => {
  const el = document.getElementById("cvd-panel"); if (!el || document.hidden) return;
  const d = await getJSON("/api/regime"); if (!d || d.error) return;
  el.replaceChildren(...cvdPanel((d.live || {}).cvd));
}, 60000);

load();
