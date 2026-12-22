// ---------- Syoufi admin panel ----------
// The session token lives only in memory: closing or reloading the page signs the admin out.
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
// Stored image paths are relative to the site root; the admin lives one folder down.
const imgSrc = (url) => (url && !/^(https?:|data:|\/)/.test(url) ? "../" + url : url);
const money = (n) => `$${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const fmtDateTime = (d) => new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

let TOKEN = null;
let D = null; // all store data
let route = { view: "dashboard", sub: null };
let dirty = false;

// ---------- API ----------
async function api(path, method = "GET", body) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && TOKEN) {
    signOut("Your session expired. Please sign in again.");
    throw new Error("Signed out");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function toast(msg, isError = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("err", isError);
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2800);
}
async function run(fn, okMsg) {
  try {
    const out = await fn();
    if (okMsg) toast(okMsg);
    return out;
  } catch (e) {
    if (e.message !== "Signed out") toast(e.message, true);
    throw e;
  }
}

// ---------- Auth ----------
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const err = $("#loginError");
  err.hidden = true;
  const btn = f.querySelector("button");
  btn.disabled = true;
  try {
    const out = await api("/api/admin/login", "POST", { username: f.username.value, password: f.password.value });
    TOKEN = out.token;
    f.reset();
    await loadData();
    $("#loginScreen").hidden = true;
    $("#app").hidden = false;
    go("dashboard");
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

function signOut(message) {
  if (TOKEN) api("/api/admin/logout", "POST").catch(() => {});
  TOKEN = null;
  D = null;
  dirty = false;
  $("#app").hidden = true;
  $("#loginScreen").hidden = false;
  $("#view").innerHTML = "";
  if (message) { $("#loginError").textContent = message; $("#loginError").hidden = false; }
}
$("#logoutBtn").addEventListener("click", () => { if (confirmLeave()) signOut(); });

// End the server session when the tab is closed or reloaded.
window.addEventListener("pagehide", () => {
  if (TOKEN) navigator.sendBeacon("/api/admin/logout", new Blob([JSON.stringify({ token: TOKEN })], { type: "text/plain" }));
});
window.addEventListener("beforeunload", (e) => { if (TOKEN && dirty) { e.preventDefault(); e.returnValue = ""; } });

async function loadData() {
  D = await api("/api/admin/data");
  refreshLinkOptions();
}

// ---------- Derived data ----------
const catName = (id) => D.categories.find((c) => c.id === id)?.name || "Uncategorized";
const brands = () => [...new Set(D.products.map((p) => p.brand).filter(Boolean))].sort();
const defRate = () => D.settings.points.defaultPointsPerDollar;
const rateOf = (p) => p.pointsPerDollar ?? defRate();

function salesByProduct() {
  const m = new Map();
  for (const o of D.orders) {
    if (o.status === "cancelled") continue;
    for (const i of o.items) {
      const s = m.get(i.productId) || { units: 0, revenue: 0, redeemed: 0 };
      s.units += i.qty;
      s.revenue += i.lineTotal;
      if (i.redeem) s.redeemed += i.qty;
      m.set(i.productId, s);
    }
  }
  return m;
}

function refreshLinkOptions() {
  const opts = [
    ["#shop", "Home: product sections"],
    ["whatsapp", "Open WhatsApp chat"],
    ...D.categories.map((c) => [`#/category/${c.slug}`, `Category: ${c.name}`]),
    ...D.pages.map((p) => [`#/page/${p.slug}`, `Page: ${p.title}`]),
    ...D.sections.map((s) => [`#/section/${s.id}`, `Section: ${s.title}`]),
  ];
  $("#linkOptions").innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
}

// ---------- Navigation ----------
const NAV = [
  ["Store", [
    ["dashboard", "&#9632;", "Dashboard"],
    ["orders", "&#128230;", "Orders"],
    ["products", "&#127991;", "Products"],
    ["categories", "&#9776;", "Categories"],
    ["customers", "&#128101;", "Customers"],
  ]],
  ["Rewards", [["points", "&#9733;", "Points & rewards"]]],
  ["Website", [
    ["homepage", "&#127968;", "Homepage"],
    ["popup", "&#128172;", "Popup"],
    ["contact", "&#128222;", "Contact & social"],
    ["branding", "&#127912;", "Branding & footer"],
    ["pages", "&#128196;", "Info pages"],
    ["subscribers", "&#9993;", "Subscribers"],
  ]],
  ["Settings", [
    ["checkout", "&#128666;", "Checkout & delivery"],
    ["account", "&#128274;", "Admin account"],
  ]],
];

function renderNav() {
  const pending = D.orders.filter((o) => o.status === "pending").length;
  $("#navLinks").innerHTML = NAV.map(([group, items]) => `
    <div class="nav-group">${group}</div>
    ${items.map(([id, ico, label]) => `
      <button class="nav-link ${route.view === id ? "active" : ""}" data-go="${id}">
        <span class="ico">${ico}</span>${label}
        ${id === "orders" && pending ? `<span class="count">${pending}</span>` : ""}
      </button>`).join("")}`).join("");
}

function confirmLeave() {
  return !dirty || confirm("You have unsaved changes. Leave without saving?");
}

function go(view, sub = null, force = false) {
  if (!force && !confirmLeave()) return;
  dirty = false;
  route = { view, sub };
  renderNav();
  $("#nav").classList.remove("open");
  $("#navBackdrop").classList.remove("open");
  $("#headActions").innerHTML = "";
  const v = VIEWS[view];
  $("#viewTitle").textContent = typeof v.title === "function" ? v.title(sub) : v.title;
  $("#view").innerHTML = "";
  v.render($("#view"), sub);
  window.scrollTo({ top: 0 });
}

document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-go]");
  if (g) { e.preventDefault(); go(g.dataset.go, g.dataset.sub || null); }
});
$("#navToggle").addEventListener("click", () => { $("#nav").classList.add("open"); $("#navBackdrop").classList.add("open"); });
$("#navBackdrop").addEventListener("click", () => { $("#nav").classList.remove("open"); $("#navBackdrop").classList.remove("open"); });

// ---------- Field helpers (settings forms use data-k="group.field") ----------
const attrs = (o = {}) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false).map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`)).join(" ");
const fText = (k, label, val, o = {}) => `
  <label class="field ${o.cls || ""}"><span>${label}${o.hint ? ` <span class="hint">· ${o.hint}</span>` : ""}</span>
    <input ${attrs({ type: o.type || "text", "data-k": k, value: val ?? "", placeholder: o.placeholder, list: o.list, min: o.min, step: o.step, inputmode: o.inputmode })}></label>`;
const fNum = (k, label, val, o = {}) => fText(k, label, val, { ...o, type: "number", step: o.step || "any", min: o.min ?? 0 });
const fLink = (k, label, val, o = {}) => fText(k, label, val, { ...o, list: "linkOptions", placeholder: o.placeholder || "Pick from the list or paste a URL", hint: o.hint || "e.g. #/category/apparel, whatsapp, https://…" });
const fArea = (k, label, val, o = {}) => `
  <label class="field ${o.cls || ""}"><span>${label}${o.hint ? ` <span class="hint">· ${o.hint}</span>` : ""}</span>
    <textarea data-k="${k}" rows="${o.rows || 4}" ${o.placeholder ? `placeholder="${esc(o.placeholder)}"` : ""}>${esc(val)}</textarea></label>`;
const fSwitch = (k, label, on) => `<label class="switch"><input type="checkbox" data-k="${k}" ${on ? "checked" : ""}><i></i>${label}</label>`;
const fSelect = (k, label, options, val, o = {}) => `
  <label class="field ${o.cls || ""}"><span>${label}</span>
    <select data-k="${k}">${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
const fImage = (k, label, url, o = {}) => `
  <div class="field"><span>${label}${o.hint ? ` <span class="hint">· ${o.hint}</span>` : ""}</span>
    <div class="uploader">
      <div class="preview ${o.wide ? "wide" : ""}" style="${url ? `background-image:url('${esc(imgSrc(url))}')` : ""}">${url ? "" : "No image"}</div>
      <input type="hidden" data-k="${k}" value="${esc(url || "")}">
      <div class="actions">
        <button type="button" class="btn btn-secondary btn-sm" data-upload>${url ? "Replace image" : "Upload image"}</button>
        ${url ? `<button type="button" class="btn btn-ghost btn-sm" data-unimage style="color:var(--danger)">Remove</button>` : ""}
      </div>
    </div></div>`;

function readFields(root) {
  const out = {};
  $$("[data-k]", root).forEach((el) => {
    let v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value;
    const parts = el.dataset.k.split(".");
    let o = out;
    parts.slice(0, -1).forEach((p) => (o = o[p] ??= {}));
    o[parts.at(-1)] = v;
  });
  return out;
}

// Image upload: resize in the browser so phone photos upload fast and pages stay light.
async function fileToData(file, maxSize) {
  if (file.type === "image/gif") return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return file.type === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.86);
}

function pickImages({ multiple = false, maxSize = 1400 } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = "image/png,image/jpeg,image/webp,image/gif";
    input.onchange = async () => {
      const files = [...(input.files || [])];
      if (!files.length) return resolve([]);
      const urls = [];
      try {
        for (let i = 0; i < files.length; i++) {
          toast(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : "Uploading…");
          const data = await fileToData(files[i], maxSize);
          const { url } = await api("/api/admin/upload", "POST", { data });
          urls.push(url);
        }
        toast(urls.length > 1 ? `${urls.length} photos uploaded` : "Image uploaded");
        resolve(urls);
      } catch (e) {
        toast(e.message || "Upload failed", true);
        resolve(urls);
      }
    };
    input.click();
  });
}

function pickImage(maxSize = 1400) {
  return pickImages({ maxSize }).then((urls) => urls[0] || null);
}

function photoGalleryMode(ed) {
  return !ed.variants.length || ed.variantLabel === "Photo";
}

function productPhotos(ed) {
  const urls = [];
  const push = (url) => { if (url && !urls.includes(url)) urls.push(url); };
  push(ed.image);
  if (photoGalleryMode(ed)) ed.variants.forEach((v) => push(v.image));
  return urls;
}

function setProductPhotos(ed, urls) {
  const unique = [];
  for (const url of urls) if (url && !unique.includes(url)) unique.push(url);
  const prev = new Map(ed.variants.filter((v) => v.image).map((v) => [v.image, v]));
  ed.image = unique[0] || "";
  if (unique.length > 1) {
    ed.variantLabel = "Photo";
    ed.variants = unique.map((url, i) => {
      const old = prev.get(url);
      return {
        id: old?.id,
        name: old?.name || String(i + 1),
        color: old?.color || "#8b8b7a",
        image: url,
        price: old?.price ?? null,
        inStock: old?.inStock !== false,
      };
    });
  } else if (photoGalleryMode(ed)) {
    ed.variants = [];
    if (ed.variantLabel === "Photo") ed.variantLabel = "Color";
  }
}

function addProductPhotos(ed, urls) {
  if (!photoGalleryMode(ed)) {
    let n = 0;
    if (!ed.image && urls[0]) { ed.image = urls[0]; n = 1; }
    for (const v of ed.variants) if (!v.image && n < urls.length) v.image = urls[n++];
    while (n < urls.length) ed.variants.push({ name: `Photo ${ed.variants.length + 1}`, color: "#8b8b7a", image: urls[n++], price: null, inStock: true });
    return;
  }
  setProductPhotos(ed, [...productPhotos(ed), ...urls]);
}

function removeProductPhoto(ed, index) {
  const urls = productPhotos(ed);
  if (index < 0 || index >= urls.length) return;
  if (!photoGalleryMode(ed)) { if (index === 0) ed.image = ""; return; }
  urls.splice(index, 1);
  setProductPhotos(ed, urls);
}

function moveProductPhoto(ed, from, to) {
  const urls = productPhotos(ed);
  if (from < 0 || to < 0 || from >= urls.length || to >= urls.length || from === to) return;
  const [url] = urls.splice(from, 1);
  urls.splice(to, 0, url);
  if (photoGalleryMode(ed)) setProductPhotos(ed, urls);
  else ed.image = urls[0] || "";
}

// Generic uploader buttons inside settings forms.
document.addEventListener("click", async (e) => {
  const up = e.target.closest("[data-upload]");
  const rm = e.target.closest("[data-unimage]");
  if (!up && !rm) return;
  const box = (up || rm).closest(".uploader");
  const hidden = $("input[type=hidden]", box);
  const url = up ? await pickImage(hidden.dataset.k === "logo" ? 600 : 1800) : "";
  if (up && !url) return;
  hidden.value = url;
  const prev = $(".preview", box);
  prev.style.backgroundImage = url ? `url('${imgSrc(url)}')` : "";
  prev.textContent = url ? "" : "No image";
  $(".actions", box).innerHTML = `<button type="button" class="btn btn-secondary btn-sm" data-upload>${url ? "Replace image" : "Upload image"}</button>${url ? `<button type="button" class="btn btn-ghost btn-sm" data-unimage style="color:var(--danger)">Remove</button>` : ""}`;
  markDirty();
  hidden.dispatchEvent(new Event("input", { bubbles: true }));
});

function markDirty() {
  dirty = true;
  const d = $(".savebar .dirty");
  if (d) d.hidden = false;
}
const TRACKED = "#view [data-k], #view [data-p], #view .track, #view .sec, #view .col, #view .pg";
document.addEventListener("input", (e) => { if (e.target.closest(TRACKED)) markDirty(); });
document.addEventListener("change", (e) => { if (e.target.closest(TRACKED)) markDirty(); });

const saveBar = (label = "Save changes", extra = "") => `
  <div class="savebar"><span class="dirty" hidden>&#9679; Unsaved changes</span>${extra}<button class="btn btn-primary" data-save>${label}</button></div>`;

async function saveSettings(root, extra) {
  const values = readFields(root);
  const out = await run(() => api("/api/admin/settings", "PUT", values), "Saved");
  D.settings = out.settings;
  if (extra) await extra();
  dirty = false;
  $(".savebar .dirty", root) && ($(".savebar .dirty", root).hidden = true);
}

// ---------- Modal ----------
function openModal(html, wide = false) {
  $("#modalBox").className = "modal" + (wide ? " wide" : "");
  $("#modalBox").innerHTML = html;
  $("#modal").hidden = false;
  return $("#modalBox");
}
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.closest("[data-close-modal]")) closeModal(); });
function confirmBox(message, okLabel = "Delete") {
  return new Promise((resolve) => {
    const box = openModal(`<h3>Are you sure?</h3><p>${message}</p><div class="actions"><button class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-danger" id="okBtn">${okLabel}</button></div>`);
    $("#okBtn", box).onclick = () => { closeModal(); resolve(true); };
    $("#modal").addEventListener("click", function h(e) { if (e.target.id === "modal" || e.target.closest("[data-close-modal]")) { $("#modal").removeEventListener("click", h); resolve(false); } });
  });
}

// ---------- Status helpers ----------
const STATUSES = [["pending", "Pending"], ["confirmed", "Confirmed"], ["shipped", "Shipped"], ["completed", "Delivered"], ["cancelled", "Cancelled"]];
const STATUS_PILL = { pending: "pill-gold", confirmed: "pill-blue", shipped: "pill-blue", completed: "pill-green", cancelled: "pill-red" };
const statusPill = (s) => `<span class="pill ${STATUS_PILL[s] || ""}">${esc(STATUSES.find(([k]) => k === s)?.[1] || s)}</span>`;
const thumb = (url, label = "") => (url ? `<img class="thumb" src="${esc(imgSrc(url))}" alt="" loading="lazy" decoding="async">` : `<span class="thumb">${esc(label)}</span>`);
const dots = (p) => (p.variants.length > 1 ? `<span class="dots">${p.variants.map((v) => `<i style="background:${esc(v.color)}" title="${esc(v.name)}"></i>`).join("")}</span>` : "");

// ======================================================================
const VIEWS = {};

// ---------- Dashboard ----------
VIEWS.dashboard = {
  title: "Dashboard",
  render(view) {
    const live = D.orders.filter((o) => o.status !== "cancelled");
    const revenue = live.reduce((n, o) => n + o.total, 0);
    const pending = D.orders.filter((o) => o.status === "pending");
    const outstanding = D.customers.reduce((n, c) => n + c.points, 0);
    const sales = salesByProduct();
    const top = [...sales.entries()].map(([id, s]) => ({ p: D.products.find((x) => x.id === id), ...s })).filter((x) => x.p).sort((a, b) => b.units - a.units).slice(0, 8);
    const maxUnits = top[0]?.units || 1;
    const recent = [...D.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
    const month = new Date().toISOString().slice(0, 7);
    const monthRevenue = live.filter((o) => o.createdAt.startsWith(month)).reduce((n, o) => n + o.total, 0);

    view.innerHTML = `
      <div class="stats">
        <div class="stat"><span>Revenue</span><strong>${money(revenue)}</strong><em>${money(monthRevenue)} this month</em></div>
        <div class="stat"><span>Orders</span><strong>${D.orders.length}</strong><em>${live.length} not cancelled</em></div>
        <div class="stat"><span>Pending</span><strong style="color:${pending.length ? "var(--accent)" : "inherit"}">${pending.length}</strong><em>waiting for confirmation</em></div>
        <div class="stat"><span>Customers</span><strong>${D.customers.length}</strong><em>${D.subscribers.length} newsletter subscribers</em></div>
        <div class="stat"><span>Products</span><strong>${D.products.filter((p) => p.active).length}</strong><em>${D.products.filter((p) => !p.inStock).length} out of stock</em></div>
        <div class="stat"><span>Points held</span><strong>${outstanding.toLocaleString()}</strong><em>by all customers</em></div>
      </div>
      <div class="split">
        <div>
          <div class="card">
            <div class="card-head"><h2>Recent orders</h2><button class="btn btn-secondary btn-sm" data-go="orders">All orders</button></div>
            ${recent.length ? `<div class="table-wrap"><table class="t">
              <tr><th>Order</th><th>Customer</th><th>Date</th><th>Status</th><th class="num">Total</th></tr>
              ${recent.map((o) => `<tr class="click" data-go="orders" data-sub="${o.id}"><td><strong>${esc(o.number)}</strong></td><td>${esc(o.customer.name)}</td><td>${fmtDate(o.createdAt)}</td><td>${statusPill(o.status)}</td><td class="num">${money(o.total)}</td></tr>`).join("")}
            </table></div>` : `<p class="empty">No orders yet. When customers check out, orders appear here.</p>`}
          </div>
          <div class="card">
            <div class="card-head"><h2>Best-selling products</h2></div>
            ${top.length ? top.map((t) => `
              <div class="bar-row"><a href="#" data-go="products" data-sub="${t.p.id}">${esc(t.p.name)}</a>
                <div class="bar"><i style="width:${(t.units / maxUnits) * 100}%"></i></div>
                <span class="num">${t.units} sold</span></div>`).join("") : `<p class="empty">Sales will show here once orders come in.</p>`}
          </div>
        </div>
        <div>
          <div class="card">
            <h2 style="margin-bottom:12px">Quick actions</h2>
            <div class="grid">
              <button class="btn btn-primary" data-go="products" data-sub="new">+ Add a product</button>
              <button class="btn btn-secondary" data-go="popup">Edit the popup</button>
              <button class="btn btn-secondary" data-go="homepage">Edit homepage banner</button>
              <button class="btn btn-secondary" data-go="points">Points settings</button>
              <button class="btn btn-secondary" data-go="contact">Phone & social links</button>
            </div>
          </div>
          ${pending.length ? `<div class="callout gold"><strong>${pending.length} order${pending.length > 1 ? "s" : ""}</strong> waiting for you. Open Orders to confirm ${pending.length > 1 ? "them" : "it"}.</div>` : ""}
        </div>
      </div>`;
  },
};

// ---------- Orders ----------
VIEWS.orders = {
  title: (sub) => (sub ? `Order ${D.orders.find((o) => o.id === sub)?.number || ""}` : "Orders"),
  filter: "all",
  q: "",
  render(view, sub) {
    if (sub) return this.detail(view, sub);
    const counts = Object.fromEntries(STATUSES.map(([k]) => [k, D.orders.filter((o) => o.status === k).length]));
    view.innerHTML = `
      <div class="toolbar">
        <div class="seg" id="seg">
          <button data-f="all" class="${this.filter === "all" ? "active" : ""}">All<span class="c">${D.orders.length}</span></button>
          ${STATUSES.map(([k, l]) => `<button data-f="${k}" class="${this.filter === k ? "active" : ""}">${l}<span class="c">${counts[k]}</span></button>`).join("")}
        </div>
        <input class="input" id="q" placeholder="Search order #, name or phone" value="${esc(this.q)}">
      </div>
      <div class="card"><div id="list"></div></div>`;
    const draw = () => {
      const q = this.q.toLowerCase();
      const rows = [...D.orders]
        .filter((o) => this.filter === "all" || o.status === this.filter)
        .filter((o) => !q || `${o.number} ${o.customer.name} ${o.customer.phone} ${o.email}`.toLowerCase().includes(q))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      $("#list", view).innerHTML = rows.length ? `<div class="table-wrap"><table class="t">
        <tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Points</th><th>Status</th><th class="num">Total</th></tr>
        ${rows.map((o) => `<tr class="click" data-go="orders" data-sub="${o.id}">
          <td><strong>${esc(o.number)}</strong></td><td>${fmtDateTime(o.createdAt)}</td>
          <td>${esc(o.customer.name)}<br><span class="muted small">${esc(o.customer.phone)}</span></td>
          <td>${o.items.reduce((n, i) => n + i.qty, 0)}</td>
          <td>${o.pointsEarned ? `+${o.pointsEarned}` : ""}${o.pointsRedeemed ? ` <span class="muted">−${o.pointsRedeemed}</span>` : ""}${!o.customerId ? '<span class="muted small">guest</span>' : ""}</td>
          <td>${statusPill(o.status)}</td><td class="num">${money(o.total)}</td></tr>`).join("")}
      </table></div>` : `<p class="empty">No orders found.</p>`;
    };
    $("#seg", view).onclick = (e) => {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      this.filter = b.dataset.f;
      $$("#seg button", view).forEach((x) => x.classList.toggle("active", x === b));
      draw();
    };
    $("#q", view).oninput = (e) => { this.q = e.target.value; draw(); };
    draw();
  },
  detail(view, id) {
    const o = D.orders.find((x) => x.id === id);
    if (!o) return (view.innerHTML = `<p class="empty">Order not found.</p>`);
    const phone = o.customer.phone.replace(/\D/g, "");
    const cust = o.customerId && D.customers.find((c) => c.id === o.customerId);
    $("#headActions").innerHTML = `<button class="btn btn-secondary" data-go="orders">&lsaquo; All orders</button>`;
    view.innerHTML = `
      <div class="split">
        <div>
          <div class="card">
            <div class="card-head"><h2>Status</h2>${statusPill(o.status)}</div>
            <div class="seg" id="statusSeg">${STATUSES.map(([k, l]) => `<button data-s="${k}" class="${o.status === k ? "active" : ""}">${l}</button>`).join("")}</div>
            <p class="muted small" style="margin-top:10px">Points are added to the customer when you mark the order <strong>Delivered</strong>. Cancelling refunds any points they spent and removes points they earned.</p>
          </div>
          <div class="card">
            <h2 style="margin-bottom:6px">Items</h2>
            <div class="items">${o.items.map((i) => `
              <div class="item">${thumb(i.image, "")}
                <div class="grow"><strong>${esc(i.name)}</strong><br><span class="muted small">${[i.variantName, i.size && `Size ${i.size}`].filter(Boolean).map(esc).join(" · ")}</span>
                  ${i.redeem ? `<br><span class="pill pill-green">Redeemed · ${i.pointsCost} pts</span>` : ""}</div>
                <span>${i.qty} × ${money(i.unitPrice)}</span>
                <strong class="num" style="min-width:80px">${i.redeem ? "0.00" : money(i.lineTotal)}</strong>
              </div>`).join("")}</div>
            <dl class="kv" style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
              <dt>Subtotal</dt><dd>${money(o.subtotal)}</dd>
              <dt>Delivery</dt><dd>${o.deliveryFee ? money(o.deliveryFee) : "Free"}</dd>
              <dt><strong>Total</strong></dt><dd><strong>${money(o.total)}</strong></dd>
              ${o.pointsEarned ? `<dt>Points earned</dt><dd>+${o.pointsEarned} ${o.pointsAwarded ? '<span class="pill pill-green">added</span>' : '<span class="pill">added on delivery</span>'}</dd>` : ""}
              ${o.pointsRedeemed ? `<dt>Points spent</dt><dd>${o.pointsRedeemed}${o.redeemRefunded ? ' <span class="pill pill-red">refunded</span>' : ""}</dd>` : ""}
            </dl>
          </div>
          <div class="card">
            <h2 style="margin-bottom:10px">Internal note</h2>
            <div class="field"><textarea id="note" rows="3" placeholder="Only visible to admins">${esc(o.adminNote)}</textarea></div>
            <div class="row" style="margin-top:10px"><button class="btn btn-secondary btn-sm" id="saveNote">Save note</button></div>
          </div>
        </div>
        <div>
          <div class="card">
            <h2 style="margin-bottom:12px">Customer</h2>
            <dl class="kv">
              <dt>Name</dt><dd>${esc(o.customer.name)}</dd>
              <dt>Phone</dt><dd>${esc(o.customer.phone)}</dd>
              ${o.email ? `<dt>Email</dt><dd>${esc(o.email)}</dd>` : ""}
              <dt>City</dt><dd>${esc(o.customer.city || "–")}</dd>
              <dt>Address</dt><dd>${esc(o.customer.address)}</dd>
              ${o.customer.notes ? `<dt>Notes</dt><dd>${esc(o.customer.notes)}</dd>` : ""}
              <dt>Account</dt><dd>${cust ? `<a href="#" data-go="customers" data-sub="${cust.id}">${esc(cust.name)} (${cust.points} pts)</a>` : "Guest checkout"}</dd>
            </dl>
            <div class="grid" style="margin-top:14px">
              <a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/${phone}?text=${encodeURIComponent(`Hello ${o.customer.name}, this is ${D.settings.storeName} about your order ${o.number}.`)}">WhatsApp customer</a>
              <a class="btn btn-secondary" href="tel:${esc(o.customer.phone)}">Call</a>
            </div>
          </div>
          <div class="card">
            <h2 style="margin-bottom:10px">History</h2>
            <ul class="timeline">${[...o.history].reverse().map((h) => `<li>${fmtDateTime(h.at)} · ${esc(STATUSES.find(([k]) => k === h.status)?.[1] || h.status)}</li>`).join("")}</ul>
          </div>
          <button class="btn btn-danger btn-block" id="delOrder">Delete order</button>
        </div>
      </div>`;
    $("#statusSeg", view).onclick = async (e) => {
      const b = e.target.closest("[data-s]");
      if (!b || b.dataset.s === o.status) return;
      const out = await run(() => api(`/api/admin/orders/${o.id}`, "PUT", { status: b.dataset.s }), "Order updated");
      Object.assign(o, out.order);
      await loadData();
      go("orders", o.id, true);
    };
    $("#saveNote", view).onclick = async () => {
      const out = await run(() => api(`/api/admin/orders/${o.id}`, "PUT", { adminNote: $("#note", view).value }), "Note saved");
      Object.assign(o, out.order);
    };
    $("#delOrder", view).onclick = async () => {
      if (!(await confirmBox(`Delete order ${esc(o.number)} permanently? Points already added or spent are not changed. To return points, mark it Cancelled first.`))) return;
      await run(() => api(`/api/admin/orders/${o.id}`, "DELETE"), "Order deleted");
      D.orders = D.orders.filter((x) => x.id !== o.id);
      go("orders", null, true);
    };
  },
};

// ---------- Products ----------
const SIZE_PRESETS = [
  ["Clothing S–XXL", ["S", "M", "L", "XL", "XXL"]],
  ["Clothing XS–3XL", ["XS", "S", "M", "L", "XL", "XXL", "3XL"]],
  ["Shoes EU 39–46", ["39", "40", "41", "42", "43", "44", "45", "46"]],
  ["Waist 28–40", ["28", "30", "32", "34", "36", "38", "40"]],
  ["One size", ["One size"]],
];
const VARIANT_LABELS = ["Photo", "Color", "Design", "Pattern", "Finish", "Model", "Caliber", "Length"];

VIEWS.products = {
  title: (sub) => (sub === "new" ? "New product" : sub ? "Edit product" : "Products"),
  q: "", cat: "", status: "", page: 1,
  render(view, sub) {
    if (sub) return this.editor(view, sub);
    $("#headActions").innerHTML = `<button class="btn btn-primary" data-go="products" data-sub="new">+ Add product</button>`;
    view.innerHTML = `
      <div class="toolbar">
        <input class="input" id="q" placeholder="Search name or brand" value="${esc(this.q)}">
        <select class="input" id="cat"><option value="">All categories</option>${D.categories.map((c) => `<option value="${c.id}" ${this.cat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <select class="input" id="st">
          ${[["", "Any status"], ["active", "Visible"], ["hidden", "Hidden"], ["oos", "Out of stock"], ["featured", "Featured"], ["redeem", "Redeemable with points"]].map(([v, l]) => `<option value="${v}" ${this.status === v ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <span class="spacer"></span><span class="muted small" id="count"></span>
      </div>
      <div class="card"><div id="list"></div></div>`;
    const sales = salesByProduct();
    const draw = () => {
      const q = this.q.toLowerCase();
      const rows = D.products.filter((p) =>
        (!q || `${p.name} ${p.brand}`.toLowerCase().includes(q)) && (!this.cat || p.categoryId === this.cat) &&
        (!this.status || (this.status === "active" && p.active) || (this.status === "hidden" && !p.active) || (this.status === "oos" && !p.inStock) ||
          (this.status === "featured" && p.featured) || (this.status === "redeem" && p.redeemPoints)));
      $("#count", view).textContent = `${rows.length} of ${D.products.length} products`;
      const size = 24;
      const pages = Math.max(1, Math.ceil(rows.length / size));
      this.page = Math.min(Math.max(1, this.page), pages);
      const slice = rows.slice((this.page - 1) * size, this.page * size);
      const pager = pages > 1 ? `<div class="toolbar" style="margin-top:12px">
        <button class="btn btn-secondary btn-sm" data-page="${this.page - 1}" ${this.page <= 1 ? "disabled" : ""}>Prev</button>
        <span class="muted small">Page ${this.page} of ${pages}</span>
        <button class="btn btn-secondary btn-sm" data-page="${this.page + 1}" ${this.page >= pages ? "disabled" : ""}>Next</button>
      </div>` : "";
      $("#list", view).innerHTML = rows.length ? `<div class="table-wrap"><table class="t">
        <tr><th>Product</th><th>Category</th><th class="num">Price</th><th>Points</th><th class="num">Sold</th><th>Status</th><th>Visible</th></tr>
        ${slice.map((p) => {
          const s = sales.get(p.id);
          return `<tr class="click" data-edit="${p.id}">
            <td><div class="cell-prod">${thumb(p.image || p.variants[0]?.image, "")}<div><strong>${esc(p.name)}</strong><span class="muted small">${esc(p.brand)}${p.variants.length ? ` · ${p.variants.length} ${esc(p.variantLabel.toLowerCase())}s` : ""}${p.sizes.length ? ` · ${p.sizes.length} sizes` : ""}</span>${dots(p)}</div></div></td>
            <td>${esc(catName(p.categoryId))}</td>
            <td class="num">${money(p.price)}</td>
            <td><span class="small">${rateOf(p)}/$${p.pointsPerDollar == null ? ' <span class="muted">(default)</span>' : ""}</span>${p.redeemPoints ? `<br><span class="pill pill-green">${p.redeemPoints} pts</span>` : ""}</td>
            <td class="num">${s ? `${s.units}<br><span class="muted small">${money(s.revenue)}</span>` : "–"}</td>
            <td>${!p.inStock ? '<span class="pill pill-red">Out of stock</span> ' : ""}${p.featured ? '<span class="pill pill-gold">Featured</span>' : ""}</td>
            <td><label class="switch" data-stop><input type="checkbox" data-vis="${p.id}" ${p.active ? "checked" : ""}><i></i></label></td>
          </tr>`;
        }).join("")}</table></div>${pager}` : `<p class="empty">No products match.</p>`;
    };
    $("#q", view).oninput = (e) => { this.q = e.target.value; this.page = 1; draw(); };
    $("#cat", view).onchange = (e) => { this.cat = e.target.value; this.page = 1; draw(); };
    $("#st", view).onchange = (e) => { this.status = e.target.value; this.page = 1; draw(); };
    view.onclick = (e) => {
      const pageBtn = e.target.closest("[data-page]");
      if (pageBtn && !pageBtn.disabled) { this.page = Number(pageBtn.dataset.page); draw(); return; }
      if (e.target.closest("[data-stop]")) return;
      const r = e.target.closest("[data-edit]");
      if (r) go("products", r.dataset.edit);
    };
    view.onchange = async (e) => {
      const vis = e.target.closest("[data-vis]");
      if (!vis) return;
      const p = D.products.find((x) => x.id === vis.dataset.vis);
      const out = await run(() => api(`/api/admin/products/${p.id}`, "PUT", { ...p, active: vis.checked }), vis.checked ? "Product is visible" : "Product hidden");
      Object.assign(p, out.product);
      dirty = false;
    };
    draw();
  },

  editor(view, id) {
    const isNew = id === "new";
    const src = isNew ? null : D.products.find((p) => p.id === id);
    if (!isNew && !src) return (view.innerHTML = `<p class="empty">Product not found.</p>`);
    const ed = src ? clone(src) : {
      name: "", brand: "", categoryId: D.categories[0]?.id || "", price: 0, compareAtPrice: null, description: "", image: "",
      details: [], sizes: [], variantLabel: "Color", variants: [], inStock: true, active: true, featured: false, pointsPerDollar: null, redeemPoints: null,
    };
    const self = this;
    $("#headActions").innerHTML = `<button class="btn btn-secondary" data-go="products">&lsaquo; All products</button>`;

    const setPath = (obj, path, val) => {
      const parts = path.split(".");
      let o = obj;
      parts.slice(0, -1).forEach((p) => (o = o[p]));
      o[parts.at(-1)] = val;
    };
    const sync = () => {
      $$("[data-p]", view).forEach((el) => {
        let v = el.type === "checkbox" ? el.checked : el.value;
        if (el.dataset.num !== undefined) v = el.value === "" ? null : Number(el.value);
        setPath(ed, el.dataset.p, v);
      });
    };
    const P = (path, val, o = {}) => attrs({ "data-p": path, value: val ?? "", type: o.type || "text", placeholder: o.placeholder, "data-num": o.num ? "" : undefined, step: o.num ? "any" : undefined, min: o.num ? 0 : undefined, list: o.list, class: o.cls || "input" });
    const sales = salesByProduct().get(src?.id);

    const draw = () => {
      view.innerHTML = `
        <div class="split">
          <div>
            <div class="card">
              <h2 style="margin-bottom:14px">Basic info</h2>
              <div class="grid g2">
                <label class="field span2"><span>Product name</span><input ${P("name", ed.name, { placeholder: "e.g. Pentagon Combat Cargo Pant" })}></label>
                <label class="field"><span>Brand</span><input ${P("brand", ed.brand, { list: "brandList", placeholder: "e.g. PENTAGON" })}><datalist id="brandList">${brands().map((b) => `<option value="${esc(b)}">`).join("")}</datalist></label>
                <label class="field"><span>Category</span>
                  <div class="row" style="flex-wrap:nowrap"><select data-p="categoryId" class="input">${D.categories.map((c) => `<option value="${c.id}" ${c.id === ed.categoryId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}<option value="" ${!ed.categoryId ? "selected" : ""}>No category</option></select>
                  <button type="button" class="btn btn-secondary btn-sm" id="newCat" title="Add a category">+ New</button></div></label>
                <label class="field"><span>Price (USD)</span><input ${P("price", ed.price, { type: "number", num: true })}></label>
                <label class="field"><span>Compare-at price <span class="hint">· optional, shows as crossed out "SALE"</span></span><input ${P("compareAtPrice", ed.compareAtPrice, { type: "number", num: true, placeholder: "e.g. 85" })}></label>
              </div>
            </div>

            <div class="card">
              <h2 style="margin-bottom:14px">Description & details</h2>
              <label class="field"><span>Description <span class="hint">· leave an empty line between paragraphs</span></span><textarea data-p="description" rows="5">${esc(ed.description)}</textarea></label>
              <div class="field" style="margin-top:14px"><span>Specifications <span class="hint">· shown as a table, e.g. Material → Cotton</span></span>
                <div class="rows">${ed.details.map((d, i) => `
                  <div class="rrow">
                    <input ${P(`details.${i}.label`, d.label, { placeholder: "Label (e.g. Material)" })} style="max-width:200px">
                    <input ${P(`details.${i}.value`, d.value, { placeholder: "Value (e.g. 100% cotton)" })}>
                    <button type="button" class="icon-btn danger" data-del-detail="${i}" title="Remove">&times;</button>
                  </div>`).join("")}</div>
                <div><button type="button" class="btn btn-secondary btn-sm" id="addDetail">+ Add specification</button></div>
              </div>
            </div>

            <div class="card">
              <h2>Sizes</h2>
              <p class="card-sub" style="margin-top:4px">For clothes, shoes and anything with sizes. Click a size to mark it sold out; customers then can't pick it. Leave empty if the product has no sizes.</p>
              <div class="chips">
                ${ed.sizes.map((s, i) => `<span class="chip ${s.available ? "" : "off"}"><span class="tog" data-tog-size="${i}" title="Click to mark ${s.available ? "sold out" : "available"}">${esc(s.name)}</span><button type="button" data-del-size="${i}" aria-label="Remove">&times;</button></span>`).join("")}
                <input class="input-sm chip-input" id="sizeIn" placeholder="Add size…">
                <button type="button" class="btn btn-secondary btn-sm" id="addSize">Add</button>
              </div>
              <div class="presets"><span class="muted small" style="align-self:center">Quick add:</span>${SIZE_PRESETS.map(([l], i) => `<button type="button" class="btn btn-secondary btn-sm" data-preset="${i}">${l}</button>`).join("")}
                ${ed.sizes.length ? `<button type="button" class="btn btn-ghost btn-sm" id="clearSizes" style="color:var(--danger)">Clear all</button>` : ""}</div>
            </div>

            <div class="card">
              <div class="card-head" style="margin-bottom:6px"><h2>Options (colors / designs)</h2></div>
              <p class="card-sub" style="margin-top:0">Add each color or design of this product. On the website, customers switch between them on the same page and the photo and price update instantly.</p>
              <div class="row" style="margin-bottom:12px">
                <label class="field" style="max-width:220px"><span>Option name shown to customers</span><input ${P("variantLabel", ed.variantLabel, { list: "vlabels" })}><datalist id="vlabels">${VARIANT_LABELS.map((l) => `<option value="${l}">`).join("")}</datalist></label>
              </div>
              <div class="rows">${ed.variants.map((v, i) => `
                <div class="rrow">
                  <div class="order-btns"><button type="button" class="icon-btn" data-vup="${i}" title="Move up">&#9650;</button><button type="button" class="icon-btn" data-vdown="${i}" title="Move down">&#9660;</button></div>
                  <input type="color" data-p="variants.${i}.color" value="${esc(v.color)}" title="Swatch color">
                  <div class="mini-up ${v.image ? "has" : ""}" data-vimg="${i}" title="${v.image ? "Change photo" : "Add a photo for this option"}" style="${v.image ? `background-image:url('${esc(imgSrc(v.image))}')` : ""}">${v.image ? "" : "+"}</div>
                  <div class="grow"><input ${P(`variants.${i}.name`, v.name, { placeholder: "Name (e.g. Olive)" })}></div>
                  <div class="w-price"><input ${P(`variants.${i}.price`, v.price, { type: "number", num: true, placeholder: `$ ${ed.price || 0}` })} title="Leave empty to use the product price"></div>
                  <label class="switch" title="In stock"><input type="checkbox" data-p="variants.${i}.inStock" ${v.inStock ? "checked" : ""}><i></i><span class="small">In stock</span></label>
                  ${v.image ? `<button type="button" class="icon-btn" data-vimg-rm="${i}" title="Remove photo">&#128465;</button>` : ""}
                  <button type="button" class="icon-btn danger" data-del-variant="${i}" title="Remove option">&times;</button>
                </div>`).join("")}</div>
              ${ed.variants.length ? `<p class="muted small" style="margin-top:8px">Price box: leave empty to use the main price. Photo: optional; without one the main product photo is used.</p>` : ""}
              <div style="margin-top:10px"><button type="button" class="btn btn-secondary btn-sm" id="addVariant">+ Add ${esc((ed.variantLabel || "option").toLowerCase())}</button></div>
            </div>
          </div>

          <div>
            <div class="card">
              <h2 style="margin-bottom:6px">Photos</h2>
              <p class="card-sub" style="margin-top:0">Upload one photo or several at once. The first is the cover. Customers switch between the rest on the product page.</p>
              ${productPhotos(ed).length ? `<div class="photo-grid">${productPhotos(ed).map((url, i) => `
                <div class="photo-tile${i === 0 ? " cover" : ""}" style="background-image:url('${esc(imgSrc(url))}')">
                  <span class="tag">${i === 0 ? "Cover" : i + 1}</span>
                  <span class="tile-actions">
                    ${i > 0 ? `<button type="button" class="icon-btn" data-photo-cover="${i}" title="Make cover">&#9733;</button>` : ""}
                    ${i > 0 ? `<button type="button" class="icon-btn" data-photo-left="${i}" title="Move earlier">&#9664;</button>` : ""}
                    ${i < productPhotos(ed).length - 1 ? `<button type="button" class="icon-btn" data-photo-right="${i}" title="Move later">&#9654;</button>` : ""}
                    <button type="button" class="icon-btn danger" data-photo-rm="${i}" title="Remove photo">&times;</button>
                  </span>
                </div>`).join("")}</div>` : `<p class="muted small">No photos yet.</p>`}
              <div style="margin-top:10px"><button type="button" class="btn btn-secondary btn-sm" id="addPhotos">Upload photos</button></div>
            </div>

            <div class="card">
              <h2 style="margin-bottom:12px">Visibility</h2>
              <div class="grid">
                <label class="switch"><input type="checkbox" data-p="active" ${ed.active ? "checked" : ""}><i></i>Visible on the website</label>
                <label class="switch"><input type="checkbox" data-p="inStock" ${ed.inStock ? "checked" : ""}><i></i>In stock</label>
                <label class="switch"><input type="checkbox" data-p="featured" ${ed.featured ? "checked" : ""}><i></i>Featured</label>
              </div>
            </div>

            <div class="card">
              <h2 style="margin-bottom:12px">Reward points</h2>
              <div class="grid">
                <label class="field"><span>Points earned per $1 spent</span><input ${P("pointsPerDollar", ed.pointsPerDollar, { type: "number", num: true, placeholder: `Store default (${defRate()})` })}></label>
                <label class="field"><span>Redeem price in points <span class="hint">· empty = can't be redeemed</span></span><input ${P("redeemPoints", ed.redeemPoints, { type: "number", num: true, placeholder: "e.g. 500" })}></label>
                <div class="callout" id="ptsInfo"></div>
              </div>
            </div>

            ${sales ? `<div class="card"><h2 style="margin-bottom:10px">Sales</h2><dl class="kv"><dt>Units sold</dt><dd>${sales.units}</dd><dt>Revenue</dt><dd>${money(sales.revenue)}</dd><dt>Redeemed</dt><dd>${sales.redeemed}</dd></dl></div>` : ""}
          </div>
        </div>
        <div class="savebar">
          <span class="dirty" ${dirty ? "" : "hidden"}>&#9679; Unsaved changes</span>
          ${isNew ? "" : `<button class="btn btn-danger" id="delProd">Delete</button><button class="btn btn-secondary" id="dupProd">Duplicate</button>`}
          <button class="btn btn-secondary" data-go="products">Cancel</button>
          <button class="btn btn-primary" id="saveProd">${isNew ? "Create product" : "Save product"}</button>
        </div>`;
      updatePts();
    };

    const updatePts = () => {
      sync();
      const rate = ed.pointsPerDollar ?? defRate();
      const earn = Math.floor((ed.price || 0) * rate);
      const r = ed.redeemPoints;
      $("#ptsInfo", view).innerHTML = `A customer buying this for <strong>${money(ed.price)}</strong> earns <strong>${earn} points</strong>.` +
        (r ? `<br>They can also get it free for <strong>${r} points</strong> (about ${money(r / (defRate() || 1))} of shopping at the default rate).` : `<br>Not available for redemption.`);
    };

    const rerender = () => { sync(); const y = window.scrollY; draw(); window.scrollTo({ top: y }); };
    const addSizes = (names) => {
      for (const n of names) if (n && !ed.sizes.some((s) => s.name.toLowerCase() === n.toLowerCase())) ed.sizes.push({ name: n, available: true });
      markDirty();
      rerender();
    };

    view.oninput = (e) => { if (e.target.closest("[data-p]")) { markDirty(); if (/price|pointsPerDollar|redeemPoints/.test(e.target.dataset.p)) updatePts(); } };
    view.onkeydown = (e) => {
      if (e.target.id === "sizeIn" && e.key === "Enter") { e.preventDefault(); addSizes(e.target.value.split(",").map((s) => s.trim())); setTimeout(() => $("#sizeIn", view)?.focus()); }
    };
    view.onclick = async (e) => {
      const t = e.target;
      const c = (sel) => t.closest(sel);
      if (c("#addDetail")) { sync(); ed.details.push({ label: "", value: "" }); markDirty(); rerender(); return; }
      if (c("[data-del-detail]")) { sync(); ed.details.splice(+c("[data-del-detail]").dataset.delDetail, 1); markDirty(); rerender(); return; }
      if (c("#addSize")) { addSizes($("#sizeIn", view).value.split(",").map((s) => s.trim())); return; }
      if (c("[data-preset]")) { sync(); addSizes(SIZE_PRESETS[+c("[data-preset]").dataset.preset][1]); return; }
      if (c("#clearSizes")) { sync(); ed.sizes = []; markDirty(); rerender(); return; }
      if (c("[data-tog-size]")) { sync(); const s = ed.sizes[+c("[data-tog-size]").dataset.togSize]; s.available = !s.available; markDirty(); rerender(); return; }
      if (c("[data-del-size]")) { sync(); ed.sizes.splice(+c("[data-del-size]").dataset.delSize, 1); markDirty(); rerender(); return; }
      if (c("#addVariant")) { sync(); ed.variants.push({ name: "", color: "#8b8b7a", image: "", price: null, inStock: true }); markDirty(); rerender(); $$("[data-p$='.name']", view).at(-1)?.focus(); return; }
      if (c("[data-del-variant]")) { sync(); ed.variants.splice(+c("[data-del-variant]").dataset.delVariant, 1); markDirty(); rerender(); return; }
      if (c("[data-vup]") || c("[data-vdown]")) {
        sync();
        const i = +(c("[data-vup]")?.dataset.vup ?? c("[data-vdown]").dataset.vdown);
        const j = c("[data-vup]") ? i - 1 : i + 1;
        if (j < 0 || j >= ed.variants.length) return;
        [ed.variants[i], ed.variants[j]] = [ed.variants[j], ed.variants[i]];
        markDirty(); rerender(); return;
      }
      if (c("[data-vimg]")) { sync(); const i = +c("[data-vimg]").dataset.vimg; const url = await pickImage(); if (url) { ed.variants[i].image = url; markDirty(); rerender(); } return; }
      if (c("[data-vimg-rm]")) { sync(); ed.variants[+c("[data-vimg-rm]").dataset.vimgRm].image = ""; markDirty(); rerender(); return; }
      if (c("#addPhotos")) {
        sync();
        const urls = await pickImages({ multiple: true });
        if (urls.length) { addProductPhotos(ed, urls); markDirty(); rerender(); }
        return;
      }
      if (c("[data-photo-rm]")) { sync(); removeProductPhoto(ed, +c("[data-photo-rm]").dataset.photoRm); markDirty(); rerender(); return; }
      if (c("[data-photo-left]") || c("[data-photo-right]")) {
        sync();
        const i = +(c("[data-photo-left]")?.dataset.photoLeft ?? c("[data-photo-right]").dataset.photoRight);
        moveProductPhoto(ed, i, c("[data-photo-left]") ? i - 1 : i + 1);
        markDirty(); rerender(); return;
      }
      if (c("[data-photo-cover]")) { sync(); moveProductPhoto(ed, +c("[data-photo-cover]").dataset.photoCover, 0); markDirty(); rerender(); return; }
      if (c("#newCat")) {
        const name = prompt("New category name");
        if (!name) return;
        sync();
        const cats = [...D.categories, { name: name.trim(), inSidebar: true, asChip: false }];
        const out = await run(() => api("/api/admin/categories", "PUT", { categories: cats }), "Category added");
        D.categories = out.categories;
        ed.categoryId = D.categories.at(-1).id;
        refreshLinkOptions();
        markDirty(); rerender(); return;
      }
      if (c("#saveProd")) {
        sync();
        if (!ed.name.trim()) return toast("Please enter a product name", true);
        if (ed.variants.some((v) => !v.name.trim())) return toast(`Every ${ed.variantLabel.toLowerCase()} needs a name`, true);
        const out = await run(() => (isNew ? api("/api/admin/products", "POST", ed) : api(`/api/admin/products/${src.id}`, "PUT", ed)), isNew ? "Product created" : "Product saved");
        if (isNew) D.products.unshift(out.product);
        else Object.assign(src, out.product);
        dirty = false;
        go("products", out.product.id, true);
        return;
      }
      if (c("#dupProd")) {
        if (!confirmLeave()) return;
        const copy = { ...clone(src), name: `${src.name} (copy)`, active: false };
        delete copy.id;
        const out = await run(() => api("/api/admin/products", "POST", copy), "Duplicated. The copy is hidden until you make it visible.");
        D.products.unshift(out.product);
        go("products", out.product.id, true);
        return;
      }
      if (c("#delProd")) {
        if (!(await confirmBox(`Delete <strong>${esc(src.name)}</strong>? It will be removed from the website. Past orders keep their details.`))) return;
        await run(() => api(`/api/admin/products/${src.id}`, "DELETE"), "Product deleted");
        D.products = D.products.filter((p) => p.id !== src.id);
        dirty = false;
        go("products", null, true);
      }
    };
    draw();
  },
};

// ---------- Categories ----------
VIEWS.categories = {
  title: "Categories",
  render(view) {
    let cats = clone(D.categories);
    const count = (id) => D.products.filter((p) => p.categoryId === id).length;
    const draw = () => {
      view.innerHTML = `
        <div class="card">
          <p class="card-sub" style="margin-top:0">Categories appear in the left menu of the website. Turn on <strong>Quick link</strong> to also show one as a round button under the banner and in the footer. Use the arrows to change the order.</p>
          <div class="rows">${cats.map((c, i) => `
            <div class="rrow">
              <div class="order-btns"><button class="icon-btn" data-up="${i}">&#9650;</button><button class="icon-btn" data-down="${i}">&#9660;</button></div>
              <div class="grow"><input class="input track" data-i="${i}" data-f="name" value="${esc(c.name)}" placeholder="Category name"></div>
              <span class="muted small" style="min-width:80px">${c.id ? `${count(c.id)} products` : "new"}</span>
              <label class="switch"><input type="checkbox" class="track" data-i="${i}" data-f="inSidebar" ${c.inSidebar ? "checked" : ""}><i></i><span class="small">Menu</span></label>
              <label class="switch"><input type="checkbox" class="track" data-i="${i}" data-f="asChip" ${c.asChip ? "checked" : ""}><i></i><span class="small">Quick link</span></label>
              <button class="icon-btn danger" data-del="${i}" title="Delete">&times;</button>
            </div>`).join("")}</div>
          <div style="margin-top:12px"><button class="btn btn-secondary btn-sm" id="add">+ Add category</button></div>
        </div>
        ${saveBar()}`;
    };
    const sync = () => $$(".track", view).forEach((el) => (cats[+el.dataset.i][el.dataset.f] = el.type === "checkbox" ? el.checked : el.value));
    view.onclick = async (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      sync();
      if (t.id === "add") { cats.push({ name: "", inSidebar: true, asChip: false }); markDirty(); draw(); $$(".track[data-f=name]", view).at(-1).focus(); }
      else if (t.dataset.up || t.dataset.down) {
        const i = +(t.dataset.up ?? t.dataset.down), j = t.dataset.up ? i - 1 : i + 1;
        if (j < 0 || j >= cats.length) return;
        [cats[i], cats[j]] = [cats[j], cats[i]]; markDirty(); draw();
      } else if (t.dataset.del) {
        const c = cats[+t.dataset.del];
        const n = c.id ? count(c.id) : 0;
        if (n && !(await confirmBox(`<strong>${esc(c.name)}</strong> has ${n} product(s). They will become uncategorized (still visible in search and homepage sections).`))) return;
        cats.splice(+t.dataset.del, 1); markDirty(); draw();
      } else if (t.hasAttribute("data-save")) {
        if (cats.some((c) => !c.name.trim())) return toast("Every category needs a name", true);
        const out = await run(() => api("/api/admin/categories", "PUT", { categories: cats }), "Categories saved");
        D.categories = out.categories;
        cats = clone(D.categories);
        refreshLinkOptions();
        dirty = false;
        draw();
      }
    };
    draw();
  },
};

// ---------- Customers ----------
VIEWS.customers = {
  title: (sub) => (sub ? "Customer" : "Customers"),
  q: "",
  render(view, sub) {
    if (sub) return this.detail(view, sub);
    const stats = (c) => {
      const os = D.orders.filter((o) => o.customerId === c.id && o.status !== "cancelled");
      return { n: os.length, spent: os.reduce((s, o) => s + o.total, 0) };
    };
    view.innerHTML = `
      <div class="toolbar"><input class="input" id="q" placeholder="Search name, email or phone" value="${esc(this.q)}"><span class="spacer"></span><span class="muted small">${D.customers.length} registered customers</span></div>
      <div class="card"><div id="list"></div></div>`;
    const draw = () => {
      const q = this.q.toLowerCase();
      const rows = D.customers.filter((c) => !q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      $("#list", view).innerHTML = rows.length ? `<div class="table-wrap"><table class="t">
        <tr><th>Name</th><th>Email</th><th>Phone</th><th class="num">Orders</th><th class="num">Spent</th><th class="num">Points</th><th>Joined</th></tr>
        ${rows.map((c) => { const s = stats(c); return `<tr class="click" data-go="customers" data-sub="${c.id}">
          <td><strong>${esc(c.name)}</strong> ${c.blocked ? '<span class="pill pill-red">Blocked</span>' : ""}</td><td>${esc(c.email)}</td><td>${esc(c.phone || "–")}</td>
          <td class="num">${s.n}</td><td class="num">${money(s.spent)}</td><td class="num"><strong>${c.points.toLocaleString()}</strong></td><td>${fmtDate(c.createdAt)}</td></tr>`; }).join("")}
      </table></div>` : `<p class="empty">${D.customers.length ? "No customers match." : "No customer accounts yet. Customers sign up from the account icon on the website."}</p>`;
    };
    $("#q", view).oninput = (e) => { this.q = e.target.value; draw(); };
    draw();
  },
  detail(view, id) {
    const c = D.customers.find((x) => x.id === id);
    if (!c) return (view.innerHTML = `<p class="empty">Customer not found.</p>`);
    $("#headActions").innerHTML = `<button class="btn btn-secondary" data-go="customers">&lsaquo; All customers</button>`;
    const orders = D.orders.filter((o) => o.customerId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const ledger = D.pointsLedger.filter((l) => l.customerId === c.id).reverse();
    view.innerHTML = `
      <div class="split">
        <div>
          <div class="card">
            <h2 style="margin-bottom:6px">Points history</h2>
            ${ledger.length ? `<div class="table-wrap"><table class="t"><tr><th>Date</th><th>Reason</th><th class="num">Points</th></tr>
              ${ledger.map((l) => `<tr><td>${fmtDateTime(l.at)}</td><td>${esc(l.reason)}</td><td class="num" style="color:${l.delta > 0 ? "var(--green)" : "var(--danger)"};font-weight:600">${l.delta > 0 ? "+" : ""}${l.delta}</td></tr>`).join("")}</table></div>` : `<p class="empty">No points activity yet.</p>`}
          </div>
          <div class="card">
            <h2 style="margin-bottom:6px">Orders</h2>
            ${orders.length ? `<div class="table-wrap"><table class="t"><tr><th>Order</th><th>Date</th><th>Status</th><th class="num">Total</th></tr>
              ${orders.map((o) => `<tr class="click" data-go="orders" data-sub="${o.id}"><td><strong>${esc(o.number)}</strong></td><td>${fmtDate(o.createdAt)}</td><td>${statusPill(o.status)}</td><td class="num">${money(o.total)}</td></tr>`).join("")}</table></div>` : `<p class="empty">No orders yet.</p>`}
          </div>
        </div>
        <div>
          <div class="card">
            <div class="stat" style="border:none;padding:0;margin-bottom:14px"><span>Points balance</span><strong>${c.points.toLocaleString()}</strong></div>
            <h2 style="margin-bottom:8px;font-size:13px">Add or remove points</h2>
            <div class="grid">
              <label class="field"><span>Amount <span class="hint">· use a minus sign to remove, e.g. -100</span></span><input class="input" id="pDelta" type="number" step="1" placeholder="e.g. 100"></label>
              <label class="field"><span>Reason <span class="hint">· the customer sees this</span></span><input class="input" id="pReason" placeholder="e.g. Birthday gift"></label>
              <button class="btn btn-primary" id="applyPts">Apply</button>
            </div>
          </div>
          <div class="card">
            <h2 style="margin-bottom:12px">Details</h2>
            <div class="grid">
              <label class="field"><span>Name</span><input class="input" id="cName" value="${esc(c.name)}"></label>
              <label class="field"><span>Email</span><input class="input" value="${esc(c.email)}" disabled></label>
              <label class="field"><span>Phone</span><input class="input" id="cPhone" value="${esc(c.phone || "")}"></label>
              <label class="switch"><input type="checkbox" id="cBlocked" ${c.blocked ? "checked" : ""}><i></i>Block this account</label>
              <p class="muted small">Joined ${fmtDate(c.createdAt)}</p>
              <button class="btn btn-secondary" id="saveCust">Save details</button>
              ${c.phone ? `<a class="btn btn-secondary" target="_blank" rel="noopener" href="https://wa.me/${esc(c.phone.replace(/\D/g, ""))}">WhatsApp customer</a>` : ""}
            </div>
          </div>
          <button class="btn btn-danger btn-block" id="delCust">Delete account</button>
        </div>
      </div>`;
    const update = async (body, msg) => {
      const out = await run(() => api(`/api/admin/customers/${c.id}`, "PUT", body), msg);
      await loadData();
      go("customers", c.id, true);
      return out;
    };
    $("#applyPts", view).onclick = () => {
      const d = Math.round(Number($("#pDelta", view).value));
      if (!d) return toast("Enter a number of points", true);
      update({ pointsDelta: d, reason: $("#pReason", view).value }, d > 0 ? `Added ${d} points` : `Removed ${-d} points`);
    };
    $("#saveCust", view).onclick = () => update({ name: $("#cName", view).value, phone: $("#cPhone", view).value, blocked: $("#cBlocked", view).checked }, "Customer saved");
    $("#delCust", view).onclick = async () => {
      if (!(await confirmBox(`Delete <strong>${esc(c.name)}</strong>'s account and all their points? Their past orders stay in Orders.`))) return;
      await run(() => api(`/api/admin/customers/${c.id}`, "DELETE"), "Account deleted");
      await loadData();
      go("customers", null, true);
    };
  },
};

// ---------- Points & rewards ----------
VIEWS.points = {
  title: "Points & rewards",
  render(view) {
    const p = D.settings.points;
    const holders = [...D.customers].sort((a, b) => b.points - a.points).slice(0, 8);
    view.innerHTML = `
      <div class="split">
        <div class="card" id="settingsCard">
          <h2 style="margin-bottom:14px">How points work</h2>
          <div class="grid">
            ${fSwitch("points.enabled", "Reward points are turned on", p.enabled)}
            <div class="grid g2">
              ${fNum("points.defaultPointsPerDollar", "Default points per $1 spent", p.defaultPointsPerDollar, { hint: "used when a product has no own rate" })}
              ${fNum("points.signupBonus", "Welcome bonus for new accounts", p.signupBonus, { step: 1 })}
            </div>
            <div class="callout">Customers need an account to collect points. Points are added when you mark an order <strong>Delivered</strong>, and returned if an order is cancelled. You can set a different rate or a redeem price for each product in the table below.</div>
          </div>
        </div>
        <div class="card">
          <h2 style="margin-bottom:10px">Top point holders</h2>
          ${holders.length ? holders.map((c) => `<div class="bar-row" style="grid-template-columns:1fr auto"><a href="#" data-go="customers" data-sub="${c.id}">${esc(c.name)}</a><strong>${c.points.toLocaleString()}</strong></div>`).join("") : `<p class="muted">No customers yet.</p>`}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Points per product</h2><input class="input" id="q" placeholder="Filter products" style="max-width:240px"></div>
        <p class="card-sub">Leave "Points per $1" empty to use the default. Leave "Redeem price" empty if the product can't be bought with points.</p>
        <div class="table-wrap"><table class="t" id="ptable">
          <tr><th>Product</th><th class="num">Price</th><th>Points per $1</th><th class="num">Customer earns</th><th>Redeem price (points)</th></tr>
          ${D.products.map((x) => `<tr data-row="${esc(`${x.name} ${x.brand}`.toLowerCase())}">
            <td><div class="cell-prod" style="min-width:200px">${thumb(x.image, "")}<div><strong>${esc(x.name)}</strong><span class="muted small">${esc(x.brand)}</span></div></div></td>
            <td class="num">${money(x.price)}</td>
            <td><input class="input-sm track" style="width:120px" type="number" min="0" step="any" data-pid="${x.id}" data-f="pointsPerDollar" value="${x.pointsPerDollar ?? ""}" placeholder="Default (${p.defaultPointsPerDollar})"></td>
            <td class="num" data-earn="${x.id}">${Math.floor(x.price * rateOf(x))} pts</td>
            <td><input class="input-sm track" style="width:120px" type="number" min="0" step="1" data-pid="${x.id}" data-f="redeemPoints" value="${x.redeemPoints ?? ""}" placeholder="Not redeemable"></td>
          </tr>`).join("")}
        </table></div>
      </div>
      ${saveBar("Save points settings")}`;
    $("#q", view).oninput = (e) => {
      const q = e.target.value.toLowerCase();
      $$("[data-row]", view).forEach((r) => (r.hidden = !r.dataset.row.includes(q)));
    };
    view.oninput = (e) => {
      const el = e.target.closest("[data-pid]");
      const def = Number($("[data-k='points.defaultPointsPerDollar']", view).value) || 0;
      const rows = el ? [el.dataset.pid] : D.products.map((x) => x.id);
      for (const pid of rows) {
        const prod = D.products.find((x) => x.id === pid);
        const v = $(`[data-pid="${pid}"][data-f=pointsPerDollar]`, view).value;
        $(`[data-earn="${pid}"]`, view).textContent = `${Math.floor(prod.price * (v === "" ? def : Number(v)))} pts`;
      }
      $$("[data-f=pointsPerDollar]", view).forEach((i) => (i.placeholder = `Default (${def})`));
    };
    $("[data-save]", view).onclick = async () => {
      await saveSettings($("#settingsCard", view));
      const changed = D.products.filter((x) => {
        const r = $(`[data-pid="${x.id}"][data-f=pointsPerDollar]`, view).value;
        const d = $(`[data-pid="${x.id}"][data-f=redeemPoints]`, view).value;
        const nr = r === "" ? null : Number(r), nd = d === "" || Number(d) === 0 ? null : Math.round(Number(d));
        if (nr === x.pointsPerDollar && nd === x.redeemPoints) return false;
        x._next = { pointsPerDollar: nr, redeemPoints: nd };
        return true;
      });
      for (const x of changed) {
        const out = await run(() => api(`/api/admin/products/${x.id}`, "PUT", { ...x, ...x._next }));
        Object.assign(x, out.product);
        delete x._next;
      }
      if (changed.length) toast(`Saved points for ${changed.length} product${changed.length > 1 ? "s" : ""}`);
      dirty = false;
      go("points", null, true);
    };
  },
};

// ---------- Homepage ----------
VIEWS.homepage = {
  title: "Homepage",
  render(view) {
    const s = D.settings;
    let sections = clone(D.sections);
    const srcOpts = [["brand", "Products of a brand"], ["category", "Products in a category"], ["featured", "Featured products"], ["newest", "Newest products"], ["manual", "Hand-picked products"]];
    const sectionsHtml = () => sections.map((sec, i) => {
      let valueField = "";
      if (sec.source === "brand") valueField = `<select class="input-sm sec" data-i="${i}" data-f="value">${brands().map((b) => `<option ${b === sec.value ? "selected" : ""}>${esc(b)}</option>`).join("")}</select>`;
      if (sec.source === "category") valueField = `<select class="input-sm sec" data-i="${i}" data-f="value">${D.categories.map((c) => `<option value="${c.id}" ${c.id === sec.value ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>`;
      if (sec.source === "manual") valueField = `<button class="btn btn-secondary btn-sm" data-pick="${i}">Choose products (${sec.productIds.length})</button>`;
      return `
        <div class="rrow">
          <div class="order-btns"><button class="icon-btn" data-up="${i}">&#9650;</button><button class="icon-btn" data-down="${i}">&#9660;</button></div>
          <div class="grow" style="display:grid;grid-template-columns:minmax(140px,1.3fr) minmax(150px,1fr) minmax(140px,1fr) 70px;gap:8px;align-items:center">
            <input class="input-sm sec" data-i="${i}" data-f="title" value="${esc(sec.title)}" placeholder="Section title">
            <select class="input-sm sec" data-i="${i}" data-f="source" data-redraw>${srcOpts.map(([v, l]) => `<option value="${v}" ${v === sec.source ? "selected" : ""}>${l}</option>`).join("")}</select>
            <div>${valueField}</div>
            <input class="input-sm sec" data-i="${i}" data-f="limit" type="number" min="1" max="48" value="${sec.limit}" title="How many products to show">
          </div>
          <label class="switch" title="Show on homepage"><input type="checkbox" class="sec" data-i="${i}" data-f="enabled" ${sec.enabled ? "checked" : ""}><i></i></label>
          <button class="icon-btn danger" data-del="${i}">&times;</button>
        </div>`;
    }).join("");

    view.innerHTML = `
      <div class="card" id="heroCard">
        <h2 style="margin-bottom:14px">Main banner</h2>
        <div class="grid g2">
          <div class="span2">${fImage("hero.image", "Banner photo", s.hero.image, { wide: true, hint: "wide landscape photo works best" })}</div>
          ${fText("hero.eyebrow", "Small text above the title", s.hero.eyebrow)}
          ${fText("hero.title", "Title", s.hero.title)}
          ${fText("hero.buttonText", "Button text", s.hero.buttonText, { hint: "empty hides the button" })}
          ${fLink("hero.buttonLink", "Button link", s.hero.buttonLink)}
        </div>
      </div>
      <div class="card" id="annCard">
        <h2 style="margin-bottom:14px">Announcement bar</h2>
        <p class="card-sub">A thin strip at the very top of the website, e.g. for free delivery or holiday hours.</p>
        <div class="grid g2">
          <div class="span2">${fSwitch("announcement.enabled", "Show the announcement bar", s.announcement.enabled)}</div>
          ${fText("announcement.text", "Text", s.announcement.text)}
          ${fLink("announcement.link", "Link (optional)", s.announcement.link)}
        </div>
      </div>
      <div class="card">
        <h2>Product sections</h2>
        <p class="card-sub" style="margin-top:4px">The rows of products on the homepage. Columns: title · what to show · which brand/category · how many.</p>
        <div class="rows" id="secRows">${sectionsHtml()}</div>
        <div style="margin-top:12px"><button class="btn btn-secondary btn-sm" id="addSec">+ Add section</button></div>
      </div>
      <div class="card" id="nlCard">
        <h2 style="margin-bottom:14px">Newsletter box</h2>
        <div class="grid g2">
          <div class="span2">${fSwitch("newsletter.enabled", "Show the newsletter sign-up", s.newsletter.enabled)}</div>
          ${fText("newsletter.title", "Title", s.newsletter.title)}
          ${fText("newsletter.text", "Text", s.newsletter.text)}
        </div>
      </div>
      ${saveBar()}`;

    const syncSec = () => $$(".sec", view).forEach((el) => {
      const sec = sections[+el.dataset.i];
      sec[el.dataset.f] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value;
    });
    const redraw = () => { syncSec(); $("#secRows", view).innerHTML = sectionsHtml(); };
    view.onchange = (e) => {
      const el = e.target.closest("[data-redraw]");
      if (!el) return;
      syncSec();
      const sec = sections[+el.dataset.i];
      sec.value = sec.source === "brand" ? brands()[0] || "" : sec.source === "category" ? D.categories[0]?.id || "" : "";
      $("#secRows", view).innerHTML = sectionsHtml();
    };
    view.onclick = async (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.id === "addSec") { syncSec(); sections.push({ title: "New section", source: "featured", value: "", productIds: [], limit: 8, enabled: true }); markDirty(); $("#secRows", view).innerHTML = sectionsHtml(); }
      else if (t.dataset.del) { syncSec(); sections.splice(+t.dataset.del, 1); markDirty(); $("#secRows", view).innerHTML = sectionsHtml(); }
      else if (t.dataset.up || t.dataset.down) {
        syncSec();
        const i = +(t.dataset.up ?? t.dataset.down), j = t.dataset.up ? i - 1 : i + 1;
        if (j < 0 || j >= sections.length) return;
        [sections[i], sections[j]] = [sections[j], sections[i]]; markDirty(); $("#secRows", view).innerHTML = sectionsHtml();
      } else if (t.dataset.pick) {
        syncSec();
        const sec = sections[+t.dataset.pick];
        const ids = await pickProducts(sec.productIds);
        if (ids) { sec.productIds = ids; markDirty(); redraw(); }
      } else if (t.hasAttribute("data-save")) {
        syncSec();
        if (sections.some((x) => !x.title.trim())) return toast("Every section needs a title", true);
        const vals = readFields(view);
        const out = await run(() => api("/api/admin/settings", "PUT", vals));
        D.settings = out.settings;
        const so = await run(() => api("/api/admin/sections", "PUT", { sections }), "Homepage saved");
        D.sections = so.sections;
        sections = clone(D.sections);
        refreshLinkOptions();
        dirty = false;
        $(".savebar .dirty", view).hidden = true;
      }
    };
  },
};

function pickProducts(selected) {
  return new Promise((resolve) => {
    const sel = new Set(selected);
    const box = openModal(`
      <h3>Choose products</h3>
      <input class="input" id="pq" placeholder="Search products">
      <div class="pick-list" id="pl"></div>
      <div class="actions"><span class="muted small" id="pc" style="margin-right:auto;align-self:center"></span><button class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-primary" id="pOk">Done</button></div>`, true);
    const draw = () => {
      const q = $("#pq", box).value.toLowerCase();
      const matches = D.products.filter((p) => !q || `${p.name} ${p.brand}`.toLowerCase().includes(q));
      const shown = matches.slice(0, box._limit || 24);
      $("#pl", box).innerHTML = shown.map((p) => `
        <label class="pick"><input type="checkbox" data-id="${p.id}" ${sel.has(p.id) ? "checked" : ""}>${thumb(p.image, "")}<span><strong>${esc(p.name)}</strong><br><span class="muted small">${esc(p.brand)} · ${money(p.price)}</span></span></label>`).join("")
        + (shown.length < matches.length ? `<button type="button" class="btn btn-secondary btn-sm" id="pMore" style="margin-top:8px">Show more (${matches.length - shown.length} left)</button>` : "");
      $("#pc", box).textContent = `${sel.size} selected`;
      const more = $("#pMore", box);
      if (more) more.onclick = () => { box._limit = (box._limit || 24) + 24; draw(); };
    };
    $("#pq", box).oninput = () => { box._limit = 24; draw(); };
    $("#pl", box).onchange = (e) => { const id = e.target.dataset.id; e.target.checked ? sel.add(id) : sel.delete(id); $("#pc", box).textContent = `${sel.size} selected`; };
    $("#pOk", box).onclick = () => { closeModal(); resolve([...sel]); };
    draw();
  });
}

// ---------- Popup ----------
VIEWS.popup = {
  title: "Popup",
  render(view) {
    const p = D.settings.popup;
    view.innerHTML = `
      <div class="split">
        <div class="card">
          <h2 style="margin-bottom:14px">Welcome popup</h2>
          <div class="grid g2">
            <div class="span2">${fSwitch("popup.enabled", "Show the popup to visitors", p.enabled)}</div>
            ${fText("popup.eyebrow", "Small text on top", p.eyebrow)}
            ${fText("popup.title", "Title", p.title)}
            ${fArea("popup.text", "Message", p.text, { cls: "span2", rows: 2 })}
            ${fText("popup.buttonText", "Button text", p.buttonText, { hint: "empty hides the button" })}
            ${fLink("popup.buttonLink", "Button link", p.buttonLink)}
            <div class="span2">${fImage("popup.image", "Image (optional)", p.image, { wide: true })}</div>
            ${fSelect("popup.frequency", "How often", [["always", "Every time a page loads"], ["session", "Once per visit"], ["once", "Only once per visitor"]], p.frequency)}
            ${fNum("popup.delaySeconds", "Delay before showing (seconds)", p.delaySeconds, { step: 0.5 })}
          </div>
          <p class="muted small" style="margin-top:12px">Tip: when you change the title or message, visitors who closed the old popup will see the new one.</p>
        </div>
        <div class="card" style="position:sticky;top:90px">
          <h2 style="margin-bottom:12px">Preview</h2>
          <div id="pv"></div>
        </div>
      </div>
      ${saveBar()}`;
    const preview = () => {
      const v = readFields(view).popup;
      $("#pv", view).innerHTML = `
        <div class="popup-preview" style="${v.enabled ? "" : "opacity:.45"}">
          ${v.image ? `<div class="pp-img" style="background-image:url('${esc(imgSrc(v.image))}')"></div>` : ""}
          <div class="pp-body"><div class="pp-eye">${esc(v.eyebrow)}</div><h3>${esc(v.title)}</h3><p>${esc(v.text)}</p>${v.buttonText ? `<span class="pp-btn">${esc(v.buttonText)}</span>` : ""}</div>
        </div>${v.enabled ? "" : `<p class="muted small" style="margin-top:8px">The popup is turned off.</p>`}`;
    };
    view.addEventListener("input", preview);
    view.addEventListener("change", preview);
    $("[data-save]", view).onclick = () => saveSettings(view);
    preview();
  },
};

// ---------- Contact & social ----------
VIEWS.contact = {
  title: "Contact & social",
  render(view) {
    const s = D.settings;
    view.innerHTML = `
      <div class="card">
        <h2 style="margin-bottom:14px">WhatsApp & phone</h2>
        <div class="grid g2">
          ${fText("contact.whatsapp", "WhatsApp number", s.contact.whatsapp, { hint: "country code + number, digits only, e.g. 96170568469", inputmode: "tel" })}
          ${fText("contact.phoneDisplay", "Number as shown on the website", s.contact.phoneDisplay, { placeholder: "+961 70 568 469" })}
          ${fText("contact.email", "Email (optional)", s.contact.email, { type: "email" })}
          <div class="field"><span>Test</span><a class="btn btn-secondary" id="testWa" target="_blank" rel="noopener">Open WhatsApp chat &#8599;</a></div>
        </div>
        <p class="muted small" style="margin-top:10px">This number is used for every WhatsApp button on the site: the top bar, the side menu, the footer, "Contact Us" and the order confirmation.</p>
      </div>
      <div class="card">
        <h2 style="margin-bottom:14px">Social media</h2>
        <p class="card-sub">Paste the full link to each page. Leave a box empty to hide that icon.</p>
        <div class="grid">
          ${fText("social.facebook", "Facebook page link", s.social.facebook, { placeholder: "https://www.facebook.com/…" })}
          ${fText("social.instagram", "Instagram link", s.social.instagram, { placeholder: "https://www.instagram.com/…" })}
          ${fText("social.tiktok", "TikTok link", s.social.tiktok, { placeholder: "https://www.tiktok.com/@…" })}
        </div>
      </div>
      ${saveBar()}`;
    const upd = () => ($("#testWa", view).href = `https://wa.me/${$("[data-k='contact.whatsapp']", view).value.replace(/\D/g, "")}`);
    view.addEventListener("input", upd);
    upd();
    $("[data-save]", view).onclick = () => {
      const wa = $("[data-k='contact.whatsapp']", view);
      wa.value = wa.value.replace(/\D/g, "");
      for (const k of ["facebook", "instagram", "tiktok"]) {
        const el = $(`[data-k='social.${k}']`, view);
        if (el.value && !/^https?:\/\//i.test(el.value)) el.value = "https://" + el.value.trim();
      }
      saveSettings(view);
    };
  },
};

// ---------- Branding & footer ----------
VIEWS.branding = {
  title: "Branding & footer",
  render(view) {
    const s = D.settings;
    let cols = clone(s.footer.columns);
    const colsHtml = () => cols.map((col, ci) => `
      <div class="rrow" style="flex-direction:column;align-items:stretch">
        <div class="row"><input class="input-sm col" data-ci="${ci}" data-f="title" value="${esc(col.title)}" placeholder="Column title" style="max-width:240px;font-weight:600">
          <span class="spacer"></span><button class="btn btn-ghost btn-sm" data-delcol="${ci}" style="color:var(--danger)">Remove column</button></div>
        ${col.links.map((l, li) => `
          <div class="row" style="flex-wrap:nowrap">
            <input class="input-sm col" data-ci="${ci}" data-li="${li}" data-f="label" value="${esc(l.label)}" placeholder="Link text" style="max-width:220px">
            <input class="input-sm col" data-ci="${ci}" data-li="${li}" data-f="url" value="${esc(l.url)}" placeholder="Link" list="linkOptions">
            <button class="icon-btn danger" data-dellink="${ci}.${li}">&times;</button>
          </div>`).join("")}
        <div><button class="btn btn-secondary btn-sm" data-addlink="${ci}">+ Add link</button></div>
      </div>`).join("");
    view.innerHTML = `
      <div class="card" id="brandCard">
        <h2 style="margin-bottom:14px">Store identity</h2>
        <div class="grid g2">
          ${fText("storeName", "Store name", s.storeName, { hint: "browser tab title" })}
          ${fText("currency", "Currency label", s.currency, { placeholder: "USD" })}
          <div class="span2">${fImage("logo", "Logo", s.logo, { hint: "square image, shown round" })}</div>
        </div>
      </div>
      <div class="card">
        <h2 style="margin-bottom:14px">Side menu</h2>
        <div class="grid g2">
          ${fText("sidebar.hiringText", "Text under the menu", s.sidebar.hiringText, { placeholder: "We are hiring" })}
          ${fLink("sidebar.hiringLink", "Link", s.sidebar.hiringLink)}
        </div>
      </div>
      <div class="card">
        <h2 style="margin-bottom:14px">Footer</h2>
        <div class="grid g2">
          ${fArea("footer.about", "About text", s.footer.about, { rows: 3, cls: "span2" })}
          ${fText("footer.copyright", "Copyright line", s.footer.copyright, { cls: "span2" })}
        </div>
        <div class="field" style="margin-top:16px"><span>Link columns <span class="hint">· the "Shop" column is filled automatically from your quick-link categories</span></span>
          <div class="rows" id="cols">${colsHtml()}</div>
          <div><button class="btn btn-secondary btn-sm" id="addCol">+ Add column</button></div>
        </div>
      </div>
      ${saveBar()}`;
    const syncCols = () => $$(".col", view).forEach((el) => {
      const col = cols[+el.dataset.ci];
      if (el.dataset.li !== undefined) col.links[+el.dataset.li][el.dataset.f] = el.value;
      else col[el.dataset.f] = el.value;
    });
    const redraw = () => { $("#cols", view).innerHTML = colsHtml(); markDirty(); };
    view.onclick = async (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.id === "addCol") { syncCols(); cols.push({ title: "New column", links: [] }); redraw(); }
      else if (t.dataset.delcol) { syncCols(); cols.splice(+t.dataset.delcol, 1); redraw(); }
      else if (t.dataset.addlink) { syncCols(); cols[+t.dataset.addlink].links.push({ label: "", url: "" }); redraw(); }
      else if (t.dataset.dellink) { syncCols(); const [ci, li] = t.dataset.dellink.split(".").map(Number); cols[ci].links.splice(li, 1); redraw(); }
      else if (t.hasAttribute("data-save")) {
        syncCols();
        const vals = readFields(view);
        vals.logo = vals.logo || "images/logo.webp";
        vals.footer.columns = cols;
        const out = await run(() => api("/api/admin/settings", "PUT", vals), "Saved");
        D.settings = out.settings;
        cols = clone(D.settings.footer.columns);
        dirty = false;
        $(".savebar .dirty", view).hidden = true;
      }
    };
  },
};

// ---------- Info pages ----------
VIEWS.pages = {
  title: "Info pages",
  render(view) {
    let pages = clone(D.pages);
    const draw = () => {
      view.innerHTML = `
        <p class="muted" style="margin-bottom:14px">Pages like Shipping, FAQ or Terms. They open in a window on the website. Link to one with <code>#/page/its-address</code> (pick it from the link list in Branding & footer).</p>
        ${pages.map((p, i) => `
          <div class="card">
            <div class="grid g2">
              <label class="field"><span>Title</span><input class="input pg" data-i="${i}" data-f="title" value="${esc(p.title)}"></label>
              <label class="field"><span>Address <span class="hint">· #/page/…</span></span><input class="input pg" data-i="${i}" data-f="slug" value="${esc(p.slug)}" placeholder="auto from title"></label>
              <label class="field span2"><span>Content <span class="hint">· empty line = new paragraph</span></span><textarea class="pg" data-i="${i}" data-f="content" rows="6">${esc(p.content)}</textarea></label>
            </div>
            <div class="row" style="margin-top:10px"><span class="spacer"></span><button class="btn btn-ghost btn-sm" data-del="${i}" style="color:var(--danger)">Delete page</button></div>
          </div>`).join("")}
        <button class="btn btn-secondary" id="addPage">+ Add page</button>
        ${saveBar()}`;
    };
    const sync = () => $$(".pg", view).forEach((el) => (pages[+el.dataset.i][el.dataset.f] = el.value));
    view.onclick = async (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.id === "addPage") { sync(); pages.push({ title: "New page", slug: "", content: "" }); markDirty(); draw(); window.scrollTo({ top: document.body.scrollHeight }); }
      else if (t.dataset.del) { sync(); if (!(await confirmBox(`Delete the page <strong>${esc(pages[+t.dataset.del].title)}</strong>? Links to it will stop working.`))) return; pages.splice(+t.dataset.del, 1); markDirty(); draw(); }
      else if (t.hasAttribute("data-save")) {
        sync();
        const out = await run(() => api("/api/admin/pages", "PUT", { pages }), "Pages saved");
        D.pages = out.pages;
        pages = clone(D.pages);
        refreshLinkOptions();
        dirty = false;
        draw();
      }
    };
    draw();
  },
};

// ---------- Subscribers ----------
VIEWS.subscribers = {
  title: "Newsletter subscribers",
  render(view) {
    const list = [...D.subscribers].sort((a, b) => b.at.localeCompare(a.at));
    $("#headActions").innerHTML = list.length ? `<button class="btn btn-secondary" id="copyAll">Copy all emails</button><button class="btn btn-secondary" id="csv">Download CSV</button>` : "";
    view.innerHTML = `<div class="card">${list.length ? `<div class="table-wrap"><table class="t"><tr><th>Email</th><th>Signed up</th><th></th></tr>
      ${list.map((s) => `<tr><td>${esc(s.email)}</td><td>${fmtDate(s.at)}</td><td class="num"><button class="icon-btn danger" data-del="${esc(s.email)}" title="Remove">&times;</button></td></tr>`).join("")}</table></div>`
      : `<p class="empty">No subscribers yet. Visitors sign up in the "Join the hunt" box on the homepage.</p>`}</div>`;
    $("#copyAll")?.addEventListener("click", () => navigator.clipboard.writeText(list.map((s) => s.email).join(", ")).then(() => toast("Emails copied")));
    $("#csv")?.addEventListener("click", () => {
      const csv = "email,signed_up\n" + list.map((s) => `${s.email},${s.at}`).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = "subscribers.csv";
      a.click();
    });
    view.onclick = async (e) => {
      const b = e.target.closest("[data-del]");
      if (!b) return;
      await run(() => api(`/api/admin/subscribers/${encodeURIComponent(b.dataset.del)}`, "DELETE"), "Removed");
      D.subscribers = D.subscribers.filter((s) => s.email !== b.dataset.del);
      go("subscribers", null, true);
    };
  },
};

// ---------- Checkout ----------
VIEWS.checkout = {
  title: "Checkout & delivery",
  render(view) {
    const c = D.settings.checkout;
    view.innerHTML = `
      <div class="card">
        <h2 style="margin-bottom:14px">Delivery & payment</h2>
        <div class="grid g2">
          ${fNum("checkout.deliveryFee", "Delivery fee (USD)", c.deliveryFee)}
          ${fNum("checkout.freeDeliveryOver", "Free delivery for orders over (USD)", c.freeDeliveryOver, { hint: "0 = never free" })}
          ${fArea("checkout.note", "Note shown at checkout", c.note, { cls: "span2", rows: 2 })}
        </div>
        <p class="muted small" style="margin-top:12px">Orders are placed as cash on delivery. After ordering, customers can also send their order to your WhatsApp with one tap.</p>
      </div>
      ${saveBar()}`;
    $("[data-save]", view).onclick = () => saveSettings(view);
  },
};

// ---------- Admin account ----------
VIEWS.account = {
  title: "Admin account",
  render(view) {
    view.innerHTML = `
      <div class="card" style="max-width:520px">
        <h2 style="margin-bottom:14px">Sign-in details</h2>
        <form class="grid" id="accForm" autocomplete="off">
          <label class="field"><span>Username</span><input class="input" name="username" value="${esc(D.username)}" required autocomplete="username"></label>
          <label class="field"><span>New password <span class="hint">· at least 8 characters, leave empty to keep</span></span><input class="input" name="newPassword" type="password" autocomplete="new-password"></label>
          <label class="field"><span>Repeat new password</span><input class="input" name="confirm" type="password" autocomplete="new-password"></label>
          <label class="field"><span>Current password <span class="hint">· required to save</span></span><input class="input" name="currentPassword" type="password" required autocomplete="current-password"></label>
          <button class="btn btn-primary">Update sign-in details</button>
        </form>
        <p class="muted small" style="margin-top:12px">You're signed out automatically when you close or reload the admin page, and after 2 hours without activity. Changing these details signs out any other open admin sessions.</p>
      </div>`;
    $("#accForm", view).onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      if (f.newPassword && f.newPassword !== f.confirm) return toast("The new passwords don't match", true);
      const out = await run(() => api("/api/admin/account", "POST", f), "Sign-in details updated");
      D.username = out.username;
      e.target.reset();
      e.target.username.value = out.username;
    };
  },
};
