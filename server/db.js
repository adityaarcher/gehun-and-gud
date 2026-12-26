// Database layer. One SQL dialect (PostgreSQL), two engines:
//  - DATABASE_URL set  -> real PostgreSQL (use this in production, e.g. Neon)
//  - not set           -> PGlite, a PostgreSQL that runs inside Node and saves to ./data
// Both expose the same small interface: query(), exec(), tx().
const path = require("path");

async function openPostgres(url) {
  const { Pool } = require("pg");
  const local = /localhost|127\.0\.0\.1/.test(url);
  const pool = new Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: true }, max: 5 });
  return {
    kind: "postgres",
    query: async (text, params = []) => (await pool.query(text, params)).rows,
    exec: async (text) => { await pool.query(text); },
    tx: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn({ query: async (t, p = []) => (await client.query(t, p)).rows });
        await client.query("COMMIT");
        return out;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function openLocal(dir) {
  const { PGlite } = require("@electric-sql/pglite");
  const pg = dir === ":memory:" ? new PGlite() : new PGlite(dir);
  await pg.waitReady;
  return {
    kind: "pglite",
    query: async (text, params = []) => (await pg.query(text, params)).rows,
    exec: async (text) => { await pg.exec(text); },
    tx: (fn) => pg.transaction((t) => fn({ query: async (q, p = []) => (await t.query(q, p)).rows })),
    close: () => pg.close(),
  };
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price > 0),
  unit TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  available BOOLEAN NOT NULL DEFAULT TRUE,
  notice BOOLEAN NOT NULL DEFAULT FALSE,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  fulfilment TEXT NOT NULL CHECK (fulfilment IN ('pickup','delivery')),
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0)
);
CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  handled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS product_images (
  product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data BYTEA NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);
`;

async function connect(options = {}) {
  const url = options.url !== undefined ? options.url : process.env.DATABASE_URL;
  const dir = options.dir || process.env.PGLITE_DIR || path.join(__dirname, "..", "data", "pgdata");
  const db = url ? await openPostgres(url) : await openLocal(dir);
  await db.exec(SCHEMA);
  const [{ n }] = await db.query("SELECT count(*)::int AS n FROM products");
  if (n === 0) {
    for (const p of require("./seed")) {
      await db.query(
        `INSERT INTO products (name, category, description, price, unit, image, tags, notice, sort)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [p.name, p.category, p.description, p.price, p.unit, p.image, p.tags, !!p.notice, p.sort]
      );
    }
  }
  // One-time upgrade: older databases point at .svg illustrations; prefer photos (the server falls back to the .svg).
  const migrated = await db.query("SELECT 1 FROM meta WHERE key = 'photos-v1'");
  if (!migrated.length) {
    await db.query("UPDATE products SET image = regexp_replace(image, '\\.svg$', '.jpg') WHERE image LIKE '/images/products/%.svg'");
    await db.query("INSERT INTO meta (key, value) VALUES ('photos-v1', '1')");
  }
  return db;
}

module.exports = { connect };
