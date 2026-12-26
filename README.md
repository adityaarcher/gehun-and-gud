# Gehun & Gud Bakehouse (demo)

A full-stack online bakery shop built as a Vibe Coding internship project by Aditya Mishra for Shrivastav Web Studio,
using HTML, CSS, JavaScript, Node.js, PostgreSQL and AI-assisted coding.
The business, products, prices and address are sample data.

## What it does
**Customers**
- Browse 15 products in 4 categories, with photos, descriptions, prices, search and category filters
- Add to cart (saved in the browser), choose pickup or delivery, place an order, get an order number
- Send the order summary on WhatsApp, and track the order with order number + mobile number
- "Not sure what to order?" assistant that suggests items for an occasion or budget
- Contact form (messages are saved) and a WhatsApp button
- Oven timetable that highlights the latest batch (India time)

**Shop owner (`/admin`, password protected)**
- Overview: orders and sales today, new orders waiting, best sellers
- Orders: list, filter by status, view details, change status (new, preparing, ready, completed, cancelled), CSV export
- Products: add, edit, hide from the shop, delete, and upload a new photo for each product
- Customer messages: read and mark as handled

## Tech
| Part | Technology |
|---|---|
| Front end | HTML, CSS, vanilla JavaScript (no framework, no build step) |
| Back end | Node.js 20+, Express |
| Database | PostgreSQL. Local development uses PGlite (PostgreSQL inside Node, no install). Production uses a real PostgreSQL URL (Neon) |
| Security | Helmet headers with a strict Content-Security-Policy, rate limits, signed httpOnly session cookie, server-side validation, parameterised SQL |
| Tests | Node's built-in test runner, 20 API tests, run on both database engines |
| Hosting | Render (web service) + Neon (database), both free plans |

## Run it on your computer
```bash
npm install
ADMIN_PASSWORD=choose-a-password npm start     # Windows PowerShell: $env:ADMIN_PASSWORD="choose-a-password"; npm start
```
Open http://localhost:3000 for the shop and http://localhost:3000/admin for the dashboard.
Without `ADMIN_PASSWORD` the server prints a random temporary one. Data is saved in the `data` folder.

Run the tests: `npm test`.
Test on real PostgreSQL: `TEST_DATABASE_URL=postgres://user:pass@localhost:5432/dbname npm test`.

## Project structure
```
server/index.js      Express app: public API, admin API, security, pages
server/db.js         Database layer (PostgreSQL or PGlite), tables, seeding
server/seed.js       The 15 sample products
server/assistant.js  Recommender + optional AI reply
server/config.js     Shop name, categories, statuses, WhatsApp number
public/              Website files (index.html, styles.css, app.js) and admin (admin.html, admin.js)
public/images/products/   Product images (.jpg) plus placeholder illustrations (.svg) used only if an image is missing. See docs/PHOTOS.md
tests/api.test.js    Automated tests
docs/                DEPLOY.md (go live), PHOTOS.md (add real photos), EXPLAIN.md (how it works, for presentations)
render.yaml          One-click deploy settings for Render
```

## Database tables
`products` (menu), `product_images` (uploaded photos), `orders` (customer, type, total, status), `order_items` (what was bought, with the name and price at the time), `enquiries` (contact messages).

## API summary
| Method and path | Purpose |
|---|---|
| GET `/api/products`, `/api/config` | Menu and shop settings |
| POST `/api/orders` | Place an order. Prices are calculated on the server |
| GET `/api/orders/track?code=&phone=` | Order status (needs both) |
| POST `/api/enquiries` | Contact message |
| POST `/api/assistant` | Suggestions for an occasion or budget |
| POST `/api/admin/login`, `/logout` | Admin session |
| GET `/api/admin/stats`, `/orders`, `/orders.csv`, `/products`, `/enquiries` | Admin data |
| PATCH `/api/admin/orders/:id` | Change order status |
| POST, PUT, DELETE `/api/admin/products` | Manage products |
| PUT `/api/admin/products/:id/image` | Upload a product photo (JPEG, PNG or WebP, checked by file signature) |
| GET `/api/products/:id/image` | Serve an uploaded photo |

## Security notes
- Cart prices are never trusted: the server reads prices from the database.
- All SQL uses parameters, so input cannot change a query.
- Text from users is shown with `textContent`, so it cannot inject HTML. The page also blocks inline scripts with a Content-Security-Policy.
- Admin login is rate limited, uses a signed `HttpOnly`, `SameSite=Strict` cookie, and compares passwords in constant time.
- Write requests must be JSON, which blocks cross-site form posts.
- CSV export neutralises spreadsheet formulas.
- Photo uploads are admin only, limited to 1.5 MB, and checked by file signature, not just by name.
- Secrets (`ADMIN_PASSWORD`, `DATABASE_URL`, `GEMINI_API_KEY`) live only in environment variables, never in the code.

## The AI feature
"Not sure what to order?" always works with a local recommender that reads the occasion, tastes and budget in the text
(for example "birthday for kids" or "tea snack under 100") and ranks menu items.
If the server has a `GEMINI_API_KEY`, an AI model also writes the short friendly reply, using the live menu as its only source.
If the key is missing or the AI service fails, the page falls back to the local reply. The AI path needs a key and internet access,
so it was not run in the automated tests; the local path is fully tested.

## Product images
The 15 product images in `public/images/products/` are food images supplied by the project author, cropped from one sheet and resized for fast loading.
If an image file is missing, the shop shows the placeholder illustration with the same name (made by `scripts/make_images.py`).
The owner can replace any image from the admin dashboard, and `docs/PHOTOS.md` explains both ways to do it and lists the credits.

## Limits (honest list)
- Demo data, so no real payments. Customers pay at pickup or delivery. Online payment is a future improvement.
- Customers have no accounts. Orders are tracked with order number + mobile number.
- Free hosting sleeps when idle, so the first visit can take up to a minute.

## Going live
See [docs/DEPLOY.md](docs/DEPLOY.md). To understand or present the code, see [docs/EXPLAIN.md](docs/EXPLAIN.md).
Planning notes: [week1-planning.md](week1-planning.md).

## AI-assisted development log
1. Version 1 (Weeks 1 and 2): one-page responsive site with WhatsApp enquiry form, built with an AI assistant from the internship guidelines.
2. Version 2: after supervisor feedback, extended to a full-stack shop (products, cart, orders, admin, database, assistant, tests).
Every file was run, tested and reviewed before submission.
