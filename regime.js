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
      panel("Part 7 forward test", "Straddle decay, liquidity, charm forecast · counts only until the evaluation", part7Card(live.part7_forward)),
      panel("CVD forward test", "Parts 8–9: divergence, options lead, absorption, big vs small · counts only until the evaluation",
        cvdTestCard(live.part8_forward, live.part9_forward)))));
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

// Parts 8-9 (H10-H14, tick-by-tick CVD): counts only before each evaluation. Part 9 counts live days from Dec 22.
function cvdTestCard(c8, c9) {
  if (!c8 && !c9) return notLive();
  const row = (k, v) => h("div", { style: "display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13px" },
    h("span", { class: "sub" }, k), h("span", { class: "mono", style: "text-align:right" }, v));
  const res = (r, k) => h("span", { style: `color:${r[k] === "PASS" ? "var(--teal)" : "var(--coral)"}` }, r[k]);
  const head = (c, label) => h("div", { style: "margin-top:8px" },
    h("div", { style: `font-size:15px;font-weight:600;color:${c.results ? "var(--gold)" : "var(--blue)"}` }, `${label}: ${c.results ? "Evaluated" : "Collecting"}`),
    h("div", { class: "sub", style: "margin:2px 0 4px" }, c.results ? "Evaluated once, by the written rules" :
      `No results until the evaluation · ${c.days_to_evaluation} trading days to go (at least)`));
  const out = h("div", {});
  if (c8) {
    const n = c8.need || {}, r = c8.results;
    out.append(head(c8, "Part 8 (from Dec 15)"),
      row("Live days scored", `${c8.live_days} of ${n.live_days ?? 60}`),
      row("H10 divergences", `${c8.h10_divergences} on ${c8.h10_days} days (need ${n.h10_divergences ?? 40} on ${n.h10_days ?? 20})`),
      row("H11 full days (options vs ES)", `${c8.h11_full_days} (need ${n.h11_full_days ?? 40})`),
      row("H12 absorption events", `${c8.h12_events} on ${c8.h12_days} days (need ${n.h12_events ?? 25} on ${n.h12_days ?? 15})`),
      ...(r ? [row("H10 divergence → reversal", res(r, "H10")), row("H11 options lead ES", res(r, "H11")), row("H12 absorption → bigger moves", res(r, "H12"))] : []));
  }
  if (c9) {
    const n = c9.need || {}, r = c9.results, bc = c9.big_trade_classification;
    const pc = v => v === null || v === undefined ? "–" : Math.round(v * 100) + "%";
    out.append(head(c9, "Part 9 (from Dec 22)"),
      row("Live days scored", `${c9.live_days} of ${n.live_days ?? 60}`),
      row("H13 residual absorption events", `${c9.h13_events} on ${c9.h13_days} days (need ${n.h13_events ?? 40} on ${n.h13_days ?? 20})`),
      row("H14 big-vs-small events", `${c9.h14_events} on ${c9.h14_days} days (need ${n.h14_events ?? 40} on ${n.h14_days ?? 20})`),
      row("H15 options-flow-ahead events", `${c9.h15_events ?? 0} on ${c9.h15_days ?? 0} days (need ${n.h15_events ?? 40} on ${n.h15_days ?? 20})`),
      ...(bc ? [row("Big SPY trades: side from", `quote ${pc(bc.quote_rule)} · tick ${pc(bc.tick_test)} · none ${pc(bc.unclassified)}`)] : []),
      ...(bc && bc.weak ? [h("div", { class: "sub", style: "font-size:12px;color:var(--coral)" }, "Most big trades depend on the tick test: H14 rests on weak classification.")] : []),
      ...(r ? [row("H13 passive side wins", res(r, "H13")), row("H14 price follows big trades", res(r, "H14")), row("H15 SPX catches up with options flow", res(r, "H15"))] : []));
  }
  out.append(h("div", { class: "fread-note", style: "margin-top:8px" },
    "Holm-corrected over all 16 live tests at evaluation. Rules written down before any live day was scored (docs/preregistration_2026-12.md, Parts 8–9)."));
  return out;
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

// Refresh only the CVD panel each minute (the rest of the page stays put).
setInterval(async () => {
  const el = document.getElementById("cvd-panel"); if (!el || document.hidden) return;
  const d = await getJSON("/api/regime"); if (!d || d.error) return;
  cvdSwap(el, cvdPanel((d.live || {}).cvd));                 // open extra charts stay open, no jump
}, 60000);

load();
