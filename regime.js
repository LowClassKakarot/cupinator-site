// Regime Engine page: plan, progress and (from Phase 4) the engine's live read. Display only.
// Reads one public file, data/regime_engine/status.json, which the engine will write once it runs.
// No trade buttons, no Discord hooks, no strategy code. The site is public: nothing private belongs here.
"use strict";
const RE = { data: null, err: null };
const STATE = { not_started: ["NOT STARTED", "var(--faint)"], now: ["IN PROGRESS", "var(--blue)"], in_progress: ["IN PROGRESS", "var(--blue)"],
  done: ["PASSED", "var(--teal)"], passed: ["PASSED", "var(--teal)"], failed: ["FAILED", "var(--coral)"] };
const DOCS = "regime-engine/";

async function load() {
  try {
    const r = await fetch("data/regime_engine/status.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    RE.data = await r.json();
  } catch (e) { RE.err = "Could not read data/regime_engine/status.json (" + e.message + ")."; }
  render();
}

const card = (k, v, sub, color) => h("div", { class: "panel tight" }, h("div", { class: "k" }, k),
  h("div", { class: "big", style: color ? `color:${color}` : "" }, v), h("div", { class: "sub" }, sub));
const panel = (title, sub, ...kids) => h("section", { class: "panel", "aria-label": title },
  h("div", { class: "head" }, h("h2", {}, title), sub ? h("span", { class: "sub" }, sub) : null), ...kids);
const notLive = () => h("div", { class: "empty", style: "margin-top:10px" }, "Not live yet: Phase 4");

function render() {
  const d = RE.data || {}, app = $("#app"), ph = d.phase || {}, live = d.live || {};
  app.replaceChildren(topbar("Regime Engine", [h("span", {}, "Source: docs/regime-engine-plan.md"),
    h("span", {}, d.updated ? "status.json " + d.updated.slice(0, 16).replace("T", " ") : "")]));
  app.append(h("div", { class: "banner" }, "Research tool, not a strategy. It reads market data and scores it; it sends no orders, " +
    "no alerts and no Discord messages, and has no link to SkyySPX, DNF or bangers."));
  if (RE.err) app.append(h("div", { class: "banner err" }, RE.err));
  if (d.example) app.append(h("div", { class: "banner" }, "status.json is still the example file. Every number below fills in once the engine runs."));

  // ---- where the build stands
  const done = (d.checklist || []).filter(c => c.done).length, total = (d.checklist || []).length;
  const st = STATE[ph.state] || STATE.not_started;
  app.append(h("section", { class: "cards4", "aria-label": "Status" },
    card("Current phase", "Phase " + (ph.current ?? 0), ph.name || "", st[1]),
    card("Phase state", st[0], (d.phases || [])[ph.current ?? 0] ? "Gate: " + d.phases[ph.current ?? 0].gate : ""),
    card("Checklist", `${done} / ${total}`, "items done"),
    card("Live read", live.is_live ? "Live" : "Not live", live.is_live ? "as of " + hhmm(live.as_of) : "Shadow run starts in Phase 4", live.is_live ? "var(--teal)" : null)));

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
      h("div", { class: "k", style: "margin-bottom:6px" }, "The four scores · z-scores vs. the same minute over the past 20 sessions"),
      [["U", "Urgency", "How urgent the options flow is (size only): ¼(z|A| + zISO + zvelocity + zn)"],
       ["D", "Options direction", "Which way options flow leans: z of premium × |delta| × side"],
       ["C", "Cash / futures", "Which way shares and futures push: ⅓(zES OFI + zSPY OFI + zTICK)"],
       ["E", "Emotion", "How the market feels: ⅓(zS + zR + zVRP)"]].map(([a, b, c]) =>
        h("div", { style: "display:grid;grid-template-columns:28px minmax(110px,150px) minmax(0,1fr);gap:8px;padding:7px 0;border-top:1px solid var(--line);font-size:13px" },
          h("span", { class: "mono", style: "font-weight:600" }, a), h("span", {}, b), h("span", { class: "sub" }, c))),
      h("div", { class: "k", style: "margin:14px 0 6px" }, "Flagged events (logged, never alerted)"),
      h("ul", { class: "sub", style: "margin:0;padding-left:18px" },
        ["Hidden build-up: SPX moves < 0.3 × implied 15-min move, E rising 10 min, U > 1.5 with D one-sided",
         "Absorption: U > 2 or |C| > 2, but price moves < half of what Kyle's lambda predicts",
         "Exhaustion: was Capitulation or Chase, U drops below 0.5 while E stays high",
         "Options vs. cash divergence: D and C opposite for 5+ minutes",
         "Regime change: a new label that holds 3 minutes, with GEX sign"].map(t => h("li", {}, t))),
      h("div", { class: "k", style: "margin:14px 0 6px" }, "Before any live use, all must hold"),
      h("ul", { class: "sub", style: "margin:0;padding-left:18px" },
        ["Regimes show different 15-min forward return distributions out of sample",
         "Flagged events beat chance across ≥ 3 months of out-of-sample days",
         "4+ weeks of live readings match the backtest",
         "No single parameter change flips a result"].map(t => h("li", {}, t)))),
    h("section", { class: "panel side", "aria-label": "Regime map" }, h("h2", {}, "Regime map"),
      h("div", { class: "sub", style: "margin:4px 0 10px" }, "Urgency × emotion. A label must hold 3 minutes; each minute is tagged with GEX sign and distance to the gamma flip."),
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
        h("a", { href: DOCS + "regime-engine-plan.pdf", target: "_blank", rel: "noopener" }, "Implementation plan (PDF)"),
        h("span", { class: "sub", style: "margin-top:-8px" }, "8 pages: summary, then one section per phase"),
        h("a", { href: DOCS + "regime-engine-quantpad.md", target: "_blank", rel: "noopener" }, "QuantPad brief (Markdown)"),
        h("span", { class: "sub", style: "margin-top:-8px" }, "Every formula, threshold and data source, for loading into another tool")))));

  // ---- Phase 4 live dashboard (placeholders until the engine writes live data)
  app.append(h("div", { class: "k", style: "margin-top:6px" }, "Live dashboard · Phase 4"));
  app.append(h("div", { class: "row" },
    h("div", { class: "grow" }, panel("Now", "Regime, U and E over the last 60 minutes, GEX sign, distance to the gamma flip", notLive())),
    h("div", { class: "side" }, panel("Scorecard", "Live hit rates beside the backtest's", notLive()))));
  app.append(panel("Regime timeline", "Today's regimes as colored bands under the SPX price", notLive()));
  app.append(h("div", { class: "row" },
    h("div", { class: "grow" }, panel("Event log", "Each flagged event and the SPX move that followed", notLive())),
    h("div", { class: "side" }, panel("Feature breakdown", "Which inputs drive U and E right now", notLive()))));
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

load();
