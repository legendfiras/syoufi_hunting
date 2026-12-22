// Syoufi Hunting Store API on Cloudflare Workers.
// Static pages come from /public (assets binding); this Worker handles /api/* and /uploads/*.
// Storage: D1 (env.DB) for data, R2 (env.UPLOADS) for images.

const ADMIN_IDLE_MS = 2 * 60 * 60 * 1000; // admin sessions expire after 2h without activity
const ADMIN_MAX_MS = 12 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000; // Workers' maximum

// ---------- Helpers ----------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const uid = (n = 8) => hex(crypto.getRandomValues(new Uint8Array(n)));
const now = () => new Date().toISOString();
const round2 = (n) => Math.round(n * 100) / 100;
const str = (v, max = 5000) => String(v ?? "").trim().slice(0, max);
const num = (v, def = 0) => { const n = Number(v); return Number.isFinite(n) ? n : def; };
const optNum = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const bool = (v) => v === true || v === "true" || v === 1;
const slugify = (s) => String(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || uid(3);
const isEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

async function sha256(text) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}
async function hashPassword(password, salt = uid(16)) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITERATIONS }, key, 256);
  return { salt, hash: hex(bits) };
}
async function checkPassword(password, salt, hash) {
  const test = (await hashPassword(password, salt)).hash;
  if (test.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < test.length; i++) diff |= test.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

async function readBody(req) {
  const text = await req.text();
  if (!text) return {};
  if (text.length > 15 * 1024 * 1024) fail(413, "Upload too large");
  try { return JSON.parse(text); } catch { fail(400, "Invalid JSON"); }
}
const bearer = (req) => {
  const h = req.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
};
const clientIp = (req) => req.headers.get("CF-Connecting-IP") || "unknown";

// ---------- Storage ----------
class Store {
  constructor(db) { this.db = db; }

  async kv(key, fallback = null) {
    const row = await this.db.prepare("SELECT value FROM kv WHERE key = ?").bind(key).first();
    return row ? JSON.parse(row.value) : fallback;
  }
  setKvStmt(key, value) {
    return this.db.prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, JSON.stringify(value));
  }
  setKv(key, value) { return this.setKvStmt(key, value).run(); }

  async products({ activeOnly = false } = {}) {
    const { results } = await this.db.prepare(`SELECT data FROM products ${activeOnly ? "WHERE active = 1" : ""} ORDER BY created_at DESC`).all();
    return results.map((r) => JSON.parse(r.data));
  }
  async product(id) {
    const row = await this.db.prepare("SELECT data FROM products WHERE id = ?").bind(id).first();
    return row ? JSON.parse(row.data) : null;
  }
  saveProduct(p) {
    return this.db.prepare("INSERT INTO products (id, active, created_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET active = excluded.active, data = excluded.data")
      .bind(p.id, p.active ? 1 : 0, p.createdAt, JSON.stringify(p)).run();
  }

  async customers() {
    const { results } = await this.db.prepare("SELECT * FROM customers ORDER BY created_at DESC").all();
    return results.map(rowToCustomer);
  }
  async customer(id) {
    const row = await this.db.prepare("SELECT * FROM customers WHERE id = ?").bind(id).first();
    return row ? rowToCustomer(row) : null;
  }
  async orders(where = "", ...args) {
    const { results } = await this.db.prepare(`SELECT data FROM orders ${where} ORDER BY created_at DESC`).bind(...args).all();
    return results.map((r) => JSON.parse(r.data));
  }
  async order(id) {
    const row = await this.db.prepare("SELECT data FROM orders WHERE id = ?").bind(id).first();
    return row ? JSON.parse(row.data) : null;
  }
  saveOrderStmt(o) {
    return this.db.prepare("INSERT INTO orders (id, number, customer_id, status, created_at, data) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status = excluded.status, data = excluded.data")
      .bind(o.id, o.number, o.customerId, o.status, o.createdAt, JSON.stringify(o));
  }

  // Ledger entry + balance change in one batch. Balance never goes below zero.
  pointsStmts(customerId, delta, reason, orderId = null) {
    return [
      this.db.prepare("UPDATE customers SET points = MAX(0, points + ?) WHERE id = ?").bind(delta, customerId),
      this.db.prepare("INSERT INTO points_ledger (id, customer_id, delta, reason, order_id, at) VALUES (?, ?, ?, ?, ?, ?)").bind(uid(), customerId, delta, reason, orderId, now()),
    ];
  }
}
const rowToCustomer = (r) => ({
  id: r.id, email: r.email, name: r.name, phone: r.phone, salt: r.salt, hash: r.hash,
  points: r.points, blocked: !!r.blocked, createdAt: r.created_at,
});
const publicCustomer = (c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, points: c.points, createdAt: c.createdAt });
const ledgerRow = (l) => ({ id: l.id, customerId: l.customer_id, delta: l.delta, reason: l.reason, orderId: l.order_id, at: l.at });

// ---------- Sessions & rate limiting ----------
async function createSession(s, kind, subject, ttlMs) {
  const token = uid(32);
  await s.db.batch([
    s.db.prepare("DELETE FROM sessions WHERE expires < ?").bind(now()),
    s.db.prepare("INSERT INTO sessions (token_hash, kind, subject, expires, last_seen) VALUES (?, ?, ?, ?, ?)")
      .bind(await sha256(token), kind, subject, new Date(Date.now() + ttlMs).toISOString(), now()),
  ]);
  return token;
}
async function endSession(s, token) {
  if (token) await s.db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
}

async function requireAdmin(s, req) {
  const token = bearer(req);
  if (!token) fail(401, "Please sign in again");
  const h = await sha256(token);
  const row = await s.db.prepare("SELECT * FROM sessions WHERE token_hash = ? AND kind = 'admin'").bind(h).first();
  if (!row || new Date(row.expires) < new Date() || Date.now() - new Date(row.last_seen).getTime() > ADMIN_IDLE_MS) {
    if (row) await s.db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(h).run();
    fail(401, "Please sign in again");
  }
  await s.db.prepare("UPDATE sessions SET last_seen = ? WHERE token_hash = ?").bind(now(), h).run();
}

async function checkRateLimit(s, ip) {
  const a = await s.db.prepare("SELECT count, until FROM login_attempts WHERE ip = ?").bind(ip).first();
  if (a && a.count >= 5 && new Date(a.until) > new Date()) fail(429, "Too many failed attempts. Try again in 10 minutes.");
}
async function noteFailedLogin(s, ip) {
  const until = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await s.db.prepare(`INSERT INTO login_attempts (ip, count, until) VALUES (?, 1, ?)
    ON CONFLICT(ip) DO UPDATE SET count = CASE WHEN until < ? THEN 1 ELSE count + 1 END, until = excluded.until`).bind(ip, until, now()).run();
}
const clearAttempts = (s, ip) => s.db.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();

// The first admin is created from the ADMIN_USER var and ADMIN_PASSWORD secret.
async function getAdmin(s, env) {
  let admin = await s.kv("admin");
  if (!admin && env.ADMIN_PASSWORD) {
    admin = { username: env.ADMIN_USER || "admin", ...(await hashPassword(env.ADMIN_PASSWORD)) };
    await s.setKv("admin", admin);
  }
  return admin;
}

// ---------- Products ----------
function cleanProduct(input, existing = {}) {
  const redeem = optNum(input.redeemPoints);
  return {
    id: existing.id || uid(),
    name: str(input.name, 200) || "Untitled product",
    brand: str(input.brand, 100),
    categoryId: str(input.categoryId, 40),
    price: Math.max(0, round2(num(input.price))),
    compareAtPrice: optNum(input.compareAtPrice),
    description: str(input.description, 10000),
    image: str(input.image, 500),
    details: (Array.isArray(input.details) ? input.details : [])
      .map((d) => ({ label: str(d.label, 100), value: str(d.value, 500) }))
      .filter((d) => d.label || d.value),
    sizes: (Array.isArray(input.sizes) ? input.sizes : [])
      .map((x) => ({ name: str(x.name, 30), available: x.available !== false }))
      .filter((x) => x.name),
    variantLabel: str(input.variantLabel, 30) || "Color",
    variants: (Array.isArray(input.variants) ? input.variants : [])
      .map((v) => ({
        id: str(v.id, 40) || uid(),
        name: str(v.name, 80),
        color: /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : "#8b8b7a",
        image: str(v.image, 500),
        price: optNum(v.price),
        inStock: v.inStock !== false,
      }))
      .filter((v) => v.name),
    inStock: input.inStock !== false,
    active: input.active !== false,
    featured: bool(input.featured),
    pointsPerDollar: optNum(input.pointsPerDollar),
    redeemPoints: redeem && redeem > 0 ? Math.round(redeem) : null,
    createdAt: existing.createdAt || now(),
    updatedAt: now(),
  };
}

// ---------- Orders ----------
async function buildOrder(s, body, customer) {
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
  if (!items.length) fail(400, "Your cart is empty");
  const settings = await s.kv("settings");
  const pointsOn = settings.points.enabled;
  const defRate = settings.points.defaultPointsPerDollar ?? 0;
  const products = new Map((await s.products({ activeOnly: true })).map((p) => [p.id, p]));
  let subtotal = 0, pointsEarned = 0, pointsRedeemed = 0;
  const lines = items.map((it) => {
    const p = products.get(it.productId);
    if (!p) fail(400, "A product in your cart is no longer available");
    if (!p.inStock) fail(400, `${p.name} is out of stock`);
    const v = p.variants.length ? p.variants.find((x) => x.id === it.variantId) : null;
    if (p.variants.length && !v) fail(400, `Please choose a ${p.variantLabel.toLowerCase()} for ${p.name}`);
    if (v && !v.inStock) fail(400, `${p.name} (${v.name}) is out of stock`);
    let size = null;
    if (p.sizes.length) {
      const sz = p.sizes.find((x) => x.name === it.size);
      if (!sz) fail(400, `Please choose a size for ${p.name}`);
      if (!sz.available) fail(400, `${p.name} size ${sz.name} is not available`);
      size = sz.name;
    }
    const qty = Math.min(99, Math.max(1, Math.floor(num(it.qty, 1))));
    const unitPrice = v?.price ?? p.price;
    const redeem = pointsOn && bool(it.redeem) && p.redeemPoints > 0;
    if (redeem && !customer) fail(401, "Sign in to redeem points");
    const line = {
      productId: p.id, variantId: v?.id || null, variantName: v?.name || null, size,
      name: p.name, brand: p.brand, image: v?.image || p.image,
      qty, unitPrice, redeem, pointsCost: redeem ? p.redeemPoints * qty : 0,
      lineTotal: redeem ? 0 : round2(unitPrice * qty),
      pointsEarned: !redeem && pointsOn && customer ? Math.floor(unitPrice * qty * (p.pointsPerDollar ?? defRate)) : 0,
    };
    subtotal += line.lineTotal;
    pointsEarned += line.pointsEarned;
    pointsRedeemed += line.pointsCost;
    return line;
  });
  if (customer && pointsRedeemed > customer.points) fail(400, `You need ${pointsRedeemed} points but have ${customer.points}`);
  const c = settings.checkout;
  subtotal = round2(subtotal);
  const deliveryFee = subtotal === 0 || (c.freeDeliveryOver && subtotal >= c.freeDeliveryOver) ? 0 : num(c.deliveryFee);
  return { lines, subtotal, deliveryFee, total: round2(subtotal + deliveryFee), pointsEarned, pointsRedeemed };
}

// Moves points when an order changes status (award on delivery, refund on cancel).
function orderStatusStmts(s, order, status) {
  const stmts = [];
  const prev = order.status;
  if (prev === status) return stmts;
  order.status = status;
  order.history.push({ status, at: now() });
  const cid = order.customerId;
  if (!cid) return stmts;
  if (status === "completed" && !order.pointsAwarded && order.pointsEarned > 0) {
    stmts.push(...s.pointsStmts(cid, order.pointsEarned, `Earned on order ${order.number}`, order.id));
    order.pointsAwarded = true;
  }
  if (status === "cancelled") {
    if (order.pointsAwarded) {
      stmts.push(...s.pointsStmts(cid, -order.pointsEarned, `Reversed: order ${order.number} cancelled`, order.id));
      order.pointsAwarded = false;
    }
    if (order.pointsRedeemed > 0 && !order.redeemRefunded) {
      stmts.push(...s.pointsStmts(cid, order.pointsRedeemed, `Refund: order ${order.number} cancelled`, order.id));
      order.redeemRefunded = true;
    }
  }
  if (prev === "cancelled" && status !== "cancelled" && order.redeemRefunded) {
    stmts.push(...s.pointsStmts(cid, -order.pointsRedeemed, `Re-opened order ${order.number}`, order.id));
    order.redeemRefunded = false;
  }
  return stmts;
}

// ---------- Routes ----------
const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "$");
  routes.push({ method, re, keys, handler });
};

route("GET", "/api/site", async ({ s }) => {
  const [settings, categories, sections, pages, products] = await Promise.all([
    s.kv("settings"), s.kv("categories", []), s.kv("sections", []), s.kv("pages", []), s.products({ activeOnly: true }),
  ]);
  return {
    settings: {
      storeName: settings.storeName, logo: settings.logo, currency: settings.currency,
      contact: settings.contact, social: settings.social, popup: settings.popup, hero: settings.hero,
      announcement: settings.announcement, sidebar: settings.sidebar, newsletter: settings.newsletter,
      footer: settings.footer, checkout: settings.checkout,
      points: { enabled: settings.points.enabled, defaultPointsPerDollar: settings.points.defaultPointsPerDollar, signupBonus: settings.points.signupBonus },
    },
    categories: [...categories].sort((a, b) => a.order - b.order),
    sections: sections.filter((x) => x.enabled).sort((a, b) => a.order - b.order),
    pages: pages.map(({ slug, title, content }) => ({ slug, title, content })),
    products,
  };
});

route("POST", "/api/subscribe", async ({ s, req }) => {
  const e = str((await readBody(req)).email, 200).toLowerCase();
  if (!isEmail(e)) fail(400, "Please enter a valid email");
  await s.db.prepare("INSERT OR IGNORE INTO subscribers (email, at) VALUES (?, ?)").bind(e, now()).run();
  return { ok: true };
});

// Storefront checkout is guest-only; customer sign-in is postponed.
route("POST", "/api/orders/quote", async ({ s, req }) => {
  const q = await buildOrder(s, await readBody(req), null);
  return { subtotal: q.subtotal, deliveryFee: q.deliveryFee, total: q.total };
});

route("POST", "/api/orders", async ({ s, req }) => {
  const b = await readBody(req);
  const info = {
    name: str(b.customer?.name, 100), phone: str(b.customer?.phone, 40),
    address: str(b.customer?.address, 500), city: str(b.customer?.city, 100), notes: str(b.customer?.notes, 1000),
  };
  if (!info.name || !info.phone || !info.address) fail(400, "Please fill in your name, phone and address");
  const q = await buildOrder(s, b, null);
  const counter = await s.db.prepare("UPDATE kv SET value = CAST(value AS INTEGER) + 1 WHERE key = 'lastOrderNumber' RETURNING value").first();
  const order = {
    id: uid(), number: `SY-${counter.value}`, customerId: null,
    email: "", customer: info, items: q.lines,
    subtotal: q.subtotal, deliveryFee: q.deliveryFee, total: q.total,
    pointsEarned: q.pointsEarned, pointsRedeemed: q.pointsRedeemed, pointsAwarded: false, redeemRefunded: false,
    status: "pending", history: [{ status: "pending", at: now() }], adminNote: "", createdAt: now(),
  };
  await s.saveOrderStmt(order).run();
  return { order };
});

// Admin auth
route("POST", "/api/admin/login", async ({ s, req, env }) => {
  const ip = clientIp(req);
  await checkRateLimit(s, ip);
  const b = await readBody(req);
  const admin = await getAdmin(s, env);
  if (!admin) fail(503, "The admin account isn't set up yet. Set the ADMIN_PASSWORD secret first.");
  if (str(b.username, 100) !== admin.username || !(await checkPassword(b.password || "", admin.salt, admin.hash))) {
    await noteFailedLogin(s, ip);
    fail(401, "Wrong username or password");
  }
  await clearAttempts(s, ip);
  return { token: await createSession(s, "admin", "admin", ADMIN_MAX_MS), username: admin.username };
});

// Also called by navigator.sendBeacon when the admin page is closed, which can't set headers.
route("POST", "/api/admin/logout", async ({ s, req }) => {
  const body = await readBody(req).catch(() => ({}));
  await endSession(s, bearer(req) || (typeof body.token === "string" ? body.token : null));
  return { ok: true };
});

route("POST", "/api/admin/account", async ({ s, req, env }) => {
  await requireAdmin(s, req);
  const b = await readBody(req);
  const admin = await getAdmin(s, env);
  if (!(await checkPassword(b.currentPassword || "", admin.salt, admin.hash))) fail(400, "Current password is wrong");
  const username = str(b.username, 100) || admin.username;
  let next = { ...admin, username };
  if (b.newPassword) {
    if (String(b.newPassword).length < 8) fail(400, "New password must be at least 8 characters");
    next = { username, ...(await hashPassword(b.newPassword)) };
  }
  // Sign out every other admin session after a credential change.
  const current = bearer(req) ? await sha256(bearer(req)) : "";
  await s.db.batch([s.setKvStmt("admin", next), s.db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND token_hash != ?").bind(current)]);
  return { ok: true, username };
});

route("GET", "/api/admin/data", async ({ s, req, env }) => {
  await requireAdmin(s, req);
  const [settings, categories, sections, pages, products, orders, customers, subs, ledger, admin] = await Promise.all([
    s.kv("settings"), s.kv("categories", []), s.kv("sections", []), s.kv("pages", []),
    s.products(), s.orders(), s.customers(),
    s.db.prepare("SELECT email, at FROM subscribers ORDER BY at DESC").all(),
    s.db.prepare("SELECT * FROM points_ledger ORDER BY at ASC").all(),
    getAdmin(s, env),
  ]);
  return {
    settings, categories, sections, pages, products, orders,
    subscribers: subs.results, pointsLedger: ledger.results.map(ledgerRow),
    customers: customers.map((c) => ({ ...publicCustomer(c), blocked: c.blocked })),
    username: admin.username,
  };
});

route("PUT", "/api/admin/settings", async ({ s, req }) => {
  await requireAdmin(s, req);
  const b = await readBody(req);
  const st = await s.kv("settings");
  for (const key of ["contact", "social", "popup", "hero", "announcement", "sidebar", "newsletter", "points", "checkout"]) {
    if (b[key] && typeof b[key] === "object") st[key] = { ...st[key], ...b[key] };
  }
  if (b.footer) {
    st.footer = {
      about: str(b.footer.about ?? st.footer.about, 1000),
      copyright: str(b.footer.copyright ?? st.footer.copyright, 300),
      columns: (Array.isArray(b.footer.columns) ? b.footer.columns : st.footer.columns).slice(0, 6).map((col) => ({
        title: str(col.title, 60),
        links: (col.links || []).slice(0, 20).map((l) => ({ label: str(l.label, 80), url: str(l.url, 500) })).filter((l) => l.label),
      })),
    };
  }
  for (const key of ["storeName", "logo", "currency"]) if (b[key] !== undefined) st[key] = str(b[key], 500);
  st.points.defaultPointsPerDollar = Math.max(0, num(st.points.defaultPointsPerDollar, 1));
  st.points.signupBonus = Math.max(0, Math.floor(num(st.points.signupBonus)));
  st.points.enabled = bool(st.points.enabled);
  st.checkout.deliveryFee = Math.max(0, num(st.checkout.deliveryFee));
  st.checkout.freeDeliveryOver = Math.max(0, num(st.checkout.freeDeliveryOver));
  st.popup.delaySeconds = Math.max(0, num(st.popup.delaySeconds));
  await s.setKv("settings", st);
  return { settings: st };
});

route("POST", "/api/admin/products", async ({ s, req }) => {
  await requireAdmin(s, req);
  const p = cleanProduct(await readBody(req));
  await s.saveProduct(p);
  return { product: p };
});
route("PUT", "/api/admin/products/:id", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  const existing = await s.product(params.id);
  if (!existing) fail(404, "Product not found");
  const p = cleanProduct(await readBody(req), existing);
  await s.saveProduct(p);
  return { product: p };
});
route("DELETE", "/api/admin/products/:id", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  const sections = (await s.kv("sections", [])).map((x) => ({ ...x, productIds: (x.productIds || []).filter((id) => id !== params.id) }));
  await s.db.batch([s.db.prepare("DELETE FROM products WHERE id = ?").bind(params.id), s.setKvStmt("sections", sections)]);
  return { ok: true };
});

route("PUT", "/api/admin/categories", async ({ s, req }) => {
  await requireAdmin(s, req);
  const list = (await readBody(req)).categories;
  const categories = (Array.isArray(list) ? list : []).map((c, i) => ({
    id: str(c.id, 40) || uid(4),
    name: str(c.name, 80) || "Category",
    slug: slugify(c.slug || c.name),
    inSidebar: c.inSidebar !== false,
    asChip: bool(c.asChip),
    order: i,
  }));
  await s.setKv("categories", categories);
  return { categories };
});

route("PUT", "/api/admin/sections", async ({ s, req }) => {
  await requireAdmin(s, req);
  const list = (await readBody(req)).sections;
  const sections = (Array.isArray(list) ? list : []).map((x, i) => ({
    id: str(x.id, 40) || uid(4),
    title: str(x.title, 100) || "Section",
    source: ["brand", "category", "manual", "featured", "newest"].includes(x.source) ? x.source : "newest",
    value: str(x.value, 100),
    productIds: Array.isArray(x.productIds) ? x.productIds.map((id) => str(id, 40)) : [],
    limit: Math.min(48, Math.max(1, Math.floor(num(x.limit, 8)))),
    enabled: x.enabled !== false,
    order: i,
  }));
  await s.setKv("sections", sections);
  return { sections };
});

route("PUT", "/api/admin/pages", async ({ s, req }) => {
  await requireAdmin(s, req);
  const list = (await readBody(req)).pages;
  const pages = (Array.isArray(list) ? list : []).map((p) => ({
    id: str(p.id, 40) || uid(4), slug: slugify(p.slug || p.title), title: str(p.title, 120) || "Page", content: str(p.content, 50000),
  }));
  await s.setKv("pages", pages);
  return { pages };
});

route("PUT", "/api/admin/orders/:id", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  const o = await s.order(params.id);
  if (!o) fail(404, "Order not found");
  const b = await readBody(req);
  const stmts = [];
  if (b.status && ["pending", "confirmed", "shipped", "completed", "cancelled"].includes(b.status)) stmts.push(...orderStatusStmts(s, o, b.status));
  if (b.adminNote !== undefined) o.adminNote = str(b.adminNote, 2000);
  stmts.push(s.saveOrderStmt(o));
  await s.db.batch(stmts);
  return { order: o };
});
route("DELETE", "/api/admin/orders/:id", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  await s.db.prepare("DELETE FROM orders WHERE id = ?").bind(params.id).run();
  return { ok: true };
});

route("PUT", "/api/admin/customers/:id", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  const c = await s.customer(params.id);
  if (!c) fail(404, "Customer not found");
  const b = await readBody(req);
  const name = b.name !== undefined ? str(b.name, 100) : c.name;
  const phone = b.phone !== undefined ? str(b.phone, 40) : c.phone;
  const blocked = b.blocked !== undefined ? bool(b.blocked) : c.blocked;
  const stmts = [s.db.prepare("UPDATE customers SET name = ?, phone = ?, blocked = ? WHERE id = ?").bind(name, phone, blocked ? 1 : 0, c.id)];
  const delta = Math.round(num(b.pointsDelta));
  if (delta) stmts.push(...s.pointsStmts(c.id, delta, str(b.reason, 200) || "Adjusted by admin"));
  if (blocked) stmts.push(s.db.prepare("DELETE FROM sessions WHERE kind = 'customer' AND subject = ?").bind(c.id));
  await s.db.batch(stmts);
  const updated = await s.customer(c.id);
  return { customer: { ...publicCustomer(updated), blocked: updated.blocked } };
});
route("DELETE", "/api/admin/customers/:id", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  await s.db.batch([
    s.db.prepare("DELETE FROM customers WHERE id = ?").bind(params.id),
    s.db.prepare("DELETE FROM sessions WHERE kind = 'customer' AND subject = ?").bind(params.id),
    s.db.prepare("DELETE FROM points_ledger WHERE customer_id = ?").bind(params.id),
  ]);
  return { ok: true };
});

route("DELETE", "/api/admin/subscribers/:email", async ({ s, req, params }) => {
  await requireAdmin(s, req);
  await s.db.prepare("DELETE FROM subscribers WHERE email = ?").bind(params.email).run();
  return { ok: true };
});

const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
route("POST", "/api/admin/upload", async ({ s, req, env }) => {
  await requireAdmin(s, req);
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(String((await readBody(req)).data || ""));
  if (!m || !IMAGE_TYPES[m[1]]) fail(400, "Please upload a JPG, PNG, WebP or GIF image");
  const bytes = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
  const key = `${uid(10)}.${IMAGE_TYPES[m[1]]}`;
  await env.UPLOADS.put(key, bytes, { httpMetadata: { contentType: m[1] } });
  return { url: `uploads/${key}` };
});

// ---------- Entry ----------
export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (url.pathname.startsWith("/uploads/")) {
      const obj = await env.UPLOADS.get(decodeURIComponent(url.pathname.slice("/uploads/".length)));
      if (!obj) return new Response("Not found", { status: 404 });
      return new Response(obj.body, {
        headers: {
          "Content-Type": obj.httpMetadata?.contentType || "application/octet-stream",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);

    const s = new Store(env.DB);
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      try {
        return json(await r.handler({ s, req, env, params }));
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status);
        console.error(e);
        return json({ error: "Something went wrong" }, 500);
      }
    }
    return json({ error: "Not found" }, 404);
  },
};
