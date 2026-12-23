// CVD Backtests: past days' CVD charts (SPX, ES, SPY and SPXW 0DTE options), one day at a time. Display only:
// nothing here is a buy or sell signal, and the divergence marks are untested. Files: engine cvd-history.
"use strict";
const CB = { days: [], day: null, chart: null, err: null };

async function load() {
  const d = await getJSON("/api/cvd/days");
  if (d && d.error) CB.err = d.error; else CB.days = d.days || [];
  const want = decodeURIComponent(location.hash.slice(1)) || store("cvd_day");
  CB.day = CB.days.some(x => x.day === want) ? want : (CB.days[0] || {}).day || null;
  render();
  if (CB.day) await openDay(CB.day);
}

async function openDay(day) {
  if (CB.day !== day) CVD_VIEW.v = null;               // a new day opens zoomed out
  CB.day = day; store("cvd_day", day);
  history.replaceState(null, "", "#" + day);
  const el = document.getElementById("cvd-panel");
  if (el) {                                          // keep the old chart on screen, dimmed, until the new day is in
    if (el.querySelector(".cvd-chartbox")) el.classList.add("loading");
    else el.replaceChildren(h("div", { class: "empty", style: "margin-top:10px" }, "Loading " + day + " …"));
  }
  const c = await getJSON("/api/cvd/day?day=" + day);
  CB.chart = c && !c.error ? c : null;
  if (CB.day !== day) return;                       // another day was picked meanwhile
  renderPicker();
  if (el) { cvdSwap(el, cvdPanel(CB.chart, { past: true, title: "CVD · " + day,
    empty: c && c.error ? c.error : "No chart for this day." })); el.classList.remove("loading"); }
  document.querySelectorAll("#cvd-days tr[data-day]").forEach(tr => tr.setAttribute("aria-current", tr.dataset.day === day ? "true" : "false"));
}

function step(k) {
  const i = CB.days.findIndex(x => x.day === CB.day), j = i + k;    // days are newest first
  if (i >= 0 && j >= 0 && j < CB.days.length) openDay(CB.days[j].day);
}

function renderPicker() {
  const el = document.getElementById("cvd-picker"); if (!el) return;
  const i = CB.days.findIndex(x => x.day === CB.day), cur = CB.days[i] || {};
  const btn = (label, k, dis, aria) => h("button", { type: "button", class: "mono", "aria-label": aria, disabled: dis,
    style: `border:1px solid var(--line2);background:var(--panel2);color:${dis ? "var(--faint)" : "var(--ink)"};border-radius:8px;padding:6px 12px;cursor:${dis ? "default" : "pointer"}`,
    onclick: () => step(k) }, label);
  const sel = h("select", { "aria-label": "Day", class: "mono",
    style: "background:var(--panel2);color:var(--ink);border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:13px",
    onchange: e => openDay(e.target.value) },
    CB.days.map(x => { const o = h("option", { value: x.day }, x.day); if (x.day === CB.day) o.selected = true; return o; }));
  const src = cur.sources || {}, chip = (on, label) => h("span", { class: "mono", style: `font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid var(--line2);color:${on ? "var(--ink)" : "var(--faint)"}` }, (on ? "● " : "○ ") + label);
  el.replaceChildren(h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:8px" },
    btn("‹ Older", 1, i < 0 || i >= CB.days.length - 1, "Older day"), sel, btn("Newer ›", -1, i <= 0, "Newer day"),
    h("span", { style: "flex:1" }),
    chip(!!src.opt, "Options"), chip(!!src.es, "ES"), chip(!!src.spy, "SPY")));
}

function render() {
  const app = $("#app");
  app.replaceChildren(topbar("CVD Backtests", [h("span", {}, "Past days · display only"), h("span", {}, `${CB.days.length} days`)]));
  app.append(h("div", { class: "banner" }, "Past days' buying vs selling, trade by trade. A research view, not a strategy: it never says buy or sell, " +
    "and the ▲▼ marks (price and CVD disagreeing) are untested."));
  if (CB.err) app.append(h("div", { class: "banner" }, CB.err));
  if (!CB.days.length) {
    app.append(h("section", { class: "panel" }, h("div", { class: "empty" }, "No past days yet. On the PC run:  engine cvd-history")));
    return;
  }
  app.append(h("section", { class: "panel", id: "cvd-picker", "aria-label": "Pick a day" }));
  app.append(h("section", { class: "panel", id: "cvd-panel", "aria-label": "CVD chart" }));
  const f = v => v === null || v === undefined ? "–" : kfmt(v);
  app.append(h("section", { class: "panel", id: "cvd-all", "aria-label": "All days" },
    h("div", { class: "head" }, h("h2", {}, "All days"), h("span", { class: "sub" }, "Where each line ended the day · tap a day to open it")),
    h("div", { class: "scroll", style: "margin-top:8px" }, h("table", { id: "cvd-days", style: "width:100%;border-collapse:collapse;font-size:13px;min-width:520px" },
      h("thead", {}, h("tr", {}, ["Day", "SPX change", "ES CVD", "SPY CVD", "Options CVD"].map((t, k) =>
        h("th", { style: `text-align:${k ? "right" : "left"};padding:6px 8px;color:var(--muted);font-weight:500;border-bottom:1px solid var(--line2)` }, t)))),
      h("tbody", {}, CB.days.map(x => h("tr", { "data-day": x.day, tabindex: "0", style: "cursor:pointer",
          onclick: () => { openDay(x.day); window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" }); },
          onkeydown: e => { if (e.key === "Enter") openDay(x.day); } },
        h("td", { class: "mono", style: "padding:6px 8px;border-bottom:1px solid var(--line)" }, x.day),
        ...[x.spx_chg === null || x.spx_chg === undefined ? "–" : (x.spx_chg > 0 ? "+" : x.spx_chg < 0 ? "−" : "") + Math.abs(x.spx_chg).toFixed(2),
          f(x.es_cvd), f(x.spy_cvd), f(x.opt_cvd)].map(v => h("td", { class: "mono", style: "padding:6px 8px;text-align:right;border-bottom:1px solid var(--line)" }, v)))))))));
  renderPicker();
}

addEventListener("keydown", e => {
  if (e.target.closest && e.target.closest("input,select,textarea")) return;
  if (e.key === "ArrowLeft") step(1); else if (e.key === "ArrowRight") step(-1);
});
load();
