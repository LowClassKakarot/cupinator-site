// Live page: polls /api/live every 5 seconds and plays each signal's checks through the confluence web.
"use strict";
const S = {
  ticker: store("cup.ticker") || "", data: null, sel: null, step: 0, playing: true, lastNewest: null,
  speed: Number(store("cup.speed")) || 900, timer: null,
};
const RES = { pass: "PASS", fail: "FAIL", info: "INFO", skipped: "SKIPPED" };
const OUT = { posted: ["POSTED", "var(--teal)"], vetoed: ["VETOED", "var(--coral)"], near_miss: ["NEAR MISS", "var(--gold)"] };
const SET_NAMES = { confluence: "DNF + SkyySPX", bangers: "Bangers", prepbuy: "Prep buys", setups: "Contract setups",
  prints: "Big prints", printsv2: "Big prints v2", fadeback: "Fade-back", touchflip: "Touch flip", eodema: "SPX MOC" };

async function poll() {
  const d = await getJSON("/api/live" + (S.ticker ? "?ticker=" + encodeURIComponent(S.ticker) : ""));
  S.data = d;
  if (!S.ticker && d.ticker) S.ticker = d.ticker;
  const newest = (d.signals || [])[0];
  if (newest && newest.id !== S.lastNewest) {                  // a new signal: play it
    const first = S.lastNewest === null;
    S.lastNewest = newest.id;
    if (!first || S.sel === null) select(newest.id, !first);
  }
  if (!signal() && (d.open || []).length) select(d.open[0].id, false);   // nothing chosen: show what it's watching
  render();
}

function allSignals() { return [...((S.data && S.data.open) || []), ...((S.data && S.data.signals) || [])]; }
function signal() { return allSignals().find(s => s.id === S.sel) || null; }

function select(id, play = true) {
  S.sel = id;
  const sig = signal();
  S.step = play && !reduced() ? 0 : (sig ? sig.checks.length : 0);
  S.playing = play && !reduced();
  startTimer();
}

function startTimer() {
  clearInterval(S.timer);
  S.timer = setInterval(() => {
    const sig = signal();
    if (!S.playing || !sig) return;
    if (S.step >= sig.checks.length) { S.playing = false; renderWeb(); return; }
    S.step += 1;
    renderWeb();
  }, S.speed);
}

function render() {
  const d = S.data || {};
  const app = $("#app");
  app.replaceChildren();
  const age = d.scan_age_s;
  const meta = [
    h("span", {}, h("span", { style: `color:${d.market_open ? "var(--teal)" : "var(--faint)"}` }, "● "),
      d.market_open ? "Market open" : "Market closed"),
    h("span", {}, d.now ? new Date(d.now).toLocaleTimeString("en-US", { timeZone: "America/New_York" }) + " ET" : ""),
    h("span", {}, d.last_scan ? `Last scan ${hhmm(d.last_scan)} · ${age < 120 ? age + "s" : Math.round(age / 60) + " min"} ago` : "No scan yet"),
    h("span", {}, `${(d.tickers || []).length} tickers`),
    h("span", {}, "Read-only · never places orders"),
  ];
  app.append(topbar("Live", meta));
  if (d.error) app.append(h("div", { class: "banner err" }, d.error));
  else if (!d.trading_day) app.append(h("div", { class: "banner" }, "Market closed today. Showing the last day the bot recorded."));
  else if (!d.market_open) app.append(h("div", { class: "banner" }, "Market closed. Updates resume at the open."));
  else if (!d.last_scan || (age !== null && age > 300)) app.append(h("div", { class: "banner" },
    d.last_scan ? `The last scan was ${Math.round(age / 60)} minutes ago. Is the bot running?` : "No scan yet today."));
  app.append(tickers(d));
  app.append(h("div", { class: "row" }, h("section", { class: "grow", "aria-label": "Market state", style: "display:flex;flex-direction:column;gap:12px" },
    stateCards(d), gates(d)), levels(d)));
  app.append(h("section", { class: "panel", id: "web", "aria-label": "Confluence check" }));
  renderWeb();
  app.append(log(d));
}

function tickers(d) {
  return h("section", { class: "tickers", "aria-label": "Tickers" }, (d.tickers || []).map(t => {
    const g = t.gamma === "negative" ? ["−γ", "neg"] : t.gamma === "positive" ? ["+γ", "pos"] : ["γ ?", ""];
    return h("button", { class: "tick", "aria-pressed": String(t.ticker === d.ticker), onclick: () => {
        S.ticker = t.ticker; store("cup.ticker", t.ticker); poll(); } },
      h("span", { class: "t1" }, h("b", {}, t.ticker), h("span", { class: "mono " + signCls(t.change_pct), style: "font-size:12px" }, pct(t.change_pct, 2))),
      h("span", { class: "mono", style: "font-size:13px" }, t.price === null ? "–" : num(t.price)),
      h("span", { class: "t3" }, h("span", { class: "gtag " + g[1] }, g[0]), h("span", {}, "Trend: " + (t.trend || "–")),
        t.error ? h("span", { class: "neg", title: t.error }, "error") : null));
  }));
}

function stateCards(d) {
  const st = d.state || {}, g = st.gex || {}, tr = st.trend || {};
  const price = st.price;
  const regime = g.regime ? (g.regime === "negative" ? "Negative" : "Positive") : "No reading";
  const flipTxt = g.gamma_flip && price ? `Price ${num(Math.abs(price - g.gamma_flip), 1)} ${price < g.gamma_flip ? "below" : "above"} the flip at ${num(g.gamma_flip, 0)}.` : "No GEX levels stored for this ticker today.";
  return h("div", { class: "cards3" },
    h("div", { class: "panel tight" }, h("div", { class: "k" }, `Gamma regime · ${d.ticker || ""}`),
      h("div", { class: "big", style: `color:${g.regime === "negative" ? "var(--orange)" : g.regime ? "var(--teal)" : "var(--muted)"}` }, regime),
      h("div", { class: "sub" }, flipTxt)),
    h("div", { class: "panel tight" }, h("div", { class: "k" }, `Walls · UW GEX${g.time ? ", " + hhmm(g.time) : ""}`),
      h("div", { class: "mono", style: "display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin-top:6px;font-size:13px" },
        h("span", { style: "color:var(--dim)" }, "Call wall"), h("span", {}, g.call_wall ? num(g.call_wall, 0) : "–"),
        h("span", { style: "color:var(--dim)" }, "Magnet"), h("span", {}, g.gamma_magnet ? num(g.gamma_magnet, 0) : "–"),
        h("span", { style: "color:var(--dim)" }, "Put wall"), h("span", {}, g.put_wall ? num(g.put_wall, 0) : "–"))),
    h("div", { class: "panel tight" }, h("div", { class: "k" }, "Trend read"),
      h("div", { class: "big" }, tr.direction ? tr.direction[0].toUpperCase() + tr.direction.slice(1) : "–"),
      h("div", { class: "sub" }, tr.size !== undefined && tr.size !== null
        ? `Size ${num(tr.size, 2)}× · efficiency ${num(tr.efficiency, 2)} · ${tr.vwap_share !== null && tr.vwap_share !== undefined ? Math.round(tr.vwap_share * 100) + "% on its VWAP side" : "VWAP –"}`
        : "Not enough candles yet")));
}

function gates(d) {
  const st = d.state || {}, g = st.gex || {}, tr = st.trend || {};
  const G = [
    ["Trend read", tr.direction ? (tr.direction === "none" ? "NO TREND" : tr.direction.toUpperCase()) : "NO DATA", tr.direction ? 1 : 0,
      !tr.direction ? "No scan recorded yet" : tr.direction !== "none" ? `Triggers against it are skipped (DNF set)` : "Both sides allowed"],
    ["Gamma regime", g.regime ? (g.regime === "negative" ? "−γ" : "+γ") : "NO DATA", g.regime ? 1 : 0,
      g.regime ? (g.regime === "negative" ? "Below the flip: trend setups" : "Above the flip: fades and pins") : "Not recorded today"],
    ["Time window", d.window || "CLOSED", 2, "Logged, not filtered (test plan step 1)"],
    ["Event window", "NOT LIVE", 0, "Testing in step 1; not a live gate yet"],
    ["Expected-move chase", "NOT LIVE", 0, "Testing in step 1; not a live gate yet"],
    ["Market Tide", "NOT LIVE", 0, "Testing in step 1 (prep buys read the flow)"],
  ];
  return h("div", { class: "panel tight" },
    h("div", { class: "head" }, h("h2", {}, "Gates right now"), h("span", { class: "mono", style: "font-size:11.5px;color:var(--dim)" }, "What each gate reads at the last scan")),
    h("div", { class: "gates" }, G.map(([name, state, k, note]) => h("div", { class: "gate" },
      h("div", { class: "gh" }, h("span", {}, name), h("span", { class: "pill", style: `color:${k === 1 ? "var(--teal)" : "var(--muted)"};font-weight:500` }, state)),
      h("div", { class: "gn" }, note)))));
}

function levels(d) {
  const st = d.state || {};
  const list = (st.levels || []).map(l => ({ ...l }));
  if (st.price) list.push({ name: `${d.ticker} now`, price: st.price, type: "now" });
  list.sort((a, b) => b.price - a.price);
  // stacked: two different level types within 0.10% of each other
  for (const a of list) a.stack = a.type !== "now" && list.some(b => b !== a && b.type !== "now" && b.type !== a.type && Math.abs(b.price - a.price) <= a.price * 0.001);
  return h("section", { class: "panel tight side", "aria-label": "Nearby levels" },
    h("div", { class: "head" }, h("h2", {}, `Levels near ${d.ticker || ""}`), h("span", { class: "k" }, "within 1.5%")),
    list.length ? h("div", { style: "display:flex;flex-direction:column;gap:3px;margin-top:10px" }, list.map(l =>
      h("div", { class: "lvl" + (l.type === "now" ? " now" : l.stack ? " stack" : "") },
        h("span", { class: "p" }, num(l.price)), h("span", { class: "n" }, l.name),
        h("span", { class: "tag" }, l.type === "now" ? "NOW" : l.stack ? "STACK" : String(l.type).toUpperCase()))))
      : h("div", { class: "empty", style: "margin-top:10px" }, "No levels recorded yet"));
}

function renderWeb() {
  const box = $("#web");
  if (!box) return;
  const d = S.data || {}, M = d.methods || { layers: [], methods: {}, original: [] };
  const sig = signal();
  const checks = sig ? sig.checks : [];
  if (sig && sig.open && !S.playing) S.step = checks.length;        // an open setup keeps growing: show every check so far
  const shown = checks.slice(0, S.step);
  const cur = S.playing && S.step < checks.length ? checks[S.step] : null;
  const waitingOn = sig && sig.open && !cur && sig.next ? sig.next : null;   // an open setup: the method it waits on
  const used = new Set(checks.map(c => c.method));
  const last = {};
  for (const c of shown) last[c.method] = c;
  const orig = new Set(M.original);
  // the 38 map methods always; the bot's own checks (dashed outline) only when this signal used them
  if (waitingOn) used.add(waitingOn);
  const ids = Object.keys(M.methods).filter(k => M.methods[k].layer >= 0 && (k in MAP_IDS || used.has(k)));
  const meths = {};
  for (const k of ids) meths[k] = { ...M.methods[k], bot: !(k in MAP_IDS) };
  const state = k => {
    const c = last[k];
    if ((cur && cur.method === k) || (waitingOn === k && !last[k])) return { cls: "check", title: cur ? "checking now" : "waiting on this" };
    if (c) return { cls: c.result, title: [RES[c.result], c.value, c.note].filter(Boolean).join(" · ") };
    return { cls: used.has(k) ? "queued" : "idle", title: used.has(k) ? "queued" : "not used by this signal" };
  };
  const path = shown.map(c => c.method).concat(cur ? [cur.method] : waitingOn ? [waitingOn] : []);
  let nowText = "No signal yet today. The newest one plays here as soon as the bot records it.";
  if (sig && sig.open && !cur) {
    nowText = `WATCHING · ${sig.ticker} ${sig.side} since ${hhmm(sig.time)} · waiting for ${sig.waiting || "the next check"}`;
  } else if (sig) {
    const [label] = OUT[sig.outcome] || [sig.outcome];
    nowText = cur ? `Checking ${M.methods[cur.method] ? M.methods[cur.method].name : cur.method}: ${[cur.value, cur.note].filter(Boolean).join(" · ")}`
      : `${label} · ${hhmm(sig.time)} · ${sig.reason || ""}${sig.stopped_by ? " (stopped by " + (M.methods[sig.stopped_by] || { name: sig.stopped_by }).name + ")" : ""}`;
  }
  box.replaceChildren(
    h("div", { class: "head", style: "align-items:center" },
      h("div", {}, h("h2", {}, sig ? `Confluence check · ${sig.ticker} ${sig.side} · ${SET_NAMES[sig.set] || sig.set}` : "Confluence check"),
        h("div", { class: "sub" }, "The blue thread follows the bot from the middle out, one check at a time: context in the centre, exits on the edge. Faded methods weren't used by this signal.")),
      h("div", { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap" },
        h("span", { class: "mono", style: "font-size:12px;color:var(--dim)" }, sig ? `Check ${Math.min(S.step, checks.length)} / ${checks.length}` : ""),
        h("label", { class: "sr", for: "speed" }, "Replay speed"),
        h("select", { id: "speed", class: "btn ghost", onchange: e => { S.speed = Number(e.target.value); store("cup.speed", S.speed); startTimer(); } },
          [[1500, "Slow"], [900, "Normal"], [400, "Fast"]].map(([v, l]) => h("option", { value: v, selected: v === S.speed }, l))),
        h("button", { class: "btn", disabled: !sig, onclick: () => { S.playing = !S.playing && !reduced(); if (S.step >= checks.length) S.step = 0; startTimer(); renderWeb(); } },
          sig && S.playing ? "Pause" : "Play"),
        h("button", { class: "btn ghost", disabled: !sig, onclick: () => select(S.sel, true) }, "Replay"))),
    h("div", { class: "now" }, h("span", { class: "dot" + (cur ? " live" : ""), style: sig && !cur ? `background:${(OUT[sig.outcome] || [, "var(--teal)"])[1]}` : "" }),
      h("span", { class: "mono", style: "font-size:12.5px;color:#d6e3ff" }, nowText)),
    h("div", { class: "webbox", id: "webnet" }),
    webLegend([["dot", "var(--teal)", "Passed"], ["dot", "var(--coral)", "Failed or vetoed"], ["dot", "var(--info)", "Recorded only"],
      ["ring", "var(--blue)", "Waiting its turn"], ["line", "var(--blue)", "The signal's thread, in check order"],
      ["dash", "var(--teal)", "Provides a target"], ["dots", "var(--coral)", "Gates"], ["gold", "var(--gold)", "Original strategy"],
      ["bot", "#c3c7da", "Bot check not on the map"]]),
    shown.length ? h("div", { class: "steps-list", "aria-label": "Checks so far" }, shown.map((c, i) => h("div", { class: "sl" + (i === shown.length - 1 ? " cur" : "") },
      h("span", { class: "mono", style: "color:var(--dim)" }, String(i + 1)),
      h("span", { class: "dotc", style: `background:${{ pass: "var(--teal)", fail: "var(--coral)", info: "var(--info)" }[c.result] || "var(--faint)"}` }),
      h("span", {}, (M.methods[c.method] || { name: c.method }).name),
      h("span", { class: "mono", style: "color:var(--muted);font-size:11.5px" }, [RES[c.result], c.value, c.note].filter(Boolean).join(" · "))))) : "");
  drawWeb($("#webnet"), { layers: M.layers, methods: meths, ids, original: orig, state, path, current: cur ? cur.method : waitingOn,
    focus: !!sig && path.length > 0,
    hub: sig ? [`${sig.ticker} ${String(sig.side).toUpperCase()}`, hhmm(sig.time)] : ["WAITING", "for a signal"] });
}

function log(d) {
  const c = d.counts || {};
  const cols = "62px 64px 50px minmax(140px,190px) 96px minmax(0,1fr) 128px";
  return h("section", { class: "panel", "aria-label": "Signal log" },
    h("div", { class: "head" }, h("h2", {}, "Signal log · today"),
      h("span", { class: "mono", style: "font-size:12px;color:var(--dim)" },
        `${c.watching || 0} watching now · ${c.candidates || 0} decided · ${c.posted || 0} posted · ${c.vetoed || 0} vetoed · ${c.near_miss || 0} near misses`)),
    allSignals().length ? h("div", { class: "swipe" }, "Swipe the table sideways for more columns →") : null,
    allSignals().length ? h("div", { class: "scroll", style: "margin-top:10px" }, h("div", { class: "tbl" },
      h("div", { class: "tr th", style: `grid-template-columns:${cols}` }, ["TIME", "TICKER", "SIDE", "SET · SETUP", "RESULT", "WHY", "L0 → L5"].map(t => h("span", {}, t))),
      allSignals().map(s => {
        const [label, color] = s.open ? ["WATCHING", "var(--blue)"] : OUT[s.outcome] || [s.outcome, "var(--muted)"];
        return h("button", { class: "tr", style: `grid-template-columns:${cols}`, "aria-pressed": String(s.id === S.sel),
            onclick: () => { select(s.id, true); renderWeb(); document.getElementById("web").scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); render(); } },
          h("span", { class: "mono" }, hhmm(s.time)), h("b", {}, s.ticker), h("span", {}, s.side),
          h("span", {}, `${SET_NAMES[s.set] || s.set} · ${(d.methods.methods[s.setup] || { name: s.setup }).name}`),
          h("span", { class: "mono", style: `font-size:11.5px;font-weight:600;color:${color}` }, label),
          h("span", { style: "color:var(--muted)" }, s.open ? `waiting for ${s.waiting || "the next check"}` : s.reason || ""),
          h("span", { class: "squares" }, s.layers.map((r, i) => h("span", { class: "sq " + (r === "unused" ? "" : r), title: `L${i}: ${r}` }))));
      }))) : h("div", { class: "empty", style: "margin-top:10px" }, d.recorded === false ? "Waiting for the bot's first recorded scan." : "No candidates yet today."));
}

const MAP_IDS = {};
getJSON("/api/map").then(m => { for (const x of m.methods || []) MAP_IDS[x.id] = 1; renderWeb(); });
poll();
setInterval(poll, 5000);
