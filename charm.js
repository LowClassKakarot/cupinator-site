// Charm: where dealers' hedging from time decay alone would buy or sell, by SPX level and time (SPXW 0DTE).
// Today live (redrawn every minute; the map itself every 5) and past days. Display only: never a buy or sell signal.
"use strict";
const CH = { days: [], day: "live", c: null, col: null };

async function load() {
  const d = await getJSON("/api/cvd/days");
  CH.days = (d && d.days) || [];
  const want = decodeURIComponent(location.hash.slice(1)) || store("charm_day") || "live";
  CH.day = want === "live" || CH.days.some(x => x.day === want) ? want : "live";
  render();
  await openDay(CH.day);
}

async function fetchDay(day) {
  if (day === "live") { const r = await getJSON("/api/regime"); return r && !r.error ? ((r.live || {}).cvd || null) : null; }
  const c = await getJSON("/api/cvd/day?day=" + day);
  return c && !c.error ? c : null;
}

async function openDay(day) {
  CH.day = day; store("charm_day", day); history.replaceState(null, "", "#" + day);
  const el = document.getElementById("charm-panel");
  if (el) el.classList.add("loading");
  const c = await fetchDay(day);
  if (CH.day !== day) return;
  CH.c = c; CH.col = null;
  draw();
  if (el) el.classList.remove("loading");
  renderPicker();
}

function draw() {
  const el = document.getElementById("charm-panel"); if (!el) return;
  const c = CH.c, live = CH.day === "live";
  const head = h("div", { class: "head" }, h("h2", {}, live ? "Charm map · today" : "Charm map · " + CH.day),
    h("span", { class: "sub" }, live ? (c && c.as_of ? `as of ${hhmm(c.as_of)} ET · map redrawn every 5 min` : "fills in during the session")
      : new Date(CH.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })));
  if (!c || !c.charm) {
    cvdSwap(el, [head, h("div", { class: "empty", style: "margin-top:10px" }, live
      ? "The live map starts once the session has open interest and a few minutes of trades (9:31 AM onward, with engine live-gex running)."
      : "No charm map for this day yet. On the PC run:  engine cvd-history")]);
    renderRead();
    return;
  }
  cvdSwap(el, [head, h("div", { class: "cvd-legend", style: "margin-top:10px" },
      h("span", { class: "cvd-leg" }, "Green = dealers would buy, red = sell (next 30 min, time decay alone) · white line = SPX · hover a time for its read"),
      untestedTag()),
    charmBox(c, j => { CH.col = j; renderRead(); })]);
  renderRead();
}

// ---- The written read under the map: rebuilt every minute (live), and for whichever time you hover.
const near = (a, i) => { for (let k = i; k >= 0; k--) if (a[k] !== null && a[k] !== undefined) return a[k]; return null; };
function charmRead(c, j) {
  const m = c && c.charm; if (!m || !m.flow.length) return null;
  const last = j === null || j === undefined ? m.flow.length - 1 : j, col = m.flow[last], i = m.i[last], lv = m.levels;
  const spx = near((c.spx || {}).c || [], i);
  if (spx === null) return null;
  const rowOf = v => Math.max(0, Math.min(lv.length - 1, Math.round((v - lv[0]) / ((lv[1] - lv[0]) || 5))));
  const r0 = rowOf(spx), at = col[r0], mx = Math.max(...col.filter(v => v !== null).map(Math.abs), 0);
  const pts = l => { const d = l - spx; return `${Math.abs(d).toFixed(0)} points ${d >= 0 ? "above" : "below"} SPX`; };
  const out = [];
  const small = v => v === null || Math.abs(v) < 0.05 * mx;
  out.push(small(at) ? `At SPX's level (${spx.toFixed(0)}) the model shows close to no charm flow: time decay alone would barely move dealers' hedges over the next 30 minutes.`
    : `At SPX's level (${spx.toFixed(0)}) time decay alone would have dealers ${at > 0 ? "buying" : "selling"} about ${mfmt(Math.abs(at)).replace("+", "")} over the next 30 minutes.`);
  let bi = -1, si = -1;
  col.forEach((v, r) => { if (v === null) return; if (v > 0 && (bi < 0 || v > col[bi])) bi = r; if (v < 0 && (si < 0 || v < col[si])) si = r; });
  if (bi >= 0) out.push(`Biggest buying in this column: around ${lv[bi].toFixed(0)} (${mfmt(col[bi])}), ${pts(lv[bi])}.`);
  if (si >= 0) out.push(`Biggest selling: around ${lv[si].toFixed(0)} (${mfmt(col[si])}), ${pts(lv[si])}.`);
  const sgn = v => v === null || small(v) ? 0 : Math.sign(v);
  const flip = dir => {                                      // first level where the flow turns the other way
    const s0 = sgn(at) || sgn(col[r0 + dir] ?? null);
    if (!s0) return null;
    for (let r = r0 + dir; r >= 0 && r < lv.length; r += dir) if (sgn(col[r]) === -s0) return { l: lv[r], from: s0 };
    return null;
  };
  for (const [dir, word] of [[1, "Above"], [-1, "Below"]]) {
    const f = flip(dir);
    if (f) out.push(`${word} SPX the flow turns from ${f.from > 0 ? "buying" : "selling"} to ${f.from > 0 ? "selling" : "buying"} at about ${f.l.toFixed(0)} (${pts(f.l)}).`);
  }
  if (last >= 6) {                                           // the same column 30 minutes earlier, at SPX's level then
    const pc = m.flow[last - 6], ps = near(c.spx.c, m.i[last - 6]);
    const was = ps === null ? null : pc[rowOf(ps)];
    if (was !== null && at !== null && !(small(at) && small(was)))
      out.push(`30 minutes earlier the flow at SPX's level was ${mfmt(was)}; now ${mfmt(at)} (${Math.abs(at) > Math.abs(was) ? "bigger" : "smaller"}).`);
  }
  const first = m.flow[0].filter(v => v !== null).map(Math.abs), f0 = first.length ? Math.max(...first) : 0;
  if (f0 > 0 && mx > 0 && last > 0) { const r = mx / f0;
    out.push(`The biggest number in this column is ${r.toFixed(1)}× the first column's (${t12(m.times[0])})` +
      (r >= 1.1 ? ": charm speeds up as expiry gets closer." : r <= 0.9 ? ": smaller, as price has moved away from where the open interest sits." : ", about the same.")); }
  return { time: t12(m.times[last]), spx, lines: out, hovered: j !== null && j !== undefined };
}

function renderRead() {
  const el = document.getElementById("charm-read"); if (!el) return;
  const r = charmRead(CH.c, CH.col);
  const kids = [h("div", { class: "head" }, h("h2", {}, "What the map says" + (r ? ` · ${r.time} ET` : "")),
    h("span", { class: "sub" }, r ? (r.hovered ? "the time you're pointing at" : CH.day === "live" ? "latest column · updates every minute" : "last column of the day · hover the map for any time") : ""))];
  if (!r) kids.push(h("div", { class: "empty", style: "margin-top:8px" }, "Nothing to read yet."));
  else kids.push(h("ul", { class: "charm-read" }, r.lines.map(t => h("li", {}, t))),
    h("div", { class: "fread-note", style: "margin-top:10px" }, "A model of dealer hedging from time decay alone, with an assumed dealer side. It describes the map; it doesn't say where SPX will go, and it is untested. Not a buy or sell signal."));
  el.replaceChildren(...kids);
}

function renderPicker() {
  const el = document.getElementById("charm-picker"); if (!el) return;
  const opts = [["live", "Today (live)"], ...CH.days.map(x => [x.day, x.day])];
  const i = opts.findIndex(o => o[0] === CH.day);
  const btn = (label, k, dis, aria) => h("button", { type: "button", class: "btn ghost mono", "aria-label": aria, disabled: dis, onclick: () => openDay(opts[i + k][0]) }, label);
  const sel = h("select", { "aria-label": "Day", class: "mono", style: "background:#000;color:var(--ink);border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:13px",
    onchange: e => openDay(e.target.value) }, opts.map(([v, t]) => { const o = h("option", { value: v }, t); if (v === CH.day) o.selected = true; return o; }));
  el.replaceChildren(h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:8px" },
    btn("‹ Older", 1, i < 0 || i >= opts.length - 1, "Older day"), sel, btn("Newer ›", -1, i <= 0, "Newer day")));
}

function render() {
  const app = $("#app");
  app.replaceChildren(topbar("Charm", [h("span", {}, "Dealer hedging from time decay · display only")]));
  app.append(h("div", { class: "banner" }, "Where SPXW 0DTE dealers' hedging from time decay alone would buy or sell, at each SPX level through the day. " +
    "A model with an assumed dealer side; it never says buy or sell, and it is untested."));
  app.append(h("section", { class: "panel", id: "charm-picker", "aria-label": "Pick a day" }));
  app.append(h("section", { class: "panel", id: "charm-panel", "aria-label": "Charm map" }));
  app.append(h("section", { class: "panel", id: "charm-read", "aria-label": "What the map says", "aria-live": "polite" }));
  app.append(h("section", { class: "panel", id: "charm-about", "aria-label": "What the charm map is" },
    h("details", { class: "cvd-explain", open: "" }, h("summary", {}, "What the charm map is"), ...charmExplain({ sources: CH.day === "live" ? null : {} }))));
  renderPicker();
}

setInterval(async () => {                                     // live: refresh the map and its read every minute
  if (CH.day !== "live" || document.hidden) return;
  const c = await fetchDay("live");
  if (CH.day !== "live" || !c) return;
  const hover = CH.col; CH.c = c; draw(); CH.col = hover; renderRead();
}, 60000);

addEventListener("keydown", e => {
  if (e.target.closest && e.target.closest("input,select,textarea")) return;
  const opts = ["live", ...CH.days.map(x => x.day)], i = opts.indexOf(CH.day);
  if (e.key === "ArrowLeft" && i < opts.length - 1) openDay(opts[i + 1]); else if (e.key === "ArrowRight" && i > 0) openDay(opts[i - 1]);
});
load();
