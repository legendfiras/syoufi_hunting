// ---------- Syoufi storefront: everything is rendered from /api/site (edited in /admin) ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};

const state = {
  site: null,
  products: [],
  byId: new Map(),
  cart: store.get("syoufi.cart", []),
  wishlist: store.get("syoufi.wishlist", []),
  view: "#/",
};

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const res = await fetch(path, { ...options, headers, body: options.body ? JSON.stringify(options.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong"), { status: res.status });
  return data;
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

// ---------- Formatting ----------
const money = (n) => `${Number(n).toFixed(2)} ${state.site?.settings.currency || "USD"}`;
const waLink = (text = "") => {
  const n = String(state.site?.settings.contact.whatsapp || "").replace(/\D/g, "");
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
function linkAttrs(url) {
  if (!url) return 'href="#"';
  if (url === "whatsapp") return `href="${esc(waLink())}" target="_blank" rel="noopener"`;
  if (url.startsWith("#")) return `href="${esc(url)}"`;
  if (/^(https?:|mailto:|tel:)/i.test(url)) return `href="${esc(url)}" target="_blank" rel="noopener"`;
  return `href="${esc(url)}"`;
}
const safeUrl = (u) => (/^(https?:|mailto:|tel:|#|\/|uploads\/|images\/)/i.test(u || "") ? u : "#");
const paragraphs = (text) => esc(text).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");

// ---------- Product helpers ----------
const variantOf = (p, vid) => p.variants.find((v) => v.id === vid) || p.variants[0] || null;
const priceOf = (p, v) => (v && v.price != null ? v.price : p.price);
const imageOf = (p, v) => (v && v.image) || p.image || "";

function mediaHtml(p, v, cls = "", loading = "lazy") {
  const img = imageOf(p, v);
  if (img) return `<img src="${esc(img)}" alt="${esc(p.name)}${v ? " – " + esc(v.name) : ""}" class="${cls}" loading="${loading}" decoding="async">`;
  const tint = v ? `style="--tint:${esc(v.color)}"` : "";
  return `<span class="ph ${v ? "ph-tint" : ""} ${cls}" ${tint}>${esc(p.name)}</span>`;
}

function productHref(id, vid) {
  return `#/product/${encodeURIComponent(id)}${vid ? `?v=${encodeURIComponent(vid)}` : ""}`;
}

function swatchesHtml(p, activeId, size = "sm") {
  if (p.variants.length < 2) return "";
  // Extra photos of the same item stay one product. The file numbers are not shown.
  if (p.variantLabel === "Photo") {
    if (size !== "lg") return "";
    return `<div class="photo-thumbs" role="radiogroup" aria-label="More photos">${p.variants
      .map((v, i) => `<button type="button" class="swatch ${v.id === activeId ? "active" : ""}" data-vid="${esc(v.id)}" role="radio" aria-checked="${v.id === activeId}" aria-label="Photo ${i + 1}">
        ${v.image ? `<img src="${esc(v.image)}" alt="">` : ""}</button>`)
      .join("")}</div>`;
  }
  return `<div class="swatches swatches-${size}" role="radiogroup" aria-label="${esc(p.variantLabel)}">${p.variants
    .map((v) => `<button type="button" class="swatch ${v.id === activeId ? "active" : ""} ${v.inStock ? "" : "oos"}" data-vid="${esc(v.id)}"
        style="--sw:${esc(v.color)}" title="${esc(v.name)}${v.inStock ? "" : " (out of stock)"}" aria-label="${esc(v.name)}" role="radio" aria-checked="${v.id === activeId}">
        ${size === "lg" && v.image ? `<img src="${esc(v.image)}" alt="">` : ""}</button>`)
    .join("")}</div>`;
}

function cardHtml(p) {
  const v = variantOf(p);
  const wished = state.wishlist.includes(p.id);
  const price = priceOf(p, v);
  return `
    <article class="product-card" data-pid="${esc(p.id)}" data-vid="${esc(v?.id || "")}">
      <a class="product-media" href="${productHref(p.id, v?.id)}">${mediaHtml(p, v)}
        ${p.compareAtPrice > price ? '<span class="badge badge-sale">SALE</span>' : ""}
        ${!p.inStock ? '<span class="badge badge-oos">OUT OF STOCK</span>' : ""}
      </a>
      <button class="wishlist-toggle ${wished ? "active" : ""}" data-wish="${esc(p.id)}" aria-label="Add to wishlist">${wished ? "&#9829;" : "&#9825;"}</button>
      <div class="product-info">
        <span class="product-brand">${esc(p.brand)}</span>
        <a class="product-title" href="${productHref(p.id, v?.id)}">${esc(p.name)}</a>
        ${swatchesHtml(p, v?.id)}
        <div class="product-bottom">
          <span class="product-price">${money(price)}${p.compareAtPrice > price ? ` <s>${money(p.compareAtPrice)}</s>` : ""}</span>
          <button class="add-btn" data-add="${esc(p.id)}" ${p.inStock ? "" : "disabled"}>ADD</button>
        </div>
      </div>
    </article>`;
}

// Swap a card's image and price in place when a color swatch is clicked.
function switchCardVariant(card, vid) {
  const p = state.byId.get(card.dataset.pid);
  const v = variantOf(p, vid);
  card.dataset.vid = v.id;
  const media = $(".product-media", card);
  media.querySelector("img, .ph")?.remove();
  media.insertAdjacentHTML("afterbegin", mediaHtml(p, v));
  const price = priceOf(p, v);
  $(".product-price", card).innerHTML = `${money(price)}${p.compareAtPrice > price ? ` <s>${money(p.compareAtPrice)}</s>` : ""}`;
  $$("a.product-media, a.product-title", card).forEach((a) => a.setAttribute("href", productHref(p.id, v.id)));
  $$(".swatch", card).forEach((s) => {
    s.classList.toggle("active", s.dataset.vid === v.id);
    s.setAttribute("aria-checked", s.dataset.vid === v.id);
  });
}

// ---------- Site chrome ----------
function renderChrome() {
  const s = state.site.settings;
  document.title = s.storeName;
  $$(".js-logo").forEach((img) => (img.src = s.logo || "images/logo.webp"));
  $$(".js-wa").forEach((a) => (a.href = waLink()));
  $$(".js-phone").forEach((el) => (el.textContent = s.contact.phoneDisplay));
  $$(".whatsapp-btn").forEach((a) => { a.title = s.contact.phoneDisplay; a.setAttribute("aria-label", `Chat on WhatsApp: ${s.contact.phoneDisplay}`); });

  const social = [["facebook", "Facebook"], ["instagram", "Instagram"], ["tiktok", "TikTok"]]
    .filter(([k]) => s.social[k])
    .map(([k, label]) => `<a href="${esc(s.social[k])}" target="_blank" rel="noopener" aria-label="${label}"><svg class="social-icon"><use href="#icon-${k}"/></svg></a>`)
    .join("");
  $$(".js-social").forEach((el) => (el.innerHTML = social));

  const ann = $("#announce");
  ann.hidden = !(s.announcement.enabled && s.announcement.text);
  ann.innerHTML = s.announcement.link ? `<a ${linkAttrs(s.announcement.link)}>${esc(s.announcement.text)}</a>` : esc(s.announcement.text);

  $("#heroImage").src = s.hero.image || "images/hero-banner.webp";
  $("#heroEyebrow").textContent = s.hero.eyebrow;
  $("#heroTitle").textContent = s.hero.title;
  const hb = $("#heroButton");
  hb.textContent = s.hero.buttonText;
  hb.hidden = !s.hero.buttonText;
  hb.href = safeUrl(s.hero.buttonLink || "#shop");

  $("#hiringText").textContent = s.sidebar.hiringText;
  $("#hiringLink").outerHTML = `<a ${linkAttrs(s.sidebar.hiringLink)} id="hiringLink"><p id="hiringText">${esc(s.sidebar.hiringText)}</p></a>`;

  $("#newsletter").hidden = !s.newsletter.enabled;
  $("#newsletterTitle").textContent = s.newsletter.title;
  $("#newsletterText").textContent = s.newsletter.text;

  const cats = state.site.categories;
  $("#categoryNav").innerHTML = cats.filter((c) => c.inSidebar).map((c) => `<a href="#/category/${esc(c.slug)}" data-slug="${esc(c.slug)}">${esc(c.name)}</a>`).join("");
  $("#chipStrip").innerHTML = cats.filter((c) => c.inSidebar).map((c) => `
    <a href="#/category/${esc(c.slug)}" class="cat-card">
      <span class="cat-card-media"><img src="${esc(categoryArt(c.slug))}" alt="" loading="lazy" decoding="async"></span>
      <span class="cat-card-name">${esc(c.name)}</span>
    </a>`).join("");

  $("#footerAbout").textContent = s.footer.about;
  $("#copyright").textContent = s.footer.copyright;
  $("#footerShop").innerHTML = `<h3>Shop</h3>` + cats.filter((c) => c.asChip).slice(0, 6).map((c) => `<a href="#/category/${esc(c.slug)}">${esc(c.name)}</a>`).join("");
  $$(".footer-col.js-col").forEach((el) => el.remove());
  $("#footerGrid").insertAdjacentHTML("beforeend", s.footer.columns.map((col) =>
    `<div class="footer-col js-col"><h3>${esc(col.title)}</h3>${col.links.map((l) => `<a ${linkAttrs(l.url)}>${esc(l.label)}</a>`).join("")}</div>`).join(""));
}

function sectionProducts(sec, all = false) {
  const active = state.products;
  let list;
  if (sec.source === "brand") list = active.filter((p) => p.brand.toLowerCase() === sec.value.toLowerCase());
  else if (sec.source === "category") list = active.filter((p) => p.categoryId === sec.value);
  else if (sec.source === "manual") list = sec.productIds.map((id) => state.byId.get(id)).filter(Boolean);
  else if (sec.source === "featured") list = active.filter((p) => p.featured);
  else list = [...active].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return all ? list : list.slice(0, sec.limit);
}

const phoneList = () => window.matchMedia("(max-width: 900px)").matches;
const pageSize = () => (phoneList() ? 6 : 12);

function renderHome() {
  if (!state.products.length) {
    $("#shop").innerHTML = `<p class="empty-state">New products are on the way. Message us on <a href="${esc(waLink())}" target="_blank" rel="noopener">WhatsApp</a> for what's in store today.</p>`;
    return;
  }
  $("#shop").innerHTML = state.site.sections.map((sec) => {
    const items = sectionProducts(sec);
    if (!items.length) return "";
    const shown = items.slice(0, pageSize());
    return `
      <section class="product-section">
        <div class="section-head">
          <h2>${esc(sec.title)}</h2>
          <a href="#/section/${esc(sec.id)}" class="more-link">more &rsaquo;</a>
        </div>
        <div class="product-grid">${shown.map(cardHtml).join("")}</div>
      </section>`;
  }).join("");
}

// ---------- Views (hash routing) ----------
function categoryArt(slug) {
  return `uploads/categories/${slug}.webp`;
}

function showList(title, items, bannerSrc) {
  $("#homeView").hidden = true;
  $("#listView").hidden = false;
  $("#productView").hidden = true;
  document.title = `${title} · ${state.site.settings.storeName}`;
  $("#listTitle").textContent = title;
  const banner = $("#listBanner");
  if (bannerSrc) {
    banner.hidden = false;
    banner.innerHTML = `<img src="${esc(bannerSrc)}" alt="">`;
  } else {
    banner.hidden = true;
    banner.innerHTML = "";
  }
  $("#listEmpty").textContent = bannerSrc ? "Products in this category are on the way." : "No products found.";
  state.listItems = items;
  renderList();
  window.scrollTo({ top: 0 });
}
function renderList() {
  const sort = $("#listSort").value;
  const items = [...(state.listItems || [])];
  if (sort === "price-asc") items.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") items.sort((a, b) => b.price - a.price);
  if (sort === "newest") items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sort === "featured") items.sort((a, b) => b.featured - a.featured);
  const size = pageSize();
  const paging = items.length > size;
  const pages = paging ? Math.ceil(items.length / size) : 1;
  const page = Math.min(Math.max(1, state.listPage || 1), pages);
  state.listPage = page;
  const shown = paging ? items.slice((page - 1) * size, page * size) : items;
  $("#listGrid").innerHTML = shown.map(cardHtml).join("");
  $("#listCount").textContent = paging
    ? `${items.length} products`
    : `${items.length} product${items.length === 1 ? "" : "s"}`;
  const pager = $("#listPager");
  if (!paging) {
    pager.hidden = true;
    pager.innerHTML = "";
  } else {
    pager.hidden = false;
    const nums = [];
    for (let i = 1; i <= pages; i++) {
      nums.push(`<button type="button" class="page-btn${i === page ? " active" : ""}" data-list-page="${i}" ${i === page ? 'aria-current="page"' : ""}>${i}</button>`);
    }
    pager.innerHTML = `
      <button type="button" class="page-btn" data-list-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Prev</button>
      ${nums.join("")}
      <button type="button" class="page-btn" data-list-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next</button>`;
  }
  $(".list-tools").hidden = items.length === 0;
  $("#listEmpty").hidden = items.length > 0;
}
function showHome(anchor) {
  $("#homeView").hidden = false;
  $("#listView").hidden = true;
  $("#productView").hidden = true;
  if (state.site) {
    document.title = state.site.settings.storeName;
    renderHome();
  }
  if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" });
}

function readHash() {
  const raw = decodeURIComponent(location.hash || "#/");
  const qAt = raw.indexOf("?");
  const path = qAt === -1 ? raw : raw.slice(0, qAt);
  const params = new URLSearchParams(qAt === -1 ? "" : raw.slice(qAt + 1));
  const [, kind, ...rest] = path.split("/");
  return { kind, arg: rest.join("/"), params, path };
}

function route() {
  const { kind, arg, params, path } = readHash();
  closeSidebar();
  state.listPage = Math.max(1, parseInt(params.get("p") || "1", 10) || 1);

  if (kind === "product") {
    const p = state.byId.get(arg);
    if (p) return showProduct(p, params.get("v"));
  }
  if (kind === "page") {
    const pg = state.site.pages.find((x) => x.slug === arg);
    if (pg) return openPage(pg);
  }
  closeOverlays(false);
  state.view = path.startsWith("#/") ? path : "#/";
  $$("#categoryNav a").forEach((a) => a.classList.toggle("active", kind === "category" && a.dataset.slug === arg));

  if (kind === "category") {
    const c = state.site.categories.find((x) => x.slug === arg);
    if (c) return showList(c.name, state.products.filter((p) => p.categoryId === c.id), categoryArt(c.slug));
  }
  if (kind === "section") {
    const sec = state.site.sections.find((x) => x.id === arg);
    if (sec) return showList(sec.title, sectionProducts(sec, true));
  }
  if (kind === "brand") return showList(arg, state.products.filter((p) => p.brand.toLowerCase() === arg.toLowerCase()));
  if (kind === "search") {
    const q = arg.toLowerCase().trim();
    const cats = new Map(state.site.categories.map((c) => [c.id, c.name.toLowerCase()]));
    const words = q.split(/\s+/).filter(Boolean);
    const hits = state.products.filter((p) => {
      const hay = `${p.name} ${p.brand} ${cats.get(p.categoryId) || ""} ${p.description} ${p.variants.map((v) => v.name).join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    $("#searchInput").value = arg;
    return showList(`Search: "${arg}"`, hits);
  }
  showHome(path.startsWith("#/") ? null : path.slice(1));
}

// ---------- Overlays ----------
function openOverlay(el) {
  el.hidden = false;
  document.body.classList.add("no-scroll");
}
function closeOverlays(restoreHash = true) {
  const wasOpen = $$(".overlay").some((o) => !o.hidden);
  $$(".overlay").forEach((o) => (o.hidden = true));
  if (!$("#drawer").classList.contains("open")) document.body.classList.remove("no-scroll");
  if (restoreHash && wasOpen) history.replaceState(null, "", state.view === "#/" ? location.pathname : state.view);
}

function openPage(pg) {
  $("#pageTitle").textContent = pg.title;
  $("#pageContent").innerHTML = paragraphs(pg.content);
  openOverlay($("#pageModal"));
}

// ---------- Product details ----------
function showProduct(p, vid) {
  closeOverlays(false);
  const v = variantOf(p, vid);
  const sel = { pid: p.id, vid: v?.id || null, size: null, qty: 1 };
  state.sel = sel;
  const cat = state.site.categories.find((c) => c.id === p.categoryId);
  const back = $("#productBack");
  if (cat) {
    back.href = `#/category/${encodeURIComponent(cat.slug)}`;
    back.textContent = `‹ ${cat.name}`;
  } else {
    back.href = "#/";
    back.textContent = "‹ Home";
  }
  $("#homeView").hidden = true;
  $("#listView").hidden = true;
  $("#productView").hidden = false;
  document.title = `${p.name} · ${state.site.settings.storeName}`;
  $("#productBody").innerHTML = `
    <div class="pd">
      <div class="pd-media" id="pdMedia">${mediaHtml(p, v, "", "eager")}</div>
      <div class="pd-info">
        <a class="pd-brand" href="#/brand/${encodeURIComponent(p.brand)}">${esc(p.brand)}</a>
        <h2 class="pd-title">${esc(p.name)}</h2>
        <div class="pd-price" id="pdPrice"></div>
        ${p.variants.length > 1 && p.variantLabel !== "Photo" ? `
          <div class="pd-option">
            <div class="pd-label">${esc(p.variantLabel)}: <strong id="pdVariantName">${esc(v.name)}</strong></div>
            ${swatchesHtml(p, v.id, "lg")}
          </div>` : ""}
        ${p.variants.length > 1 && p.variantLabel === "Photo" ? `<div class="pd-option">${swatchesHtml(p, v.id, "lg")}</div>` : ""}
        ${p.sizes.length ? `
          <div class="pd-option">
            <div class="pd-label">Size: <strong id="pdSizeName">Select a size</strong></div>
            <div class="sizes">${p.sizes.map((s) => `<button type="button" class="size-btn" data-size="${esc(s.name)}" ${s.available ? "" : "disabled"}>${esc(s.name)}</button>`).join("")}</div>
          </div>` : ""}
        <div class="pd-actions">
          <div class="qty">
            <button type="button" data-qty="-1" aria-label="Decrease quantity">&minus;</button>
            <span id="pdQty">1</span>
            <button type="button" data-qty="1" aria-label="Increase quantity">+</button>
          </div>
          <button class="btn btn-primary" id="pdAdd">ADD TO CART</button>
          <button class="icon-btn pd-wish ${state.wishlist.includes(p.id) ? "active" : ""}" data-wish="${esc(p.id)}" aria-label="Add to wishlist">${state.wishlist.includes(p.id) ? "&#9829;" : "&#9825;"}</button>
        </div>
        <p class="pd-stock" id="pdStock"></p>
        ${p.description ? `<div class="pd-desc">${paragraphs(p.description)}</div>` : ""}
        ${p.details.length ? `<table class="pd-details">${p.details.map((d) => `<tr><th>${esc(d.label)}</th><td>${esc(d.value)}</td></tr>`).join("")}</table>` : ""}
        ${cat ? `<p class="pd-cat">Category: <a href="#/category/${esc(cat.slug)}">${esc(cat.name)}</a></p>` : ""}
      </div>
    </div>`;
  updateProductPanel();
  window.scrollTo({ top: 0 });
}

function updateProductPanel() {
  const sel = state.sel;
  const p = state.byId.get(sel.pid);
  const v = variantOf(p, sel.vid);
  const price = priceOf(p, v);
  $("#pdPrice").innerHTML = `${money(price)}${p.compareAtPrice > price ? ` <s>${money(p.compareAtPrice)}</s>` : ""}`;
  if (v && $("#pdVariantName")) $("#pdVariantName").textContent = v.name;
  $("#pdQty").textContent = sel.qty;
  const available = p.inStock && (!v || v.inStock);
  $("#pdStock").textContent = available ? "" : v && !v.inStock ? `${v.name} is out of stock. Try another ${p.variantLabel.toLowerCase()}.` : "Out of stock";
  $("#pdAdd").disabled = !available;
}

function switchProductVariant(vid) {
  const p = state.byId.get(state.sel.pid);
  const v = variantOf(p, vid);
  state.sel.vid = v.id;
  const next = productHref(p.id, v.id);
  if (location.hash !== next) history.replaceState(null, "", next);
  $("#pdMedia").innerHTML = mediaHtml(p, v);
  $$("#productBody .swatch").forEach((s) => {
    s.classList.toggle("active", s.dataset.vid === v.id);
    s.setAttribute("aria-checked", s.dataset.vid === v.id);
  });
  updateProductPanel();
}

function addFromPanel() {
  const { pid, vid, size, qty } = state.sel;
  const p = state.byId.get(pid);
  if (p.sizes.length && !size) {
    $(".sizes").classList.add("shake");
    setTimeout(() => $(".sizes")?.classList.remove("shake"), 500);
    toast("Please choose a size");
    return;
  }
  addToCart({ productId: pid, variantId: vid, size, qty });
  openDrawer("cart");
}

// ---------- Cart & wishlist ----------
const lineKey = (l) => [l.productId, l.variantId, l.size].join("|");
function saveCart() {
  store.set("syoufi.cart", state.cart);
  const count = state.cart.reduce((n, l) => n + l.qty, 0);
  $("#cartCount").textContent = count;
}
function addToCart(line) {
  const existing = state.cart.find((l) => lineKey(l) === lineKey(line));
  if (existing) existing.qty = Math.min(99, existing.qty + line.qty);
  else state.cart.push(line);
  saveCart();
}
function pruneCart() {
  state.cart = state.cart.filter((l) => state.byId.has(l.productId)).map(({ redeem, ...l }) => l);
  saveCart();
}
function toggleWish(id) {
  const i = state.wishlist.indexOf(id);
  if (i >= 0) state.wishlist.splice(i, 1);
  else state.wishlist.push(id);
  store.set("syoufi.wishlist", state.wishlist);
  const on = i < 0;
  $$(`[data-wish="${CSS.escape(id)}"]`).forEach((b) => {
    b.classList.toggle("active", on);
    b.innerHTML = on ? "&#9829;" : "&#9825;";
  });
  renderWishCount();
  if (drawerMode === "wishlist") renderDrawer();
}
function renderWishCount() {
  state.wishlist = state.wishlist.filter((id) => !state.byId.size || state.byId.has(id));
  $("#wishCount").textContent = state.wishlist.length;
  $("#wishCount").hidden = !state.wishlist.length;
}

// ---------- Drawer ----------
let drawerMode = null;
function openDrawer(mode) {
  drawerMode = mode;
  renderDrawer();
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#drawerBackdrop").hidden = false;
  document.body.classList.add("no-scroll");
}
function closeDrawer() {
  drawerMode = null;
  $("#drawer").classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#drawerBackdrop").hidden = true;
  if ($$(".overlay").every((o) => o.hidden)) document.body.classList.remove("no-scroll");
}

function renderDrawer() {
  const titles = { cart: "Your cart", wishlist: "Wishlist", checkout: "Checkout", done: "Order placed" };
  $("#drawerTitle").textContent = titles[drawerMode] || "";
  const body = $("#drawerBody");
  if (drawerMode === "cart") renderCart(body);
  if (drawerMode === "wishlist") renderWishlist(body);
  if (drawerMode === "checkout") renderCheckout(body);
}

function lineHtml(l, i) {
  const p = state.byId.get(l.productId);
  const v = p.variants.find((x) => x.id === l.variantId) || null;
  const price = priceOf(p, v);
  const meta = [v && p.variantLabel !== "Photo" && `${p.variantLabel}: ${v.name}`, l.size && `Size: ${l.size}`].filter(Boolean).join(" · ");
  return `
    <div class="line">
      <a class="line-media" href="#/product/${esc(p.id)}">${mediaHtml(p, v)}</a>
      <div class="line-info">
        <span class="line-name">${esc(p.name)}</span>
        ${meta ? `<span class="line-meta">${esc(meta)}</span>` : ""}
        <div class="line-bottom">
          <div class="qty qty-sm">
            <button type="button" data-line-qty="${i}" data-d="-1" aria-label="Decrease">&minus;</button>
            <span>${l.qty}</span>
            <button type="button" data-line-qty="${i}" data-d="1" aria-label="Increase">+</button>
          </div>
          <span class="line-price">${money(price * l.qty)}</span>
        </div>
      </div>
      <button class="line-remove" data-line-remove="${i}" aria-label="Remove">&times;</button>
    </div>`;
}

async function renderCart(body) {
  if (!state.cart.length) {
    body.innerHTML = `<div class="drawer-empty"><p>Your cart is empty.</p><button class="btn btn-primary" data-close-drawer>CONTINUE SHOPPING</button></div>`;
    return;
  }
  body.innerHTML = `
    <div class="lines">${state.cart.map(lineHtml).join("")}</div>
    <div class="totals" id="totals"><p class="muted">Calculating…</p></div>
    <button class="btn btn-primary btn-block" id="toCheckout">CHECKOUT</button>`;
  try {
    const q = await api("/api/orders/quote", { method: "POST", body: { items: state.cart } });
    $("#totals").innerHTML = totalsHtml(q);
  } catch (e) {
    $("#totals").innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
  }
}

function totalsHtml(q) {
  const s = state.site.settings;
  const freeMsg = s.checkout.freeDeliveryOver && q.subtotal < s.checkout.freeDeliveryOver && q.deliveryFee > 0
    ? `<p class="muted small">Add ${money(s.checkout.freeDeliveryOver - q.subtotal)} more for free delivery.</p>` : "";
  return `
    <div class="total-row"><span>Subtotal</span><span>${money(q.subtotal)}</span></div>
    <div class="total-row"><span>Delivery</span><span>${q.deliveryFee ? money(q.deliveryFee) : "Free"}</span></div>
    <div class="total-row total-grand"><span>Total</span><span>${money(q.total)}</span></div>
    ${freeMsg}`;
}

function renderCheckout(body) {
  const s = state.site.settings;
  body.innerHTML = `
    <form class="form" id="checkoutForm">
      <label>Full name<input name="name" required autocomplete="name"></label>
      <label>Phone (WhatsApp)<input name="phone" required autocomplete="tel" inputmode="tel"></label>
      <label>City / Area<input name="city" autocomplete="address-level2"></label>
      <label>Delivery address<textarea name="address" required rows="2" autocomplete="street-address"></textarea></label>
      <label>Notes (optional)<textarea name="notes" rows="2"></textarea></label>
      <div class="totals" id="totals"><p class="muted">Calculating…</p></div>
      ${s.checkout.note ? `<p class="muted small">${esc(s.checkout.note)}</p>` : ""}
      <p class="form-error" id="checkoutError" hidden></p>
      <button class="btn btn-primary btn-block" type="submit">PLACE ORDER</button>
      <button class="btn btn-ghost btn-block" type="button" data-drawer="cart">&lsaquo; Back to cart</button>
    </form>`;
  api("/api/orders/quote", { method: "POST", body: { items: state.cart } })
    .then((q) => ($("#totals").innerHTML = totalsHtml(q)))
    .catch((e) => ($("#totals").innerHTML = `<p class="form-error">${esc(e.message)}</p>`));
}

async function placeOrder(form) {
  const err = $("#checkoutError");
  err.hidden = true;
  const btn = form.querySelector("[type=submit]");
  btn.disabled = true;
  try {
    const customer = Object.fromEntries(new FormData(form));
    const { order } = await api("/api/orders", { method: "POST", body: { items: state.cart, customer } });
    state.cart = [];
    saveCart();
    drawerMode = "done";
    $("#drawerTitle").textContent = "Order placed";
    const summary = [`New order ${order.number}`, ...order.items.map((i) => `- ${i.qty} x ${i.name}${i.variantName ? ` (${i.variantName})` : ""}${i.size ? ` size ${i.size}` : ""}`),
      `Total: ${money(order.total)}`, `Name: ${order.customer.name}`, `Phone: ${order.customer.phone}`, `Address: ${order.customer.city ? order.customer.city + ", " : ""}${order.customer.address}`].join("\n");
    $("#drawerBody").innerHTML = `
      <div class="order-done">
        <div class="done-check">&#10003;</div>
        <h3>Thank you, ${esc(order.customer.name.split(" ")[0])}!</h3>
        <p>Your order <strong>${esc(order.number)}</strong> has been received. We'll contact you to confirm delivery.</p>
        <p class="done-total">Total: <strong>${money(order.total)}</strong></p>
        <a class="btn btn-wa btn-block" href="${esc(waLink(summary))}" target="_blank" rel="noopener"><svg class="wa-icon"><use href="#icon-whatsapp"/></svg> SEND ORDER ON WHATSAPP</a>
        <button class="btn btn-ghost btn-block" data-close-drawer>CONTINUE SHOPPING</button>
      </div>`;
  } catch (e) {
    err.textContent = e.message;
    err.hidden = false;
    btn.disabled = false;
  }
}

function renderWishlist(body) {
  const items = state.wishlist.map((id) => state.byId.get(id)).filter(Boolean);
  if (!items.length) {
    body.innerHTML = `<div class="drawer-empty"><p>No saved items yet. Tap &#9825; on any product to save it.</p></div>`;
    return;
  }
  body.innerHTML = `<div class="lines">${items.map((p) => `
    <div class="line">
      <a class="line-media" href="#/product/${esc(p.id)}">${mediaHtml(p, variantOf(p))}</a>
      <div class="line-info">
        <span class="line-brand">${esc(p.brand)}</span>
        <a class="line-name" href="#/product/${esc(p.id)}">${esc(p.name)}</a>
        <span class="line-price">${money(p.price)}</span>
      </div>
      <button class="line-remove" data-wish="${esc(p.id)}" aria-label="Remove">&times;</button>
    </div>`).join("")}</div>`;
}

// ---------- Promo popup ----------
function maybeShowPopup() {
  const p = state.site.settings.popup;
  if (!p.enabled) return;
  // Keyed by content so a new campaign shows again even to visitors who closed the old one.
  const key = `syoufi.popup:${p.title}|${p.text}`;
  try {
    if (p.frequency === "session" && sessionStorage.getItem(key)) return;
    if (p.frequency === "once" && localStorage.getItem(key)) return;
  } catch {}
  $("#promoEyebrow").textContent = p.eyebrow;
  $("#promoTitle").textContent = p.title;
  $("#promoText").textContent = p.text;
  const btn = $("#promoButton");
  btn.textContent = p.buttonText;
  btn.hidden = !p.buttonText;
  btn.setAttribute("href", safeUrl(p.buttonLink || "#shop"));
  const img = $("#promoImage");
  img.hidden = !p.image;
  if (p.image) img.src = p.image;
  setTimeout(() => {
    $("#promoModal").classList.remove("hidden");
    try {
      if (p.frequency === "session") sessionStorage.setItem(key, "1");
      if (p.frequency === "once") localStorage.setItem(key, "1");
    } catch {}
  }, (p.delaySeconds || 0) * 1000);
}

// ---------- Mobile sidebar ----------
function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#sidebarBackdrop").classList.remove("open");
}

// ---------- Events ----------
document.addEventListener("click", (e) => {
  const t = e.target;
  const swatch = t.closest(".swatch");
  if (swatch) {
    e.preventDefault();
    const card = swatch.closest(".product-card");
    if (card) switchCardVariant(card, swatch.dataset.vid);
    else switchProductVariant(swatch.dataset.vid);
    return;
  }
  const pageBtn = t.closest("[data-list-page]");
  if (pageBtn) {
    if (pageBtn.disabled) return;
    const n = Number(pageBtn.dataset.listPage);
    const path = (location.hash || "#/").split("?")[0];
    location.hash = n > 1 ? `${path}?p=${n}` : path;
    return;
  }
  const wish = t.closest("[data-wish]");
  if (wish) { e.preventDefault(); toggleWish(wish.dataset.wish); return; }

  const add = t.closest("[data-add]");
  if (add) {
    const p = state.byId.get(add.dataset.add);
    const card = add.closest(".product-card");
    if (p.sizes.length) { location.hash = productHref(p.id, card?.dataset.vid); return; }
    addToCart({ productId: p.id, variantId: card?.dataset.vid || null, size: null, qty: 1 });
    add.textContent = "ADDED";
    add.classList.add("added");
    setTimeout(() => { add.textContent = "ADD"; add.classList.remove("added"); }, 1200);
    return;
  }

  if (t.closest(".size-btn")) {
    const b = t.closest(".size-btn");
    state.sel.size = b.dataset.size;
    $$(".size-btn").forEach((x) => x.classList.toggle("active", x === b));
    $("#pdSizeName").textContent = b.dataset.size;
    return;
  }
  if (t.closest("[data-qty]")) {
    state.sel.qty = Math.min(99, Math.max(1, state.sel.qty + Number(t.closest("[data-qty]").dataset.qty)));
    updateProductPanel();
    return;
  }
  if (t.closest("#pdAdd")) return addFromPanel();

  if (t.closest("[data-close-overlay]") || t.classList.contains("overlay")) return closeOverlays();
  if (t.closest("[data-close-promo]") || t.id === "promoModal") { $("#promoModal").classList.add("hidden"); return; }

  if (t.closest("#cartBtn")) return openDrawer("cart");
  if (t.closest("#wishlistBtn")) return openDrawer("wishlist");
  if (t.closest("#drawerClose") || t.closest("[data-close-drawer]") || t.id === "drawerBackdrop") return closeDrawer();
  if (t.closest("[data-drawer]")) return openDrawer(t.closest("[data-drawer]").dataset.drawer);
  if (t.closest("#toCheckout")) return openDrawer("checkout");
  const lq = t.closest("[data-line-qty]");
  if (lq) {
    const l = state.cart[lq.dataset.lineQty];
    l.qty = Math.min(99, Math.max(1, l.qty + Number(lq.dataset.d)));
    saveCart();
    return renderDrawer();
  }
  const lr = t.closest("[data-line-remove]");
  if (lr) { state.cart.splice(Number(lr.dataset.lineRemove), 1); saveCart(); return renderDrawer(); }

  // Links inside the drawer close it (except in-drawer actions).
  if (t.closest(".drawer a[href^='#/']")) closeDrawer();
});

document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.id === "checkoutForm") { e.preventDefault(); placeOrder(f); }
  if (f.id === "searchForm" || f.id === "sidebarSearch") {
    e.preventDefault();
    const q = f.querySelector("input").value.trim();
    if (q) location.hash = `#/search/${encodeURIComponent(q)}`;
  }
  if (f.id === "newsletterForm") {
    e.preventDefault();
    const input = f.querySelector("input");
    api("/api/subscribe", { method: "POST", body: { email: input.value } })
      .then(() => { toast("Thanks for subscribing!"); f.reset(); })
      .catch((err) => toast(err.message));
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("#promoModal").classList.contains("hidden")) $("#promoModal").classList.add("hidden");
  else if ($$(".overlay").some((o) => !o.hidden)) closeOverlays();
  else if (drawerMode) closeDrawer();
});

$("#menuToggle").addEventListener("click", () => {
  $("#sidebar").classList.toggle("open");
  $("#sidebarBackdrop").classList.toggle("open");
});
$("#sidebarBackdrop").addEventListener("click", closeSidebar);
$("#listSort").addEventListener("change", () => {
  const path = (location.hash || "#/").split("?")[0];
  if ((location.hash || "").includes("?")) location.hash = path;
  else renderList();
});
let layoutTimer;
window.addEventListener("resize", () => {
  clearTimeout(layoutTimer);
  layoutTimer = setTimeout(() => {
    if (!$("#listView").hidden) renderList();
    if (!$("#homeView").hidden && state.site) renderHome();
  }, 150);
});
window.addEventListener("hashchange", route);

// ---------- Boot ----------
async function boot() {
  try {
    state.site = await api("/api/site");
  } catch {
    $("#shop").innerHTML = `<p class="empty-state">The store is temporarily unavailable. Please try again shortly.</p>`;
    return;
  }
  state.products = state.site.products;
  state.byId = new Map(state.products.map((p) => [p.id, p]));
  pruneCart();
  renderWishCount();
  renderChrome();
  renderHome();
  route();
  maybeShowPopup();
}
boot();
