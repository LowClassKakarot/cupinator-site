// Backtests page: every number comes from the server (the framework's own scoring); this file only draws them.
"use strict";
const B = { range: store("cup.range") || "dev", cost: store("cup.cost") || "MID", sel: store("cup.test") || null, data: null, detail: null };
const RC = { pass: ["PASS", "var(--teal)"], fail: ["FAIL", "var(--coral)"], baseline: ["BASELINE", "var(--muted)"],
  too_few: ["TOO FEW", "var(--gold)"], no_history: ["NO HISTORY", "var(--gold)"], running: ["RUNNING", "var(--blue)"] };

async function load() {
  B.data = await getJSON("/api/backtests");
  const tests = B.data.tests || [];
  if (!tests.find(t => t.key === B.sel)) B.sel = tests.length ? tests[0].key : null;
  await loadDetail();
}
async function loadDetail() {
  B.detail = B.sel ? await getJSON(`/api/backtest?key=${encodeURIComponent(B.sel)}&range=${B.range === "dev" ? "dev" : "dev+second"}&cost=${B.cost}`) : null;
  render();
}
const R = t => (t.ranges || {})[B.range === "dev" ? "dev" : "second"] || { trades: 0 };

function render() {
  const d = B.data || {}, app = $("#app");
  app.replaceChildren(topbar("Backtests", [h("span", {}, d.updated ? `results.json ${d.updated.replace("T", " ")}` : ""),
    h("span", {}, "scored by cupinator/lab/framework.py")]));
  if (d.error) app.append(h("div", { class: "banner err" }, d.error));
  if (d.missing) app.append(h("div", { class: "banner" }, "No results yet. On the PC, run: .\\.venv\\Scripts\\python.exe scripts\\report.py --json"));
  const seg = (cur, opts, key, after) => h("div", { class: "seg", role: "group" }, opts.map(([v, l, dis]) =>
    h("button", { "aria-pressed": String(cur === v), disabled: dis, onclick: () => { B[key] = v; store("cup." + key, v); after(); } }, l)));
  app.append(h("section", { "aria-label": "Controls", style: "display:flex;flex-wrap:wrap;gap:12px;align-items:center" },
    seg(B.range, [["dev", "Development"], ["second", "+ Second check"], ["holdout", "Holdout (locked)", !d.holdout_open]], "range", loadDetail),
    seg(B.cost, [["LOW", "LOW"], ["MID", "MID"], ["HARSH", "HARSH"]], "cost", loadDetail),
    h("span", { class: "sub" }, B.range === "dev" ? `Decisions use development months only (before ${d.dev_end}).`
      : `Second check (${d.dev_end} to ${d.second_end}) shown for reference; it was partly seen by an earlier study.`)));
  const tests = d.tests || [];
  const base = tests.find(t => t.status === "baseline");
  const passed = tests.filter(t => t.status === "pass").length;
  app.append(h("section", { class: "cards4", "aria-label": "Summary" },
    card("Tests on file", String(tests.length), "trade files in data/backtest_trades/"),
    card("Passed", String(passed), "95th+ shuffle percentile in both halves, months better", passed ? "var(--teal)" : null),
    card(`Average · ${B.cost} costs`, base ? pct(R(base).avg && R(base).avg[B.cost]) : "–", base ? `${base.name}, ${R(base).trades} trades` : "", base && R(base).avg ? (R(base).avg[B.cost] > 0 ? "var(--teal)" : "var(--coral)") : null),
    card("Holdout", d.holdout_open ? "Open" : "Locked", `${d.holdout_start} onward · opens at step 8, once`, "var(--gold)")));
  const cols = "minmax(76px,96px) minmax(180px,1fr) 70px 86px 56px 80px 80px 74px 90px 104px";
  app.append(h("section", { class: "panel", "aria-label": "Test results" },
    h("div", { class: "head" }, h("h2", {}, "Every test, scored the same way"), h("span", { class: "sub" }, "Click a row for its months, breakdowns and exits")),
    tests.length ? h("div", { class: "swipe" }, "Swipe the table sideways for more columns →") : null,
    tests.length ? h("div", { class: "scroll", style: "margin-top:10px" }, h("div", { class: "tbl", style: "min-width:1100px" },
      h("div", { class: "tr th", style: `grid-template-columns:${cols}` }, ["STEP", "TEST", "TRADES", "AVG " + B.cost, "WIN", "1ST HALF", "2ND HALF", "MONTHS ↑", "SHUFFLE", "RESULT"].map(x => h("span", {}, x))),
      tests.map(t => {
        const r = R(t), [label, color] = RC[t.status] || [t.status, "var(--muted)"], a = r.avg ? r.avg[B.cost] : null;
        return h("button", { class: "tr", style: `grid-template-columns:${cols}`, "aria-pressed": String(t.key === B.sel),
            onclick: () => { B.sel = t.key; store("cup.test", t.key); loadDetail(); } },
          h("span", { class: "mono", style: "color:var(--dim);font-size:12px" }, t.step), h("span", {}, t.name),
          h("span", { class: "mono" }, (r.trades || 0).toLocaleString("en-US")),
          h("span", { class: "mono " + signCls(a), style: "font-weight:600" }, pct(a)),
          h("span", { class: "mono" }, r.win_pct === undefined ? "–" : Math.round(r.win_pct) + "%"),
          h("span", { class: "mono" }, pct(r.half1)), h("span", { class: "mono" }, pct(r.half2)),
          h("span", { class: "mono" }, r.months ? `${r.months_up}/${r.months}` : "–"),
          h("span", { class: "mono" }, r.shuffle1 === undefined ? "—" : `${r.shuffle1 ?? "–"} / ${r.shuffle2 ?? "–"}`),
          h("span", { class: "pill", style: `color:${color};justify-self:start` }, label));
      }))) : h("div", { class: "empty", style: "margin-top:10px" }, "No tests yet.")));
  app.append(detail());
}

function card(k, v, sub, color) {
  return h("div", { class: "panel tight" }, h("div", { class: "k" }, k), h("div", { class: "big", style: color ? `color:${color}` : "" }, v), h("div", { class: "sub" }, sub));
}

function hbar(v, scale = 4) {
  if (v === null || v === undefined) return h("span", { class: "hbar" });
  const w = Math.min(50, Math.abs(v) * scale);
  return h("span", { class: "hbar" }, h("i", { style: `width:${w}%;${v < 0 ? "transform:translateX(-100%);" : ""}background:${v >= 0 ? "var(--teal)" : "var(--coral)"}` }));
}

function detail() {
  const x = B.detail, t = ((B.data || {}).tests || []).find(t => t.key === B.sel);
  const wrap = h("div", { style: "display:flex;flex-direction:column;gap:16px" });
  if (!t) return wrap;
  if (!x || x.error) { wrap.append(h("div", { class: "banner err" }, (x && x.error) || "Could not load this test.")); return wrap; }
  const months = x.months || [];
  const max = Math.max(5, ...months.map(m => Math.abs(m.avg || 0)), ...months.map(m => Math.abs(m.all || 0)));
  const sc = 95 / max;
  const bars = h("div", { class: "bars", style: `grid-template-columns:repeat(${Math.max(1, months.length)},minmax(0,1fr))` }, months.map(m => {
    const v = m.avg || 0, hgt = Math.abs(v) * sc, col = m.zone === "dev" ? "var(--blue)" : "var(--violet)";
    return h("div", { class: "bar", title: `${m.month}: ${pct(m.avg)} (${m.n} trades)` },
      h("i", { style: `${v >= 0 ? `bottom:100px;height:${hgt}px` : `top:100px;height:${hgt}px`};background:${col};opacity:${v >= 0 ? 1 : .65}` }),
      h("i", { style: `left:-2px;right:-2px;height:2px;background:var(--ink);opacity:.55;${(m.all || 0) >= 0 ? `bottom:${100 + Math.abs(m.all || 0) * sc}px` : `top:${100 + Math.abs(m.all) * sc}px`}` }));
  }));
  const labels = h("div", { style: `display:grid;grid-template-columns:repeat(${Math.max(1, months.length)},minmax(0,1fr));gap:8px;margin-top:6px` },
    months.map(m => h("span", { class: "mono", style: "text-align:center;font-size:11px;color:var(--dim)" }, m.month.slice(2))));
  const group = (title, items, extra) => h("div", {}, h("div", { class: "k", style: "margin-bottom:6px" }, title + (extra || "")),
    items.length ? items.map(i => h("div", { class: "brow" }, h("span", {}, i.label), hbar(i.avg),
      h("span", { class: "mono " + signCls(i.avg), style: "text-align:right" }, pct(i.avg)), h("span", { class: "mono", style: "color:var(--dim);text-align:right" }, "n=" + i.n)))
      : h("div", { class: "sub" }, "Not recorded for this test"));
  wrap.append(h("div", { class: "row" },
    h("section", { class: "panel grow", "aria-label": "By month" }, h("h2", {}, `${t.name} · by month`),
      h("div", { class: "sub" }, `Average per trade after ${B.cost} costs; bar = this test, tick = every trigger that month`),
      months.length ? [bars, labels] : h("div", { class: "empty", style: "margin-top:10px" }, "No trades in this range"),
      h("div", { class: "legend" }, h("span", {}, h("i", { class: "sw", style: "background:var(--blue)" }), "Development"),
        h("span", {}, h("i", { class: "sw", style: "background:var(--violet)" }), "Second check (partly seen)"),
        h("span", {}, h("i", { class: "sw", style: "border:1px dashed var(--gold)" }), "Holdout, locked"))),
    h("section", { class: "panel side", "aria-label": "Breakdowns", style: "display:flex;flex-direction:column;gap:14px" }, h("h2", {}, "Where it works"),
      group("Time window", x.windows || []),
      group("Gamma regime", x.gamma || [], x.gamma_days ? ` (recorded days: ${x.gamma_days})` : ""),
      group("Trend read", x.trend || []))));
  wrap.append(h("section", { class: "panel", "aria-label": "Exits" },
    h("div", { class: "head" }, h("h2", {}, `Exits on the same entries · ${t.name}`), h("span", { class: "sub" }, "Entries unchanged, only the exit differs")),
    (x.exits || []).length > 1 ? h("div", { class: "exits" }, x.exits.map(e => h("div", { class: "erow" }, h("span", {}, e.name), hbar(e.avg),
      h("span", { class: "mono " + signCls(e.avg), style: "text-align:right" }, pct(e.avg)))))
      : h("div", { class: "sub", style: "margin-top:8px" }, "This trade file has no other exits saved yet (exit_* columns).")));
  return wrap;
}
load();
