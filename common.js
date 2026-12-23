// Shared helpers for the dashboard pages. Read-only: every request is a GET.
"use strict";
const $ = (sel, el = document) => el.querySelector(sel);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false)
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
// ---- hosted: the data comes from two locked files on the site's data branch, opened with the passphrase ----
const SITE = window.CUP_SITE || {};
const RAW = `https://raw.githubusercontent.com/${SITE.repo}/${SITE.branch || "data"}/`;
const HOST = { key: null, live: null, bt: null, btStamp: null, ready: null, past: {} };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64e = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function fetchBox(paths) {
  for (const p of paths) {
    try { const r = await fetch(RAW + p + "?t=" + Date.now(), { cache: "no-store" }); if (r.ok) return await r.json(); } catch (e) { /* next */ }
  }
  return null;
}
function stamps() {                       // this minute and the two before it (UTC): each push lands at a new path,
  const out = [];                         // so the file host's cache can't hand back an old copy
  for (let i = 0; i < 3; i++) out.push("m/" + new Date(Date.now() - i * 60000).toISOString().slice(0, 16).replace(/[-:T]/g, "") + ".json");
  return out;
}
async function openBox(box) {
  const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(box.iv) }, HOST.key, b64d(box.ct));
  if (box.v !== 2) return JSON.parse(new TextDecoder().decode(raw));                // v1: plain JSON inside
  const text = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(text);
}
function saved() { const o = []; try { for (const st of [sessionStorage, localStorage]) { const v = st.getItem("cupsite.key"); if (v) o.push(v); } } catch (e) { } return o; }
function askPass(box) {
  return new Promise(resolve => {
    const err = h("div", { style: "color:var(--coral);min-height:20px;margin-top:10px;font-size:13px" });
    const pass = h("input", { type: "password", placeholder: "Passphrase", autocomplete: "current-password", autocapitalize: "none", spellcheck: "false", required: true,
      style: "width:100%;padding:11px;border-radius:8px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink);font:inherit;margin:14px 0 10px" });
    const remember = h("input", { type: "checkbox" });
    const form = h("form", { class: "panel", style: "width:min(360px,90vw);text-align:center" },
      h("h1", {}, "Cupinator"), h("input", { type: "text", name: "username", value: "cupinator", autocomplete: "username", hidden: true }), pass,
      h("label", { style: "display:block;color:var(--muted);font-size:13px;margin-bottom:12px" }, remember, " Remember on this device"),
      h("button", { type: "submit", style: "width:100%;padding:11px;border-radius:8px;border:0;background:var(--blue);color:#0b0c14;font-weight:700;cursor:pointer" }, "Unlock"), err);
    const veil = h("div", { style: "position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:var(--bg)" }, form);
    form.addEventListener("submit", async ev => {
      ev.preventDefault(); err.textContent = "";
      try {
        const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.value), "PBKDF2", false, ["deriveKey"]);
        const k = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64d(box.salt), iterations: box.iter }, base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
        HOST.key = k; const data = await openBox(box);
        const v = box.salt + ":" + b64e(await crypto.subtle.exportKey("raw", k));
        try { sessionStorage.setItem("cupsite.key", v); if (remember.checked) localStorage.setItem("cupsite.key", v); } catch (e) { }
        veil.remove(); resolve(data);
      } catch (e) { HOST.key = null; err.textContent = "That passphrase doesn't open it."; }
    });
    document.body.append(veil); pass.focus();
  });
}
async function unlock(box) {
  for (const s of saved()) {
    if (s.split(":")[0] !== box.salt) continue;
    try { HOST.key = await crypto.subtle.importKey("raw", b64d(s.split(":")[1]), { name: "AES-GCM" }, false, ["decrypt"]); return await openBox(box); } catch (e) { HOST.key = null; }
  }
  return askPass(box);
}
async function refreshLive() {
  const box = await fetchBox([...stamps(), "live.json"]);
  if (!box) return;
  try { HOST.live = HOST.key ? await openBox(box) : await unlock(box); } catch (e) { /* keep the last good copy */ }
}
async function loadBt() {
  if (HOST.bt && Date.now() - HOST.btStamp < 10 * 60000) return;
  const box = await fetchBox(["bt.json"]);
  if (box && HOST.key) { try { HOST.bt = await openBox(box); HOST.btStamp = Date.now(); } catch (e) { } }
}
HOST.ready = refreshLive();
setInterval(refreshLive, 60000);
async function getJSON(url) {
  await HOST.ready;
  if (!HOST.live) return { error: "No data on the site yet. Start the publisher on the PC (scripts\\publish_site.py)." };
  const pm = url.match(/^\/api\/flow\?day=(\d{4}-\d{2}-\d{2})&past=1$/);
  if (pm) {                               // a past day: its own locked file, fetched when it is first opened
    if (!HOST.past[pm[1]] && HOST.key) {
      const box = await fetchBox(["past/" + pm[1] + ".json"]);
      if (box) { try { HOST.past[pm[1]] = await openBox(box); } catch (e) { } }
    }
    const got = HOST.past[pm[1]];
    return (got && got.api && got.api[url]) || { error: "That day is not on the site yet. The publisher adds past days when it starts." };
  }
  const cm = url.match(/^\/api\/cvd\/day\?day=(\d{4}-\d{2}-\d{2})$/);
  if (cm) {                               // a CVD Backtests day: its own locked file, fetched when first opened
    if (!HOST.past["cvd" + cm[1]] && HOST.key) {
      const box = await fetchBox(["cvd/" + cm[1] + ".json"]);
      if (box) { try { HOST.past["cvd" + cm[1]] = await openBox(box); } catch (e) { } }
    }
    const got = HOST.past["cvd" + cm[1]];
    return (got && got.api && got.api[url]) || { error: "That day is not on the site. The site keeps the newest 20 days; the PC dashboard has them all." };
  }
  const isBt = url.startsWith("/api/backtest");
  if (isBt) await loadBt();
  const api = ((isBt ? HOST.bt : HOST.live) || {}).api || {};
  const hit = api[url] || api[decodeURIComponent(url)] || (url.startsWith("/api/live") ? api["/api/live"] : null);
  return hit || { error: isBt ? "Not published yet." : "Not on the site." };
}
function lockSite() { try { sessionStorage.removeItem("cupsite.key"); localStorage.removeItem("cupsite.key"); } catch (e) { } location.reload(); }
const pct = (v, d = 1) => v === null || v === undefined ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d) + "%";
const num = (v, d = 2) => v === null || v === undefined ? "–" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const signCls = v => v > 0 ? "pos" : v < 0 ? "neg" : "";
// Times are shown New York, 12-hour ("1:45 PM"). Data keeps 24-hour "HH:MM" strings; only the display changes.
const t12 = s => { if (!s) return "–"; const [H, M] = String(s).split(":").map(Number);
  return Number.isFinite(H) && Number.isFinite(M) ? `${H % 12 || 12}:${String(M).padStart(2, "0")} ${H < 12 ? "AM" : "PM"}` : String(s); };
const t12r = (a, b) => { if (!b || a === b) return t12(a);            // a range: "1:30–1:34 PM", or "11:55 AM–12:05 PM"
  const x = t12(a), y = t12(b); return x.slice(-2) === y.slice(-2) ? x.slice(0, -3) + "–" + y : x + "–" + y; };
const hhmm = iso => { if (!iso) return "–";
  if (/(Z|[+-]\d\d:?\d\d)$/.test(iso)) { const d = new Date(iso); if (!isNaN(d)) return d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); }
  return t12(iso.slice(11, 16)); };
addEventListener("load", () => setTimeout(() => document.body.classList.add("ready"), 900));   // first-draw fade only
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function store(key, val) {           // per-viewer conveniences only (a remembered tab); never required
  try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; }
}
const TAB_ICON = {           // simple line icons for the phone tab bar
  "Live": "M3 12h4l2.5-6 4 12 2.5-6H21",
  "Flow Read": "M5 20V11M12 20V4M19 20v-7",
  "Past Flow": "M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z",
  "Flow Story": "M4 5h16v11H9l-5 4z",
  "Backtests": "M10 3h4M11 3v6l-5.5 9.5A1.6 1.6 0 0 0 7 21h10a1.6 1.6 0 0 0 1.5-2.5L13 9V3",
  "Map status": "M6 6a2 2 0 1 0 0 .1M18 6a2 2 0 1 0 0 .1M12 18a2 2 0 1 0 0 .1M7.5 7.5l3.5 9M16.5 7.5l-3.5 9M8 6h8",
  "Regime Engine": "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  "CVD Backtests": "M6 4v16M6 8h-2v6h4V8zM12 6v12M10 9h4v5h-4zM18 3v15M16 6h4v8h-4z",
  "Charm": "M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z" };
const TAB_SHORT = { "Flow Read": "Flow", "Past Flow": "Past", "Flow Story": "Story", "Backtests": "Tests", "Map status": "Map", "Regime Engine": "Regime", "CVD Backtests": "CVD" };
function topbar(active, metaKids) {
  const pages = [["index.html", "Live"], ["flow.html", "Flow Read"], ["past.html", "Past Flow"], ["story.html", "Flow Story"], ["backtests.html", "Backtests"], ["map.html", "Map status"], ["regime.html", "Regime Engine"], ["cvd.html", "CVD Backtests"], ["charm.html", "Charm"]];
  const nav = h("nav", { class: "pages", "aria-label": "Dashboard pages" },
    pages.map(([href, label]) => h("a", { href, "aria-current": label === active ? "page" : null }, label)));
  // Phones: the same pages as a tab bar along the bottom, in reach of a thumb (one, outside the page's own layout).
  const NS = "http://www.w3.org/2000/svg";
  const icon = d => { const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); svg.append(p); return svg; };
  document.querySelectorAll("nav.tabbar").forEach(e => e.remove());
  document.body.append(h("nav", { class: "tabbar", "aria-label": "Dashboard pages (phone)" },
    pages.map(([href, label]) => h("a", { href, "aria-current": label === active ? "page" : null }, icon(TAB_ICON[label] || ""), h("span", {}, TAB_SHORT[label] || label)))));
  // Computers: a thin status bar along the bottom with the time in New York and whether the market is open.
  document.querySelectorAll("footer.status").forEach(e => e.remove());
  const clock = h("span", { class: "mono" }), mk = h("span", { class: "mk" });
  const tick = () => {
    const now = new Date(), et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" })), m = et.getHours() * 60 + et.getMinutes();
    const open = et.getDay() > 0 && et.getDay() < 6 && m >= 570 && m < 960;
    clock.textContent = "ET " + now.toLocaleTimeString("en-US", { timeZone: "America/New_York" });
    mk.textContent = open ? "MARKET OPEN" : "MARKET CLOSED"; mk.className = "mk" + (open ? " on" : "");
  };
  tick(); clearInterval(window.__clk); window.__clk = setInterval(tick, 1000);
  document.body.append(h("footer", { class: "status", "aria-label": "Status" }, h("i", { class: "sdot" }), clock,
    h("span", { class: "sep" }), h("span", {}, "Read-only · context, not signals"), h("span", { style: "flex:1" }), mk));
  return h("header", { class: "top" },
    h("div", { class: "brand" }, h("h1", {}, "Cupinator"), nav),
    h("div", { class: "meta", id: "meta" }, [...(metaKids || []), h("button", { class: "pill", style: "background:none;cursor:pointer", title: "Forget the passphrase on this device", onclick: lockSite }, "LOCK")]));
}
// Drag, pinch and wheel on one element. cb: onPan(dx, dy), onZoom(factor, [x, y]) (factor > 1 = zoom out),
// onHover([x, y]), onTap([x, y]), onLeave(), onReset() (double tap / double click). A one-finger vertical swipe still
// scrolls the page (touch-action pan-y) unless cb.lock() says the view is zoomed in and wants every direction.
function gestures(el, cb) {
  const pts = new Map();
  let mode = null, start = null, moved = false, dist = 0, mid = null, lastTap = 0;
  const pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const lockNow = () => { el.style.touchAction = cb.lock && cb.lock() ? "none" : "pan-y"; };
  const pair = () => { const [a, b] = [...pts.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]; };
  lockNow();
  el.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pts.set(e.pointerId, pos(e));
    if (cb.onDown) cb.onDown();
    if (pts.size === 1) { start = pos(e); moved = false; mode = "one"; }
    else if (pts.size === 2) { [dist, mid] = pair(); mode = "pinch"; moved = true; try { for (const id of pts.keys()) el.setPointerCapture(id); } catch (x) { } }
  });
  el.addEventListener("pointermove", e => {
    const p = pos(e);
    if (!pts.has(e.pointerId)) { if (e.pointerType === "mouse" && cb.onHover) cb.onHover(p); return; }
    const prev = pts.get(e.pointerId);
    pts.set(e.pointerId, p);
    if (mode === "pinch" && pts.size >= 2) {
      const [d, m] = pair();
      if (dist > 0 && d > 0 && cb.onZoom) cb.onZoom(dist / d, m);
      if (cb.onPan) cb.onPan(m[0] - mid[0], m[1] - mid[1]);
      dist = d; mid = m;
      return;
    }
    if (mode !== "one") return;
    if (!moved && Math.hypot(p[0] - start[0], p[1] - start[1]) > 6) {
      moved = true;
      try { el.setPointerCapture(e.pointerId); } catch (x) { }
      if (cb.onLeave) cb.onLeave();
    }
    if (moved) { if (cb.onPan) cb.onPan(p[0] - prev[0], p[1] - prev[1], { type: e.pointerType, start }); }
    else if (cb.onHover) cb.onHover(p);
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (mode === "one" && !moved && e.type === "pointerup") {
      const now = Date.now();
      if (now - lastTap < 320 && cb.onReset) cb.onReset(); else if (cb.onTap) cb.onTap(p);
      lastTap = now;
    }
    if (moved && !pts.size && cb.onEnd) cb.onEnd();
    if (moved) { el.dataset.dragged = "1"; setTimeout(() => { delete el.dataset.dragged; }, 0); }
    mode = pts.size ? "after" : null;
    lockNow();
  };
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !pts.size && cb.onLeave) cb.onLeave(); });
  el.addEventListener("click", e => { if (el.dataset.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  // cb.wheel === "ctrl": a plain mouse wheel scrolls the page; Ctrl + wheel (and a trackpad pinch) zooms, a sideways
  // trackpad swipe or Shift + wheel pans. Otherwise every wheel turn zooms.
  if (cb.onZoom) el.addEventListener("wheel", e => {
    if (cb.wheel === "chart") {        // the charts: the wheel zooms around the pointer, sideways (or Shift) pans; at
      const sx = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;        // full zoom-out the page scrolls on as usual
      const k = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1;
      if (sx && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) { e.preventDefault(); if (cb.onPan) cb.onPan(-sx * k, 0); return; }
      const dy = Math.max(-120, Math.min(120, e.deltaY * k));
      if (!dy || (cb.canZoom && !cb.canZoom(dy > 0 ? 1 : -1))) return;
      e.preventDefault();
      (cb.onWheel || cb.onZoom)(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0022)), pos(e)); lockNow(); return;
    }
    if (cb.wheel === "ctrl" && !e.ctrlKey && !e.metaKey) {
      const dx = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;
      if (!dx || (!e.shiftKey && Math.abs(e.deltaX) < Math.abs(e.deltaY))) { if (cb.onPlainWheel) cb.onPlainWheel(); return; }
      e.preventDefault(); if (cb.onPan) cb.onPan(-dx, 0); return;
    }
    e.preventDefault();
    const dy = Math.max(-60, Math.min(60, e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY));
    cb.onZoom(cb.wheel === "ctrl" ? Math.exp(dy * 0.006) : Math.exp(e.deltaY * 0.0015), pos(e)); lockNow();
  }, { passive: false });
  return { refresh: lockNow };
}
// Zoom buttons (− + Reset) for anything that also takes gestures; handy on a phone and without a mouse wheel.
function zoomButtons(label, onZoom, onReset) {
  return h("div", { class: "zbtns", role: "group", "aria-label": label },
    h("button", { class: "btn ghost", "aria-label": "Zoom out", onclick: () => onZoom(1.6) }, "−"),
    h("button", { class: "btn ghost", "aria-label": "Zoom in", onclick: () => onZoom(1 / 1.6) }, "+"),
    h("button", { class: "btn ghost", onclick: onReset }, "Reset"));
}

if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));   // the app helper (installable on phones)
