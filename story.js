// Flow Story tab: the price candles with a callout at each unusually big burst of call or put buying or selling, and what
// price did in the 15 minutes after. Redrawn as the data comes in (every 30 s). Context only: it shows what happened
// next to each burst, not that the flow caused it, and it never says what to do.
// Loaded before flow.js, which owns the charts, the data loading and the replay; this file only adds the story.
"use strict";

// Fixed rules (set 2026-12-12, before looking at any day's result):
//   burst   = one side's net premium (calls or puts, bought minus sold) summed over 5 minutes
//   big     = at least 4x the day's typical 5-minute size so far (the median of the earlier ones; needs 10 of them,
//             so nothing before 09:45). Only what was known at that minute is used, so a callout never depends on
//             later data except for which nearby burst is the biggest.
//   spacing = the same kind (e.g. calls bought) at least 15 minutes apart: the biggest one wins
//   at most 12 a day, the biggest; outcome = price 15 minutes after the burst's last minute
const ST = { win: 5, ratio: 4, minPrior: 10, from: "09:45", gap: 15, max: 12, maxAll: 20, after: 15 };
const KIND = { calls: { name: "Calls", c: () => C_CALLS }, puts: { name: "Puts", c: () => C_PUTS } };

function median(a) { const s = [...a].sort((p, q) => p - q), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }

// v: the flow ticker's columns; price: the chart ticker's price at the same minutes; flip -1 for VIX / UUP, whose
// calls bought lean against stocks.
function storyEvents(v, price = v.price, flip = 1) {
  const n = v.t.length, cand = [];
  for (const kind of ["calls", "puts"]) {
    const run = v[kind] || [], own = run.map((x, i) => x === null || x === undefined ? null : x - (i && run[i - 1] !== null && run[i - 1] !== undefined ? run[i - 1] : 0));
    const sum = own.map((x, i) => { if (i < ST.win - 1) return null; let s = 0; for (let j = i - ST.win + 1; j <= i; j++) { if (own[j] === null) return null; s += own[j]; } return s; });
    for (let i = 0; i < n; i++) {
      if (sum[i] === null || v.t[i] < ST.from || v.t[i] >= "16:00") continue;
      const prior = sum.slice(0, Math.max(0, i - ST.win + 1)).filter(x => x !== null).map(Math.abs);
      if (prior.length < ST.minPrior) continue;
      const base = median(prior); if (!(base > 0)) continue;
      const r = Math.abs(sum[i]) / base;
      if (r < ST.ratio) continue;
      cand.push({ i, kind, side: sum[i] > 0 ? "bought" : "sold", amt: sum[i], r, lean: flip * (kind === "calls" ? 1 : -1) * Math.sign(sum[i]) });
    }
  }
  cand.sort((p, q) => q.r - p.r);
  const keep = [];
  for (const c of cand) {
    if (keep.length >= ST.max) break;
    if (keep.some(k => k.kind === c.kind && k.side === c.side && Math.abs(minOf(v.t[k.i]) - minOf(v.t[c.i])) < ST.gap)) continue;
    keep.push(c);
  }
  keep.sort((p, q) => p.i - q.i);
  const lastI = (() => { for (let i = n - 1; i >= 0; i--) if (price[i] !== null && price[i] !== undefined) return i; return -1; })();
  return keep.map((e, k) => {
    const t = v.t[e.i], m = minOf(t), p0 = price[e.i];
    let j = -1; for (let q = e.i; q < n && minOf(v.t[q]) <= m + ST.after; q++) if (price[q] !== null && price[q] !== undefined) j = q;
    const done = lastI >= 0 && minOf(v.t[lastI]) >= m + ST.after, p1 = j >= 0 ? price[j] : null;
    const move = p0 === null || p0 === undefined || p1 === null ? null : p1 - p0, flat = p0 ? p0 * 0.0002 : 0;   // within 0.02%: flat
    const how = move === null ? null : Math.abs(move) <= flat ? "flat" : Math.sign(move) === e.lean ? "with" : "against";
    return { ...e, n: k + 1, t, m, from: v.t[Math.max(0, e.i - ST.win + 1)], p0, move, how, done, mins: j >= 0 ? minOf(v.t[j]) - m : 0 };
  });
}

const signed = (x, d = 2) => (x >= 0 ? "+" : "−") + num(Math.abs(x), d);
const howWord = { with: "moved with the flow", against: "moved against the flow", flat: "barely moved" };
function evLines(e, tk) {
  const k = KIND[e.kind], who = e.src && e.src !== tk ? e.src + " " : "";
  const after = e.move === null ? "price n/a" : e.done ? `${tk} next 15 min: ${signed(e.move)}` : `${tk} so far (${e.mins} min): ${signed(e.move)}`;
  return [`${t12(e.t)} · ${who}${k.name} ${e.side}`, `${short(e.amt, true)} in 5 min · ${num(e.r, 1)}× usual`, after];
}

// Callout boxes in the bands above (flow leaning up: calls bought, puts sold) and below (leaning down) the candles, each
// with a line to the candle it belongs to. Boxes are spread so none overlap; what does not fit keeps its numbered dot.
function storyLayer(evs, tk) {
  return c => {
    const { svg, x, y, L, pw, T, ph, W, a, b, narrow } = c;
    const vis = evs.filter(e => e.m >= a && e.m <= b && e.p0 !== null && e.p0 !== undefined);
    const bw = 214, bh = 50, pitch = 58, lanes = 2, gap = 8;
    const place = (list, top) => {
      const lastR = Array(lanes).fill(-1e9), out = [];
      for (const e of list.sort((p, q) => p.m - q.m)) {
        const px = x(e.m), want = Math.min(W - bw - 4, Math.max(4, px - bw / 2));
        let lane = lastR.findIndex(r => r + gap <= want), left = want;
        if (lane < 0) { lane = lastR.indexOf(Math.min(...lastR)); left = lastR[lane] + gap; if (left + bw > W - 4 || Math.abs(left + bw / 2 - px) > 260) continue; }
        lastR[lane] = left + bw;
        const by = top ? T - 16 - bh - lane * pitch : T + ph + 26 + lane * pitch;
        out.push({ e, left, by, px });
      }
      return out;
    };
    const drawn = narrow ? [] : [...place(vis.filter(e => e.lean > 0), true), ...place(vis.filter(e => e.lean < 0), false)];
    const lines = s("g", {}), boxes = s("g", {}), dots = s("g", {});
    for (const { e, left, by, px } of drawn) {
      const col = KIND[e.kind].c(), py = y(e.p0), top = by < T;
      const ex = Math.min(left + bw - 10, Math.max(left + 10, px)), ey = top ? by + bh : by;
      lines.append(s("path", { d: `M${ex.toFixed(1)} ${ey}L${px.toFixed(1)} ${py.toFixed(1)}`, stroke: col, "stroke-width": 1, opacity: 0.55, fill: "none" }));
      const [l1, l2, l3] = evLines(e, tk);
      boxes.append(s("g", { class: "sbox" },
        s("rect", { x: left, y: by, width: bw, height: bh, rx: 7, fill: "#171a2a", stroke: col, "stroke-opacity": 0.55, "stroke-dasharray": e.side === "sold" ? "4 3" : null }),
        s("rect", { x: left, y: by + 8, width: 3, height: bh - 16, rx: 1.5, fill: col }),
        s("text", { x: left + 11, y: by + 15, class: "stx st1" }, `${e.n}  ${l1}`),
        s("text", { x: left + 11, y: by + 30, class: "stx" }, l2),
        s("text", { x: left + 11, y: by + 44, class: "stx " + (e.how ? "st-" + e.how : "") }, l3 + (e.how && e.done ? (e.how === "with" ? " ✓" : e.how === "against" ? " ✗" : "") : ""))));
    }
    for (const e of vis) {
      const col = KIND[e.kind].c(), px = x(e.m), py = y(e.p0);
      if (py < T - 2 || py > T + ph + 2) continue;
      if (narrow || !drawn.some(d => d.e === e)) {        // no box for it: a numbered badge, matching the list below
        const by = e.lean > 0 ? py - 13 : py + 13;
        dots.append(s("line", { x1: px, x2: px, y1: py, y2: by, stroke: col, "stroke-width": 1 }),
          s("circle", { cx: px, cy: by, r: 7, fill: col, stroke: "#0e1020", "stroke-width": 1.5 }),
          s("text", { x: px, y: by + 3.5, "text-anchor": "middle", class: "stx snum" }, String(e.n)));
      }
      dots.append(s("circle", { cx: px, cy: py, r: 3.5, fill: "#0e1020", stroke: col, "stroke-width": 2 }));
    }
    svg.append(lines, dots, boxes);
  };
}

function storyBar(d) {
  const today = todayET();
  const opts = [["live", "Today (live)"], ...(F.days || []).filter(x => x.day < today).map(x =>
    [x.day, `${x.day} (${new Date(x.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })})`])];
  const sel = h("select", { "aria-label": "Day", class: "pick", onchange: e => storyLoad(e.target.value) },
    opts.map(([id, txt]) => h("option", { value: id, selected: id === (F.sday || "live") ? "" : null }, txt)));
  const out = [h("div", { class: "zrow" }, h("span", { class: "k" }, "Day"), sel)];
  if (F.sday && F.sday !== "live" && d && d.tickers && !matchMedia("(min-width:901px)").matches) out.push(...replayRow());   // computers: in the pinned bar
  return out;
}

async function storyLoad(day) {
  if (day !== undefined) { F.sday = day; F.cut = null; store("cup.story.d", day); F.data = { loading: true, day }; render(); }
  if (F.sday === null) F.sday = store("cup.story.d") || "live";
  if (!F.days) { const r = await getJSON("/api/flow/days"); F.days = r.days || []; }
  if (F.sday !== "live" && !F.days.some(x => x.day === F.sday)) F.sday = "live";
  if (F.sday === "live") {
    const want = F.sday, d = await getJSON("/api/flow");
    if (F.sday !== want) return;
    if (F.data && !F.data.loading && !d.error && F.data.updated === d.updated && F.data.day === d.day) return;
    F.data = d; return render();
  }
  if (day === undefined && F.data && F.data.day === F.sday && !F.data.loading) return;     // a past day does not change
  const want = F.sday, got = await getJSON(`/api/flow?day=${want}&past=1`);
  if (F.sday === want) { F.data = got; render(); }
}

function renderStory() {
  const pastDay = F.sday && F.sday !== "live";
  document.body.classList.toggle("past", !!pastDay);
  const d = (pastDay ? cutView(F.data) : F.data) || {}, app = $("#app");
  resetCharts();
  app.replaceChildren(topbar("Flow Story", [h("span", {}, d.updated && !pastDay ? `Updated at ${hhmm(d.updated)} ET · ${d.day}` : d.day || "")]));
  app.append(h("section", { class: "panel pastbar", "aria-label": "Day" }, ...storyBar(d)));
  if (pastDay && d.tickers) app.append(quickReplay());
  if (d.loading) { app.append(h("div", { class: "empty" }, `Loading ${d.day === "live" ? "today" : d.day}…`)); return; }
  if (d.error) { app.append(h("div", { class: "banner err" }, d.error)); return; }
  const G = d.groups || { main: ["SPY", "SPX", "QQQ"] }, names = Object.keys(d.tickers || {}).filter(n => G.main.includes(n));
  if (!names.length) { app.append(h("div", { class: "banner err" }, "No SPX, SPY or QQQ flow saved for this day.")); return; }
  if (!names.includes(F.ticker)) F.ticker = names.includes("SPX") ? "SPX" : names[0];
  const tk = d.tickers[F.ticker];
  const hasPrem = sc => tk[sc] && tk[sc].t && (tk[sc].calls || []).some(x => x !== null);
  const sc = F.scope === "zero" && hasPrem("zero") ? "zero" : hasPrem("all") ? "all" : "zero", v = tk[sc];
  const warn = pastDay ? null : ageBanner(d); if (warn) app.append(warn);
  // Flow from: the chart ticker's own flow, one other ticker's (its bursts drawn on these candles), or all of them.
  const inv = (d.groups || {}).inverse || [];
  const srcOf = n => {                                    // that ticker's columns: 0DTE where chosen and collected
    const t2 = d.tickers[n], ok = k => t2[k] && t2[k].t && (t2[k].calls || []).some(x => x !== null);
    const k = F.scope === "zero" && ok("zero") ? "zero" : ok("all") ? "all" : null;
    return k ? { v: t2[k], sc: k } : null;
  };
  const pm = new Map(v.t.map((t, i) => [t, v.price[i]]));
  const evOf = n => {
    if (n === F.ticker) return hasPrem(sc) ? storyEvents(v).map(e => ({ ...e, src: n, flip: 1 })) : [];
    const o = srcOf(n); if (!o) return [];
    const f = inv.includes(n) ? -1 : 1;
    return storyEvents(o.v, o.v.t.map(t => pm.has(t) ? pm.get(t) : null), f).map(e => ({ ...e, src: n, flip: f, ssc: o.sc }));
  };
  const others = Object.keys(d.tickers).filter(n => n !== F.ticker && srcOf(n));
  if (F.src !== "own" && F.src !== "all" && !others.includes(F.src)) F.src = "own";
  const srcName = F.src === "own" ? F.ticker : F.src;
  let evs = F.src === "all" ? [F.ticker, ...others].flatMap(evOf).sort((p, q) => q.r - p.r).slice(0, ST.maxAll).sort((p, q) => p.m - q.m || p.r - q.r)
    : evOf(srcName);
  evs = evs.map((e, k) => ({ ...e, n: k + 1 }));
  app.append(h("section", { class: "panel toolbar stick", "aria-label": "What to show" },
    h("div", { class: "grp" }, h("span", { class: "k" }, "Chart"), seg("Ticker", names.map(n => [n, n]), F.ticker, id => { F.ticker = id; store("cup.flow.t", id); render(); })),
    others.length ? h("div", { class: "grp" }, h("span", { class: "k" }, "Flow from"),
      seg("Flow from", [["own", F.ticker], ...others.map(n => [n, n]), ["all", "All"]], F.src, id => { F.src = id; store("cup.story.src", id); render(); })) : null,
    hasPrem("zero") && hasPrem("all") ? seg("Expirations", (wide() ? [["zero", "0DTE only"], ["all", "All expirations"]] : [["zero", "0DTE"], ["all", "All exp"]]), sc, id => { F.scope = id; store("cup.flow.s", id); render(); }) : null,
    zoomButtons("Zoom the chart", f => zoomTo(f, F.hover ? (F.hover.m - F.view[0]) / (F.view[1] - F.view[0]) : 1), resetView),
    h("div", { class: "showing" }, `${F.ticker} candles · flow from ${F.src === "all" ? "every ticker" : srcName} · ${F.src === "own" ? SCOPE[sc] + " · " + v.source : "0DTE where collected, otherwise all expirations (the confluence tickers always all)"}`,
      h("span", { class: "zhint" }, " · drag the chart any way to move it · scroll or pinch to zoom · double-click to reset")),
    F.sday && F.sday !== "live" && d.tickers ? pinnedReplay() : null));
  const done = evs.filter(e => e.done && e.how), cnt = w => done.filter(e => e.how === w).length;
  const summary = F.src !== "own" ? (!evs.length ? `No unusually big bursts in ${F.src === "all" ? "any ticker's" : srcName + "'s"} flow so far.` :
    `${evs.length} big burst${evs.length > 1 ? "s" : ""} from ${F.src === "all" ? "every ticker" : srcName}, drawn on ${F.ticker}.` + (done.length ? ` 15 minutes after, ${F.ticker} moved with the flow ${cnt("with")} time${cnt("with") === 1 ? "" : "s"}, against it ${cnt("against")}, barely moved ${cnt("flat")}.` : ""))
    : !hasPrem(sc) ? "No call and put premium for this day (the 0DTE trade tape was not collected), so there is nothing to mark."
    : !evs.length ? "No unusually big bursts of call or put buying or selling so far." :
    `${evs.length} big burst${evs.length > 1 ? "s" : ""} so far.` + (done.length ? ` 15 minutes after: price moved with the flow ${cnt("with")} time${cnt("with") === 1 ? "" : "s"}, against it ${cnt("against")}, barely moved ${cnt("flat")}.` : "");
  const lv = tk.levels || { list: [] };
  const vp = v.price || [], spot = [...vp].reverse().find(x => x !== null && x !== undefined);
  const mtx = gexMatrix(tk, spot), pOn = hasPrem(sc);
  const badge = (txt, val, c) => h("span", { class: "pbadge", style: `--c:${c}` }, h("b", {}, txt), h("span", { class: "mono" }, short(val, true)));
  app.append(h("section", { class: "panel work", "aria-label": "Flow story chart" },
    h("div", { class: "head" }, h("h2", {}, `${F.ticker} · ${d.day}`),
      h("div", { class: "row", style: "align-items:center;gap:10px" },
        seg("Candle size", [["auto", "Auto"], ["1", "1m"], ["5", "5m"], ["15", "15m"]], F.tf, id => { F.tf = id; store("cup.flow.tf", id); render(); }))),
    h("p", { class: "fread-what", style: "margin:6px 0 4px" }, summary),
    ...layerBar(tk),
    h("div", { class: "legend", style: "margin:4px 0 2px" },
      h("span", {}, h("i", { class: "sw", style: `background:${C_CALLS}` }), "Calls"),
      h("span", {}, h("i", { class: "sw", style: `background:${C_PUTS}` }), "Puts"),
      wide() ? h("span", { class: "sub" }, `above the chart: leaning up for stocks (calls bought, puts sold) · below: leaning down (puts bought, calls sold) · dashed box = sold${inv.length ? " · " + inv.join(" and ") + " are flipped (calls bought there lean down for stocks)" : ""}`)
        : h("span", { class: "sub" }, "numbered dots = bursts, listed below")),
    h("div", { class: "wgrid" + (mtx ? " hasmx" : "") },
      h("div", { class: "wmain" },
        h("div", { class: "fbox story", id: "c-story" }),
        pOn ? h("div", { class: "subpane" },
          h("div", { class: "subhead" }, h("span", { class: "k" }, `Net premium · ${F.ticker}`),
            h("span", { class: "legend" },
              h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_CALLS}` }), "Calls"),
              h("span", {}, h("i", { class: "lg lg-dash", style: `--c:${C_PUTS}` }), "Puts"),
              h("span", {}, h("i", { class: "lg lg-line", style: `--c:${C_PRICE};border-top-width:1px` }), "Price")),
            h("span", { class: "pbadges" }, badge("Calls", last(v.calls), C_CALLS), badge("Puts", last(v.puts), C_PUTS))),
          h("div", { class: "fbox", id: "c-sprem" })) : null),
      mtx),
    chartKey(tk, lv)));
  const narrowNow = ($("#c-story").clientWidth || 900) < 520;
  chart($("#c-story"), { t: v.t, label: `${F.ticker} candles with the big flow bursts marked`, height: narrowNow ? 400 : 400 + 2 * 124, plain: true, fmt: pfmt,
    levels: (lv.list || []).filter(l => l.kind === "wall" || l.kind === "today"), walls: lv.walls || [], series: [{ name: "Price", color: C_LINE, vals: v.price }],
    candles: true, ohlc: tk.ohlc || {}, closes: v.price, gex: tk.gex, dp: tk.dp, empty: "No price saved for this day yet.",
    bandTop: narrowNow ? 0 : 124, bandBot: narrowNow ? 0 : 124, after: storyLayer(evs, F.ticker) });
  if (pOn) chart($("#c-sprem"), { t: v.t, label: "Net call and net put premium (calls solid, puts dashed, price grey on its own scale, volume per minute as bars)", money: true, height: 190, hPhone: 170,
    bars: v.vol.map((x, i) => Math.max(0, x - (i ? v.vol[i - 1] : 0))), price: v.price,
    series: [{ name: "Net calls", color: C_CALLS, vals: v.calls }, { name: "Net puts", color: C_PUTS, dash: true, vals: v.puts }] });
  if (evs.length) app.append(h("section", { class: "panel", "aria-label": "Every burst" },
    h("div", { class: "head" }, h("h2", {}, "Every burst"), h("span", { class: "sub" }, "the same as the callouts, as a list")),
    !wide() ? h("ol", { class: "blist" }, evs.map(e => h("li", { class: e.lean > 0 ? "up" : "down" },
      h("div", { class: "bl-h" }, h("b", { class: "mono" }, String(e.n)), h("span", { class: "mono" }, e.t),
        h("span", { style: `color:${KIND[e.kind].c()}` }, `${e.src && e.src !== F.ticker ? e.src + " " : ""}${KIND[e.kind].name} ${e.side}`)),
      h("div", { class: "bl-s mono" }, `${short(e.amt, true)} in 5 min · ${num(e.r, 1)}× usual`),
      h("div", { class: "bl-s mono" }, e.move === null ? "price n/a" : `${F.ticker} ${e.done ? "next 15 min" : `so far (${e.mins} min)`}: ${signed(e.move)}${e.done && e.how ? " · " + howWord[e.how] : ""}`)))) :
    h("div", { class: "scroll" }, h("table", { class: "ftable mono" },
      h("thead", {}, h("tr", {}, ["#", "Time", "Flow", "What", "Net in 5 min", "vs usual", `${F.ticker} then`, "15 min after", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, evs.map(e => h("tr", {}, [String(e.n), t12r(e.from, e.t), e.src + (e.flip < 0 ? " (flipped)" : ""), `${KIND[e.kind].name} ${e.side}`, short(e.amt, true), `${num(e.r, 1)}×`,
        e.p0 === null || e.p0 === undefined ? "n/a" : num(e.p0, 2), e.move === null ? "n/a" : signed(e.move) + (e.done ? "" : ` (${e.mins} min so far)`),
        e.done && e.how ? howWord[e.how] : ""].map(x => h("td", {}, x)))))))));
  if (F.src === "all" && evs.length) {                     // each ticker side by side: how often the chart ticker followed
    const by = [F.ticker, ...others].map(n => { const x = evs.filter(e => e.src === n && e.done && e.how); return [n, x.length, ...["with", "against", "flat"].map(w => x.filter(e => e.how === w).length)]; }).filter(r => r[1]);
    if (by.length) app.append(h("section", { class: "panel", "aria-label": "By ticker" },
      h("div", { class: "head" }, h("h2", {}, "By ticker"), h("span", { class: "sub" }, `what ${F.ticker} did in the 15 minutes after each ticker's bursts shown above`)),
      h("div", { class: "scroll" }, h("table", { class: "ftable mono" },
        h("thead", {}, h("tr", {}, ["Flow", "Bursts done", "With", "Against", "Barely moved"].map(x => h("th", {}, x)))),
        h("tbody", {}, by.map(r => h("tr", {}, r.map(x => h("td", {}, String(x))))))))));
  }
  updRange();
  app.append(h("details", { class: "ckey" }, h("summary", {}, "How a burst is picked"), h("div", { class: "sub fread-note" }, `How a burst is picked: one side's net premium over 5 minutes at least ${ST.ratio}× that day's usual 5-minute size so far (from ${ST.from}), the biggest one when the same kind comes within ${ST.gap} minutes, at most ${ST.max} a day per ticker (${ST.maxAll} in All, the biggest). Each ticker is measured against its own usual size, so a small ticker can show as many bursts as SPX. Up to 15 minutes after a burst the outcome is "so far" and can still change.`)),
    h("div", { class: "sub" }, "Context only. This shows what price did next to big flow; it does not show the flow caused it, and our tests so far have not found that flow leads price reliably. Not a signal, no trade instructions."));
}
