# How it works, in plain language (for explaining the project)

## The big picture
```
Customer's browser  <--JSON-->  Express server  <--SQL-->  PostgreSQL database
 (index.html + app.js)          (server/index.js)           (4 tables)
Shop owner's browser <--JSON-->  same server (admin routes need login)
```
The browser draws the page. The server checks every request and talks to the database. The database stores products, orders and messages permanently.

## What happens when a customer orders
1. `app.js` asks `/api/products` for the menu and draws the cards.
2. "Add to cart" changes a Map in memory and saves item ids and quantities in `localStorage`.
3. "Place order" sends name, phone, pickup or delivery and the item ids and quantities to `POST /api/orders`.
4. The server validates everything, looks up the real prices in the database, adds them up, saves the order and its items in one transaction, and returns an order number like GG1001.
5. The customer can track it. The shop owner sees it in the dashboard and changes its status.

## File by file
| File | Job |
|---|---|
| `public/index.html` | Page structure: header, hero, menu, assistant, about, tracking, contact, cart dialog |
| `public/styles.css` | Colours, layout, responsive rules |
| `public/app.js` | Menu, filters, cart, checkout, tracking, assistant, contact form |
| `public/admin.html`, `admin.js`, `admin.css` | Dashboard |
| `server/index.js` | Routes, validation, login, security, serving pages |
| `server/db.js` | Connects to PostgreSQL and creates tables |
| `server/seed.js` | The sample menu |
| `server/assistant.js` | Suggestion logic and optional AI call |
| `tests/api.test.js` | Checks the server automatically |
| `docs/PHOTOS.md` | How to add real photos |

## Questions you may be asked
**Why Node.js and Express?** JavaScript on both sides, so one language for the whole project. Express is the simplest widely used server library.

**Why PostgreSQL?** Orders need a real, reliable database with transactions. Neon gives a free hosted one. For local work, PGlite runs the same SQL without installing anything.

**Why not trust prices from the browser?** Anyone can edit browser code and send a price of 1 rupee. So the browser sends only product ids and quantities, and the server uses prices from the database. A test proves this.

**How is the admin protected?** A password stored in an environment variable (not in the code). After login the server gives a signed cookie that JavaScript cannot read and other sites cannot send. Login attempts are rate limited.

**What is SQL injection and how did you avoid it?** Attackers type SQL into form fields. All queries here use placeholders like `$1`, so input is always treated as data. There is a test for it.

**What is XSS and how did you avoid it?** Injecting script through text such as a customer name. The pages insert text with `textContent`, and the Content-Security-Policy blocks inline scripts.

**Where is the AI?** I used an AI assistant to plan, write and test the code. In the product, the "Not sure what to order?" assistant ranks menu items from your text and, when an API key is set, an AI model writes the reply. I tested the local part and the interface; the live AI call needs a key.

**What did you test?** 20 automated API tests (on two database engines), a browser test of the full customer and admin journey, three screen sizes, and Lighthouse for performance, accessibility and SEO.

**What would you improve next?** Online payment, customer accounts, SMS or WhatsApp order alerts, product photos uploaded by the owner, and delivery charges by distance.

**How do the product photos work?** The owner uploads a photo in the dashboard. The browser shrinks it, the server checks that it is really a JPEG, PNG or WebP by reading its first bytes, and stores it in the database. The shop then serves it from `/api/products/ID/image`. Until a photo exists, a placeholder illustration is shown.

**Why is it a demo business?** The brief allows choosing a business. This one is fictional, so no real shop's data is used. The code can be reused for a real shop by changing the seed data and settings.
