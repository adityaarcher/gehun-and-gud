// Run with: npm test
// Uses an in-memory database by default. To test against real PostgreSQL:
//   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/dbname npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { connect } = require("../server/db");
const { createApp } = require("../server/index");
const { recommend, budgetFrom } = require("../server/assistant");

let db, server, base, limited, limitedBase;
let cookie = "";

async function call(path, { method = "GET", body, headers = {}, raw, root = base } = {}) {
  const res = await fetch(root + path, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, headers: res.headers };
}
const listen = (app) => new Promise((r) => { const s = app.listen(0, () => r(s)); });
const validOrder = (items = [{ id: 1, qty: 2 }]) => ({ name: "Asha Rao", phone: "9876543210", fulfilment: "pickup", items });

before(async () => {
  db = await connect({ url: process.env.TEST_DATABASE_URL || "", dir: ":memory:" });
  if (process.env.TEST_DATABASE_URL) {
    await db.exec("TRUNCATE order_items, orders, enquiries, products RESTART IDENTITY CASCADE");
    await db.close();
    db = await connect({ url: process.env.TEST_DATABASE_URL });
  }
  server = await listen(createApp(db, { adminPassword: "test-pass", sessionSecret: "s", noLimits: true }));
  base = `http://127.0.0.1:${server.address().port}`;
  limited = await listen(createApp(db, { adminPassword: "test-pass", sessionSecret: "s" }));
  limitedBase = `http://127.0.0.1:${limited.address().port}`;
});
after(async () => { server.close(); limited.close(); await db.close(); });

test("menu has 15 products with images and valid categories", async () => {
  const r = await call("/api/products");
  assert.equal(r.status, 200);
  assert.equal(r.json.length, 15);
  assert.ok(r.json.every((p) => /^\/images\/products\/[a-z-]+\.jpg$/.test(p.image) && p.price > 0));
  const cfg = (await call("/api/config")).json;
  assert.ok(r.json.every((p) => cfg.categories.includes(p.category)));
});

test("order total is calculated on the server and ignores client prices", async () => {
  const products = (await call("/api/products")).json;
  const loaf = products.find((p) => p.name === "Whole-wheat loaf");
  const pav = products.find((p) => p.name === "Pav");
  const r = await call("/api/orders", { method: "POST", body: { ...validOrder([{ id: loaf.id, qty: 2, price: 1 }, { id: pav.id, qty: 1 }]), total: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.json.total, loaf.price * 2 + pav.price);
  assert.match(r.json.code, /^GG\d{4,}$/);
});

test("order validation rejects bad input", async () => {
  const bad = [
    [{ ...validOrder(), phone: "12345" }, 400],
    [{ ...validOrder(), name: "A" }, 400],
    [{ ...validOrder(), fulfilment: "teleport" }, 400],
    [{ ...validOrder(), fulfilment: "delivery" }, 400],
    [{ ...validOrder(), items: [] }, 400],
    [validOrder([{ id: 1, qty: 0 }]), 400],
    [validOrder([{ id: 1, qty: 21 }]), 400],
    [validOrder([{ id: 1.5, qty: 1 }]), 400],
    [validOrder([{ id: 99999, qty: 1 }]), 409],
  ];
  for (const [body, status] of bad) assert.equal((await call("/api/orders", { method: "POST", body })).status, status, JSON.stringify(body).slice(0, 80));
});

test("delivery order with +91 phone is accepted and phone is normalised", async () => {
  const r = await call("/api/orders", { method: "POST", body: { ...validOrder(), phone: "+91 98765 43210", fulfilment: "delivery", address: "12 Sample Road, Ghaziabad" } });
  assert.equal(r.status, 201);
  const t = await call(`/api/orders/track?code=${r.json.code.toLowerCase()}&phone=9876543210`);
  assert.equal(t.status, 200);
  assert.equal(t.json.status, "new");
});

test("tracking needs the matching phone number and is injection safe", async () => {
  const order = (await call("/api/orders", { method: "POST", body: validOrder() })).json;
  assert.equal((await call(`/api/orders/track?code=${order.code}&phone=9000000000`)).status, 404);
  assert.equal((await call(`/api/orders/track?code=${encodeURIComponent("' OR 1=1 --")}&phone=9876543210`)).status, 404);
  assert.equal((await call(`/api/orders/track?code=${order.code}&phone=9876543210`)).status, 200);
});

test("enquiries are validated and stored", async () => {
  assert.equal((await call("/api/enquiries", { method: "POST", body: { name: "A", phone: "9876543210", message: "hi there" } })).status, 400);
  assert.equal((await call("/api/enquiries", { method: "POST", body: { name: "Asha", phone: "9876543210", topic: "Cake to order", message: "<script>alert(1)</script> Need a cake" } })).status, 201);
});

test("non-JSON writes are refused (cross-site form protection)", async () => {
  const r = await call("/api/orders", { method: "POST", raw: "name=x", headers: { "content-type": "application/x-www-form-urlencoded" } });
  assert.equal(r.status, 415);
  const broken = await call("/api/orders", { method: "POST", raw: "{oops", headers: { "content-type": "application/json" } });
  assert.equal(broken.status, 400);
});

test("admin API needs login", async () => {
  cookie = "";
  for (const p of ["/api/admin/stats", "/api/admin/orders", "/api/admin/products", "/api/admin/enquiries", "/api/admin/orders.csv"]) {
    assert.equal((await call(p)).status, 401, p);
  }
  assert.equal((await call("/api/admin/products", { method: "POST", body: {} })).status, 401);
  assert.equal((await call("/api/admin/login", { method: "POST", body: { password: "wrong" } })).status, 401);
  assert.equal((await call("/api/admin/login", { method: "POST", body: {} })).status, 401);
  cookie = "gg_admin=1999999999999.forged";
  assert.equal((await call("/api/admin/stats")).status, 401);
  cookie = "";
});

test("admin login sets a protected cookie", async () => {
  const r = await call("/api/admin/login", { method: "POST", body: { password: "test-pass" } });
  assert.equal(r.status, 200);
  const set = r.headers.get("set-cookie");
  assert.match(set, /HttpOnly/i);
  assert.match(set, /SameSite=Strict/i);
  cookie = set.split(";")[0];
  assert.equal((await call("/api/admin/me")).status, 200);
});

test("admin stats, orders, status updates and CSV", async () => {
  const stats = await call("/api/admin/stats");
  assert.equal(stats.status, 200);
  assert.ok(stats.json.orders >= 3 && stats.json.revenue > 0 && Array.isArray(stats.json.top));
  const orders = (await call("/api/admin/orders")).json;
  assert.ok(orders.length >= 3);
  const id = orders[0].id;
  assert.equal((await call(`/api/admin/orders/${id}`, { method: "PATCH", body: { status: "nonsense" } })).status, 400);
  assert.equal((await call(`/api/admin/orders/${id}`, { method: "PATCH", body: { status: "preparing" } })).json.status, "preparing");
  const detail = (await call(`/api/admin/orders/${id}`)).json;
  assert.ok(detail.items.length >= 1);
  assert.equal((await call("/api/admin/orders?status=preparing")).json.every((o) => o.status === "preparing"), true);
  const csv = await call("/api/admin/orders.csv");
  assert.match(csv.headers.get("content-type"), /text\/csv/);
  assert.match(csv.text, /^Order,Placed at,Customer/);
  assert.match(csv.text, new RegExp(orders[0].code));
});

test("CSV export neutralises spreadsheet formulas", async () => {
  await call("/api/orders", { method: "POST", body: { ...validOrder(), name: "=HYPERLINK(1)" } });
  const csv = (await call("/api/admin/orders.csv")).text;
  assert.ok(csv.includes("'=HYPERLINK(1)"));
});

test("admin can add, edit, hide and delete products", async () => {
  const bad = await call("/api/admin/products", { method: "POST", body: { name: "Rye", category: "Nope", price: 10 } });
  assert.equal(bad.status, 400);
  assert.equal((await call("/api/admin/products", { method: "POST", body: { name: "Rye bread", category: "Breads", price: 0 } })).status, 400);
  assert.equal((await call("/api/admin/products", { method: "POST", body: { name: "Rye bread", category: "Breads", price: 10, image: "javascript:alert(1)" } })).status, 400);
  const made = await call("/api/admin/products", { method: "POST", body: { name: "Rye bread", category: "Breads", description: "Dark and tangy", price: 95, unit: "400 g", image: "/images/products/pav.svg" } });
  assert.equal(made.status, 201);
  const id = made.json.id;
  assert.ok((await call("/api/products")).json.some((p) => p.id === id));
  assert.equal((await call(`/api/admin/products/${id}`, { method: "PUT", body: { ...made.json, price: 99, available: false } })).json.price, 99);
  assert.ok(!(await call("/api/products")).json.some((p) => p.id === id), "hidden product must not be listed");
  assert.equal((await call("/api/orders", { method: "POST", body: validOrder([{ id, qty: 1 }]) })).status, 409, "hidden product cannot be ordered");
  assert.equal((await call(`/api/admin/products/${id}`, { method: "DELETE" })).status, 200);
  assert.equal((await call(`/api/admin/products/${id}`, { method: "DELETE" })).status, 404);
});

const TINY_JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from("JFIF\0\1\1\0\0\1\0\1\0\0"), Buffer.from([0xff, 0xd9])]);
async function putImage(id, body, type) {
  const res = await fetch(`${base}/api/admin/products/${id}/image`, { method: "PUT", headers: { "content-type": type, ...(cookie ? { cookie } : {}) }, body });
  let json = null; try { json = await res.json(); } catch { /* none */ }
  return { status: res.status, json };
}

test("photos: upload is admin-only, validated, stored in the database and served", async () => {
  const made = (await call("/api/admin/products", { method: "POST", body: { name: "Photo bun", category: "Breads", price: 20 } })).json;
  const saved = cookie; cookie = "";
  assert.equal((await putImage(made.id, TINY_JPEG, "image/jpeg")).status, 401, "needs login");
  cookie = saved;
  assert.equal((await putImage(made.id, Buffer.from("<script>alert(1)</script>".repeat(5)), "image/jpeg")).status, 400, "fake jpeg rejected");
  assert.equal((await putImage(made.id, TINY_JPEG, "image/png")).status, 400, "type mismatch rejected");
  assert.equal((await putImage(made.id, Buffer.from("hello world, plain text"), "text/plain")).status, 415, "non-image type rejected");
  assert.equal((await putImage(made.id, Buffer.alloc(2 * 1024 * 1024, 0xff), "image/jpeg")).status, 413, "too large rejected");
  assert.equal((await putImage(99999, TINY_JPEG, "image/jpeg")).status, 404);
  const ok = await putImage(made.id, TINY_JPEG, "image/jpeg");
  assert.equal(ok.status, 200);
  assert.match(ok.json.image, new RegExp(`^/api/products/${made.id}/image\\?v=\\d+$`));
  const shown = (await call("/api/products")).json.find((p) => p.id === made.id);
  assert.equal(shown.image, ok.json.image);
  const res = await fetch(base + `/api/products/${made.id}/image`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/jpeg");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), TINY_JPEG);
  assert.equal((await call("/api/products/99999/image")).status, 404);
  await call(`/api/admin/products/${made.id}`, { method: "DELETE" });
  assert.equal((await call(`/api/products/${made.id}/image`)).status, 404, "photo removed with product");
});

test("missing photo falls back to the illustration with the same name", async () => {
  const fs = require("node:fs"), path = require("node:path");
  const svg = path.join(__dirname, "..", "public", "images", "products", "zz-fallback-test.svg");
  fs.writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
  try {
    const res = await fetch(base + "/images/products/zz-fallback-test.jpg");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /svg/);
  } finally { fs.unlinkSync(svg); }
  assert.equal((await fetch(base + "/images/products/does-not-exist.jpg")).status, 404);
  const real = await fetch(base + "/images/products/pav.jpg");
  assert.equal(real.status, 200);
  assert.match(real.headers.get("content-type"), /jpeg/, "a real photo is served when it exists");
});

test("deleting a product keeps past orders readable", async () => {
  const p = (await call("/api/admin/products", { method: "POST", body: { name: "Temp bun", category: "Breads", price: 12 } })).json;
  const o = (await call("/api/orders", { method: "POST", body: validOrder([{ id: p.id, qty: 2 }]) })).json;
  await call(`/api/admin/products/${p.id}`, { method: "DELETE" });
  const orders = (await call("/api/admin/orders")).json;
  const detail = (await call(`/api/admin/orders/${orders.find((x) => x.code === o.code).id}`)).json;
  assert.equal(detail.items[0].name, "Temp bun");
});

test("admin can see and handle messages", async () => {
  const list = (await call("/api/admin/enquiries")).json;
  assert.ok(list.length >= 1);
  assert.equal(list[0].message.includes("<script>"), true, "stored as plain text, escaped on display");
  assert.equal((await call(`/api/admin/enquiries/${list[0].id}`, { method: "PATCH", body: { handled: true } })).json.handled, true);
});

test("logout clears the session cookie", async () => {
  const r = await call("/api/admin/logout", { method: "POST", body: {} });
  assert.match(r.headers.get("set-cookie"), /gg_admin=;/);
  cookie = "";
});

test("login is rate limited", async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await call("/api/admin/login", { method: "POST", body: { password: "no" }, root: limitedBase });
  assert.equal(last.status, 429);
});

test("assistant recommends sensible items", async () => {
  const products = (await call("/api/products")).json;
  assert.equal(budgetFrom("snack under 100"), 100);
  assert.equal(budgetFrom("budget of Rs. 250"), 250);
  const bday = (await call("/api/assistant", { method: "POST", body: { message: "birthday party for kids" } })).json;
  assert.equal(bday.mode, "basic");
  assert.ok(bday.suggestions.some((s) => s.category === "Cakes and pastries"));
  const tea = recommend("something for tea time under 100", products);
  assert.ok(tea.picks.length > 0 && tea.picks.every((p) => p.price <= 100));
  const none = (await call("/api/assistant", { method: "POST", body: { message: "qqqq zzzz" } })).json;
  assert.deepEqual(none.suggestions, []);
  assert.equal((await call("/api/assistant", { method: "POST", body: { message: "x" } })).status, 400);
});

test("pages, headers and SEO files", async () => {
  const home = await call("/");
  assert.equal(home.status, 200);
  assert.ok(home.text.includes(`<link rel="canonical" href="${base}/">`));
  assert.ok(!home.text.includes("{{SITE_URL}}"));
  assert.match(home.headers.get("content-security-policy"), /script-src 'self'/);
  assert.equal(home.headers.get("x-powered-by"), null);
  const admin = await call("/admin");
  assert.equal(admin.status, 200);
  assert.equal(admin.headers.get("x-robots-tag"), "noindex");
  const robots = await call("/robots.txt");
  assert.match(robots.text, /Disallow: \/admin/);
  assert.match((await call("/sitemap.xml")).text, /<loc>/);
  assert.equal((await call("/images/products/pav.svg")).status, 200);
  assert.equal((await call("/nope")).status, 404);
  assert.equal((await call("/api/nope")).status, 404);
  assert.equal((await call("/..%2f..%2fetc/passwd")).status, 404);
});
