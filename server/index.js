const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const config = require("./config");
const { connect } = require("./db");
const assistant = require("./assistant");

const PUBLIC = path.join(__dirname, "..", "public");
const SESSION_HOURS = 8;

// ---------- small helpers ----------
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const normPhone = (v) => String(v ?? "").replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
const isPhone = (v) => /^[6-9]\d{9}$/.test(v);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const fail = (res, code, message) => res.status(code).json({ error: message });
const istDayStart = () => {
  const off = 5.5 * 3600e3;
  return new Date(Math.floor((Date.now() + off) / 864e5) * 864e5 - off).toISOString();
};
const imageType = (b) => {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP") return "image/webp";
  return null;
};
const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function validateProduct(b) {
  const name = clean(b.name, 80);
  const category = clean(b.category, 40);
  const description = clean(b.description, 300);
  const unit = clean(b.unit, 30);
  const tags = clean(b.tags, 120);
  const image = clean(b.image, 300);
  const price = Number(b.price);
  if (name.length < 2) return { error: "Enter a product name (at least 2 letters)." };
  if (!config.categories.includes(category)) return { error: "Choose a valid category." };
  if (!Number.isInteger(price) || price < 1 || price > 100000) return { error: "Price must be a whole number from 1 to 100000." };
  if (image && !(image.startsWith("/images/") || image.startsWith("/api/products/") || image.startsWith("https://"))) return { error: "Image must start with /images/ or https://" };
  return { value: { name, category, description, price, unit, image, tags, available: b.available !== false, notice: !!b.notice } };
}

// ---------- app ----------
function createApp(db, opts = {}) {
  const adminPassword = opts.adminPassword || process.env.ADMIN_PASSWORD;
  if (!adminPassword) throw new Error("ADMIN_PASSWORD is not set");
  const secret = opts.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  const limit = (windowMs, max, message) =>
    opts.noLimits ? (req, res, next) => next() : rateLimit({ windowMs, limit: max, standardHeaders: true, legacyHeaders: false, message: { error: message } });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
  }));
  app.use("/api", express.json({ limit: "20kb" }));
  // Browsers cannot send JSON from another site's plain form, so this blocks cross-site form posts.
  app.use("/api", (req, res, next) => {
    if (/^\/admin\/products\/\d+\/image$/.test(req.path)) return next(); // raw photo upload, checked below
    if (["POST", "PUT", "PATCH"].includes(req.method) && !req.is("application/json")) return fail(res, 415, "Send JSON.");
    next();
  });
  app.use("/api", limit(15 * 60e3, 600, "Too many requests. Please wait a few minutes."));

  // ----- admin session (signed cookie) -----
  const sign = (payload) => crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const makeToken = () => {
    const payload = String(Date.now() + SESSION_HOURS * 3600e3);
    return `${payload}.${sign(payload)}`;
  };
  const tokenOk = (t) => {
    const [payload, mac] = String(t || "").split(".");
    if (!payload || !mac) return false;
    const good = Buffer.from(sign(payload));
    const got = Buffer.from(mac);
    return good.length === got.length && crypto.timingSafeEqual(good, got) && Number(payload) > Date.now();
  };
  const cookieOf = (req, name) => (req.headers.cookie || "").split(/;\s*/).map((c) => c.split("=")).find(([k]) => k === name)?.[1];
  const requireAdmin = (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (tokenOk(cookieOf(req, "gg_admin"))) return next();
    return fail(res, 401, "Please log in.");
  };
  const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

  app.post("/api/admin/login", limit(15 * 60e3, 10, "Too many login attempts. Try again in 15 minutes."), (req, res) => {
    if (!crypto.timingSafeEqual(sha(req.body?.password), sha(adminPassword))) return fail(res, 401, "Wrong password.");
    res.cookie("gg_admin", makeToken(), { httpOnly: true, sameSite: "strict", secure: req.secure, maxAge: SESSION_HOURS * 3600e3, path: "/" });
    res.json({ ok: true });
  });
  app.post("/api/admin/logout", (req, res) => {
    res.clearCookie("gg_admin", { path: "/" });
    res.json({ ok: true });
  });
  app.get("/api/admin/me", requireAdmin, (req, res) => res.json({ ok: true }));

  // ----- public API -----
  app.get("/api/config", (req, res) =>
    res.json({ shopName: config.shopName, whatsapp: config.whatsapp, categories: config.categories, hours: config.hours, address: config.address }));

  app.get("/api/products", wrap(async (req, res) => {
    res.json(await db.query("SELECT id,name,category,description,price,unit,image,tags,notice FROM products WHERE available ORDER BY sort, id"));
  }));

  app.get("/api/products/:id/image", wrap(async (req, res) => {
    const [img] = await db.query("SELECT mime,data FROM product_images WHERE product_id=$1", [Number(req.params.id) || 0]);
    if (!img) return fail(res, 404, "No photo.");
    res.set({ "Content-Type": img.mime, "Cache-Control": "public, max-age=31536000, immutable" });
    res.send(Buffer.from(img.data));
  }));

  app.post("/api/orders", limit(15 * 60e3, 15, "Too many orders from this device. Please try again later."), wrap(async (req, res) => {
    const b = req.body || {};
    const name = clean(b.name, 60);
    const phone = normPhone(b.phone);
    const fulfilment = b.fulfilment === "delivery" ? "delivery" : b.fulfilment === "pickup" ? "pickup" : null;
    const address = clean(b.address, 250);
    const notes = clean(b.notes, 300);
    if (name.length < 2) return fail(res, 400, "Enter your name (at least 2 letters).");
    if (!isPhone(phone)) return fail(res, 400, "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
    if (!fulfilment) return fail(res, 400, "Choose pickup or delivery.");
    if (fulfilment === "delivery" && address.length < 10) return fail(res, 400, "Enter your full delivery address.");
    if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 30) return fail(res, 400, "Your cart is empty.");

    const wanted = new Map();
    for (const it of b.items) {
      const id = Number(it?.id), qty = Number(it?.qty);
      if (!Number.isInteger(id) || id < 1 || !Number.isInteger(qty) || qty < 1 || qty > 20) return fail(res, 400, "Each item needs a quantity from 1 to 20.");
      wanted.set(id, Math.min(20, (wanted.get(id) || 0) + qty));
    }
    const ids = [...wanted.keys()];
    const marks = ids.map((_, i) => `$${i + 1}`).join(",");
    const found = await db.query(`SELECT id,name,price FROM products WHERE available AND id IN (${marks})`, ids);
    if (found.length !== ids.length) return fail(res, 409, "Some items in your cart are no longer available. Please refresh the menu.");

    // Prices always come from the database, never from the browser.
    const lines = found.map((p) => ({ ...p, qty: wanted.get(p.id) }));
    const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const order = await db.tx(async (t) => {
      const [{ id }] = await t.query(
        "INSERT INTO orders (customer_name,phone,fulfilment,address,notes,total) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
        [name, phone, fulfilment, fulfilment === "delivery" ? address : "", notes, total]
      );
      const code = `GG${1000 + id}`;
      await t.query("UPDATE orders SET code=$1 WHERE id=$2", [code, id]);
      for (const l of lines) {
        await t.query("INSERT INTO order_items (order_id,product_id,name,unit_price,qty) VALUES ($1,$2,$3,$4,$5)", [id, l.id, l.name, l.price, l.qty]);
      }
      return { code };
    });
    res.status(201).json({ code: order.code, total, status: "new", items: lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price })) });
  }));

  app.get("/api/orders/track", limit(15 * 60e3, 30, "Too many lookups. Please wait a few minutes."), wrap(async (req, res) => {
    const code = clean(req.query.code, 12).toUpperCase();
    const phone = normPhone(req.query.phone);
    const [o] = await db.query("SELECT id,code,status,fulfilment,total,created_at FROM orders WHERE code=$1 AND phone=$2", [code, phone]);
    if (!o) return fail(res, 404, "No order found. Check the order number and the mobile number you used.");
    const items = await db.query("SELECT name,qty,unit_price AS price FROM order_items WHERE order_id=$1 ORDER BY id", [o.id]);
    res.json({ code: o.code, status: o.status, fulfilment: o.fulfilment, total: o.total, created_at: o.created_at, items });
  }));

  app.post("/api/enquiries", limit(60 * 60e3, 10, "Too many messages. Please try again later."), wrap(async (req, res) => {
    const b = req.body || {};
    const name = clean(b.name, 60), phone = normPhone(b.phone), topic = clean(b.topic, 40), message = clean(b.message, 600);
    if (name.length < 2) return fail(res, 400, "Enter your name (at least 2 letters).");
    if (!isPhone(phone)) return fail(res, 400, "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
    if (message.length < 3) return fail(res, 400, "Tell us what you would like.");
    await db.query("INSERT INTO enquiries (name,phone,topic,message) VALUES ($1,$2,$3,$4)", [name, phone, topic, message]);
    res.status(201).json({ ok: true });
  }));

  app.post("/api/assistant", limit(60e3, 20, "Slow down a little and try again in a minute."), wrap(async (req, res) => {
    const message = clean(req.body?.message, 300);
    if (message.length < 3) return fail(res, 400, "Tell us the occasion, a taste or a budget.");
    const products = await db.query("SELECT id,name,category,description,price,unit,image,tags,notice FROM products WHERE available ORDER BY sort, id");
    res.json(await assistant.ask(message, products));
  }));

  // ----- admin API -----
  const admin = express.Router();
  admin.use(requireAdmin);
  app.use("/api/admin", admin);

  admin.get("/stats", wrap(async (req, res) => {
    const [s] = await db.query(
      `SELECT count(*)::int AS orders,
              COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'),0)::int AS revenue,
              count(*) FILTER (WHERE status = 'new')::int AS new_orders,
              count(*) FILTER (WHERE created_at >= $1::timestamptz)::int AS today_orders,
              COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled' AND created_at >= $1::timestamptz),0)::int AS today_revenue
       FROM orders`, [istDayStart()]);
    const top = await db.query(
      `SELECT oi.name, SUM(oi.qty)::int AS qty FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.status <> 'cancelled' GROUP BY oi.name ORDER BY qty DESC, oi.name LIMIT 5`);
    const [{ products }] = await db.query("SELECT count(*)::int AS products FROM products");
    const [{ open_enquiries }] = await db.query("SELECT count(*)::int AS open_enquiries FROM enquiries WHERE NOT handled");
    res.json({ ...s, top, products, open_enquiries });
  }));

  admin.get("/products", wrap(async (req, res) => res.json(await db.query("SELECT * FROM products ORDER BY sort, id"))));
  admin.post("/products", wrap(async (req, res) => {
    const { value: v, error } = validateProduct(req.body || {});
    if (error) return fail(res, 400, error);
    const [{ next }] = await db.query("SELECT COALESCE(MAX(sort),0)+1 AS next FROM products");
    const [row] = await db.query(
      `INSERT INTO products (name,category,description,price,unit,image,tags,available,notice,sort)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [v.name, v.category, v.description, v.price, v.unit, v.image, v.tags, v.available, v.notice, next]);
    res.status(201).json(row);
  }));
  admin.put("/products/:id", wrap(async (req, res) => {
    const id = Number(req.params.id);
    const { value: v, error } = validateProduct(req.body || {});
    if (error) return fail(res, 400, error);
    const rows = await db.query(
      `UPDATE products SET name=$1,category=$2,description=$3,price=$4,unit=$5,image=$6,tags=$7,available=$8,notice=$9 WHERE id=$10 RETURNING *`,
      [v.name, v.category, v.description, v.price, v.unit, v.image, v.tags, v.available, v.notice, id]);
    if (!rows.length) return fail(res, 404, "Product not found.");
    res.json(rows[0]);
  }));
  admin.put("/products/:id/image", express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "1.5mb" }), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) return fail(res, 415, "Send a JPEG, PNG or WebP photo.");
    const mime = imageType(body);
    if (!mime || mime !== req.headers["content-type"]) return fail(res, 400, "That file is not a valid JPEG, PNG or WebP photo.");
    const [exists] = await db.query("SELECT id FROM products WHERE id=$1", [id]);
    if (!exists) return fail(res, 404, "Product not found.");
    await db.query(
      `INSERT INTO product_images (product_id,mime,data) VALUES ($1,$2,$3)
       ON CONFLICT (product_id) DO UPDATE SET mime=EXCLUDED.mime, data=EXCLUDED.data, updated_at=now()`, [id, mime, body]);
    const url = `/api/products/${id}/image?v=${Date.now()}`;
    await db.query("UPDATE products SET image=$1 WHERE id=$2", [url, id]);
    res.json({ image: url });
  }));
  admin.delete("/products/:id", wrap(async (req, res) => {
    const rows = await db.query("DELETE FROM products WHERE id=$1 RETURNING id", [Number(req.params.id)]);
    if (!rows.length) return fail(res, 404, "Product not found.");
    res.json({ ok: true });
  }));

  admin.get("/orders", wrap(async (req, res) => {
    const status = config.statuses.includes(req.query.status) ? req.query.status : null;
    const rows = await db.query(
      `SELECT o.id,o.code,o.customer_name,o.phone,o.fulfilment,o.total,o.status,o.created_at,
              (SELECT COALESCE(SUM(qty),0)::int FROM order_items WHERE order_id=o.id) AS item_count
       FROM orders o ${status ? "WHERE o.status=$1" : ""} ORDER BY o.id DESC LIMIT 200`, status ? [status] : []);
    res.json(rows);
  }));
  admin.get("/orders.csv", wrap(async (req, res) => {
    const rows = await db.query(
      `SELECT o.code,o.created_at,o.customer_name,o.phone,o.fulfilment,o.address,o.notes,o.status,o.total,
              (SELECT string_agg(name || ' x' || qty, '; ' ORDER BY id) FROM order_items WHERE order_id=o.id) AS items
       FROM orders o ORDER BY o.id DESC`);
    const head = ["Order", "Placed at", "Customer", "Phone", "Type", "Address", "Notes", "Status", "Total", "Items"];
    const body = rows.map((r) => [r.code, new Date(r.created_at).toISOString(), r.customer_name, r.phone, r.fulfilment, r.address, r.notes, r.status, r.total, r.items].map(csvCell).join(","));
    res.type("text/csv").attachment("orders.csv").send([head.join(","), ...body].join("\n"));
  }));
  admin.get("/orders/:id", wrap(async (req, res) => {
    const [o] = await db.query("SELECT * FROM orders WHERE id=$1", [Number(req.params.id)]);
    if (!o) return fail(res, 404, "Order not found.");
    o.items = await db.query("SELECT name,qty,unit_price AS price FROM order_items WHERE order_id=$1 ORDER BY id", [o.id]);
    res.json(o);
  }));
  admin.patch("/orders/:id", wrap(async (req, res) => {
    const status = req.body?.status;
    if (!config.statuses.includes(status)) return fail(res, 400, "Invalid status.");
    const rows = await db.query("UPDATE orders SET status=$1 WHERE id=$2 RETURNING id,status", [status, Number(req.params.id)]);
    if (!rows.length) return fail(res, 404, "Order not found.");
    res.json(rows[0]);
  }));

  admin.get("/enquiries", wrap(async (req, res) => res.json(await db.query("SELECT * FROM enquiries ORDER BY id DESC LIMIT 200"))));
  admin.patch("/enquiries/:id", wrap(async (req, res) => {
    const rows = await db.query("UPDATE enquiries SET handled=$1 WHERE id=$2 RETURNING id,handled", [!!req.body?.handled, Number(req.params.id)]);
    if (!rows.length) return fail(res, 404, "Enquiry not found.");
    res.json(rows[0]);
  }));
  admin.use((req, res) => fail(res, 404, "Not found."));
  app.use("/api", (req, res) => fail(res, 404, "Not found."));

  // ----- pages -----
  const base = (req) => {
    if (config.siteUrl) return config.siteUrl;
    const host = /^[a-z0-9.\-:]+$/i.test(req.get("host") || "") ? req.get("host") : "localhost";
    return `${req.protocol}://${host}`;
  };
  const indexHtml = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8");
  app.get("/", (req, res) => res.type("html").send(indexHtml.replaceAll("{{SITE_URL}}", base(req))));
  app.get("/admin", (req, res) => {
    res.set({ "X-Robots-Tag": "noindex", "Cache-Control": "no-store" });
    res.sendFile(path.join(PUBLIC, "admin.html"));
  });
  app.get("/robots.txt", (req, res) =>
    res.type("text/plain").send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base(req)}/sitemap.xml\n`));
  app.get("/sitemap.xml", (req, res) =>
    res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${base(req)}/</loc></url>\n</urlset>\n`));
  app.use(express.static(PUBLIC, {
    index: false,
    maxAge: "1h",
    setHeaders: (res, file) => { if (file.includes(`${path.sep}images${path.sep}`)) res.set("Cache-Control", "public, max-age=86400"); },
  }));
  // A missing product photo falls back to the illustration with the same name.
  app.get(/^\/images\/products\/([a-z0-9-]+)\.(?:jpg|jpeg|png|webp)$/, (req, res, next) => {
    const svg = path.join(PUBLIC, "images", "products", `${req.params[0]}.svg`);
    if (!fs.existsSync(svg)) return next();
    res.set("Cache-Control", "public, max-age=300");
    res.sendFile(svg);
  });
  app.use((req, res) => res.status(404).type("text/plain").send("Page not found."));
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") return fail(res, 400, "That request was not valid JSON.");
    if (err.type === "entity.too.large") return fail(res, 413, "That request is too large.");
    console.error(err);
    fail(res, 500, "Something went wrong on our side. Please try again.");
  });
  return app;
}

async function main() {
  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    password = crypto.randomBytes(6).toString("hex");
    process.env.ADMIN_PASSWORD = password;
    console.log(`ADMIN_PASSWORD is not set. Temporary admin password for this run: ${password}`);
  }
  if (password.length < 8) console.warn("Warning: ADMIN_PASSWORD is short. Use at least 8 characters.");
  if (!process.env.DATABASE_URL && (process.env.NODE_ENV === "production" || process.env.RENDER)) {
    console.warn("Warning: DATABASE_URL is not set. Orders will be lost when this server restarts. Add a PostgreSQL URL (see docs/DEPLOY.md).");
  }
  const db = await connect();
  const port = Number(process.env.PORT) || 3000;
  createApp(db).listen(port, () => console.log(`Gehun & Gud running on http://localhost:${port} (database: ${db.kind})`));
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { createApp };
