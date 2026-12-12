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
const HOST = { key: null, live: null, bt: null, btStamp: null, ready: null };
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
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(box.iv) }, HOST.key, b64d(box.ct))));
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
      h("button", { type: "submit", style: "width:100%;padding:11px;border-radius:8px;border:0;background:var(--blue);color:#0a0a0b;font-weight:700;cursor:pointer" }, "Unlock"), err);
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
const hhmm = iso => iso ? iso.slice(11, 16) : "–";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function store(key, val) {           // per-viewer conveniences only (a remembered tab); never required
  try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; }
}
function topbar(active, metaKids) {
  const nav = h("nav", { class: "pages", "aria-label": "Dashboard pages" },
    [["index.html", "Live"], ["flow.html", "Flow Read"], ["backtests.html", "Backtests"], ["map.html", "Map status"]].map(([href, label]) =>
      h("a", { href, "aria-current": label === active ? "page" : null }, label)));
  return h("header", { class: "top" },
    h("div", { class: "brand" }, h("h1", {}, "Cupinator"), nav),
    h("div", { class: "meta", id: "meta" }, [...(metaKids || []), h("button", { class: "pill", style: "background:none;cursor:pointer", title: "Forget the passphrase on this device", onclick: lockSite }, "LOCK")]));
}
