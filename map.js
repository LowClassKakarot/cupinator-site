// Map status page: docs/map-status.yaml, method by method, with the test plan's progress.
"use strict";
const ST = { in_bot: ["IN BOT", "var(--gold)"], passed: ["PASSED", "var(--teal)"], failed: ["FAILED", "var(--coral)"],
  too_few: ["TOO FEW", "#c98a3a"], forward_only: ["FORWARD ONLY", "#a8572b"], testing: ["TESTING", "var(--blue)"],
  not_tested: ["NOT TESTED", "var(--faint)"] };
const SC = { done: "var(--teal)", now: "var(--blue)", next: "var(--faint)", locked: "var(--gold)", skipped: "var(--coral)" };
const P = { data: null, sel: store("cup.method") || "pull" };

async function load() { P.data = await getJSON("/api/map"); render(); }

function render() {
  const d = P.data || {}, app = $("#app");
  app.replaceChildren(topbar("Map status", [h("span", {}, "Source: docs/map-status.yaml + docs/confluence-web-test-plan.md")]));
  if (d.error) app.append(h("div", { class: "banner err" }, d.error));
  app.append(h("section", { class: "panel", "aria-label": "Test plan progress" }, h("h2", { style: "margin-bottom:12px" }, "Test plan progress"),
    h("div", { class: "scroll" }, h("div", { class: "steps" }, (d.steps || []).map(s => {
      const st = s.state || "next";
      return h("div", { class: "step " + st }, h("div", { class: "mono", style: `font-size:11px;color:${SC[st] || "var(--faint)"}` }, `STEP ${s.n} · ${st.toUpperCase()}`),
        h("div", { style: "font-size:12.5px;font-weight:500;margin-top:2px" }, s.name || ""));
    })))));
  const c = d.counts || {};
  app.append(h("section", { class: "cards6", "aria-label": "Status counts" },
    ["passed", "failed", "testing", "too_few", "forward_only", "not_tested"].map(k => h("div", { class: "panel tight" },
      h("div", { class: "k", style: "display:flex;align-items:center;gap:8px" }, h("span", { class: "sw", style: `background:${ST[k][1]};margin:0` }), ST[k][0]),
      h("div", { class: "big", style: "margin-top:2px" }, String(c[k] || 0))))));
  const ms = d.methods || [];
  const sel = ms.find(m => m.id === P.sel) || ms[0];
  const meths = {}, byId = {};
  for (const m of ms) { meths[m.id] = { name: m.name, layer: m.layer }; byId[m.id] = m; }
  app.append(h("div", { style: "display:flex;flex-direction:column;gap:16px" },
    h("section", { class: "panel", "aria-label": "Methods by layer" },
      h("div", { class: "head" }, h("h2", {}, "The web, method by method"), h("span", { class: "sub" }, `${c.in_bot || 0} in the bot · click a method for its result`)),
      h("div", { class: "webbox", id: "webnet" }),
      webLegend([["dot", "var(--gold)", "In the bot"], ["dot", "var(--teal)", "Passed"], ["dot", "var(--coral)", "Failed (dimmed)"],
        ["dot", "var(--blue)", "Testing"], ["dot", "#c98a3a", "Too few"], ["dot", "#a8572b", "Forward only"], ["dot", "#2a2a2d", "Not tested"],
        ["line", "#c9bfb6", "Feeds into"], ["dash", "var(--teal)", "Provides a target"], ["dots", "var(--coral)", "Gates"]])),
    sel ? h("aside", { class: "panel", "aria-label": "Selected method" },
      h("div", { class: "k" }, `L${sel.layer} ${(d.layers || [])[sel.layer] || ""}`.toUpperCase()),
      h("h2", { style: "font-size:18px;font-weight:700;margin:4px 0 6px" }, sel.name),
      h("span", { class: "pill", style: `color:${(ST[sel.status] || ST.not_tested)[1]}` }, (ST[sel.status] || ST.not_tested)[0]),
      h("div", { style: "display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin-top:14px;font-size:13px" },
        h("span", { style: "color:var(--dim)" }, "Test"), h("span", {}, sel.test || "–"),
        h("span", { style: "color:var(--dim)" }, "Result"), h("span", { class: "mono" }, sel.result || "–"),
        h("span", { style: "color:var(--dim)" }, "Next"), h("span", {}, sel.next || "–"),
        h("span", { style: "color:var(--dim)" }, "Fed by"), links(sel.id, 1, byId),
        h("span", { style: "color:var(--dim)" }, "Feeds into"), links(sel.id, 0, byId))) : null));
  drawWeb($("#webnet"), { layers: d.layers || [], methods: meths, ids: ms.map(m => m.id),
    original: new Set(ms.filter(m => m.original || m.status === "in_bot").map(m => m.id)),
    state: id => ({ cls: byId[id].status, title: (ST[byId[id].status] || ST.not_tested)[0] }),
    selected: sel ? sel.id : null, focus: !!sel, onPick: id => { P.sel = id; store("cup.method", id); render(); } });
}

function links(id, incoming, byId) {
  const kinds = { c: "", t: " (target)", g: " (gate)" };
  const list = WEB_EDGES.filter(e => (incoming ? e[1] : e[0]) === id).map(e => [incoming ? e[0] : e[1], e[2]]);
  return h("span", { style: "display:flex;flex-wrap:wrap;gap:6px" }, list.length ? list.map(([o, ty]) =>
    h("button", { class: "btn ghost", style: "min-height:32px;padding:3px 9px;font-size:12.5px",
      onclick: () => { P.sel = o; store("cup.method", o); render(); } }, (byId[o] ? byId[o].name : o) + kinds[ty])) : "–");
}
load();
