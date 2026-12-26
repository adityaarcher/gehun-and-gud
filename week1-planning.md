# Planning document

## Week 1: onboarding, research and planning (version 1)

### Project brief (from the internship guidelines)
Build and deploy a responsive website for a business using HTML, CSS, JavaScript and AI-assisted coding.
It needs Home, About, Services and Contact sections, WhatsApp integration, a contact form,
basic SEO, testing, GitHub and a free live deployment.

### Chosen business
**Gehun & Gud Bakehouse**, a neighbourhood bakery. This is a fictional demo business made for learning.
All products, prices and timings are sample data.

### Business research (assumptions, not a field survey)
| Question | Working answer |
|---|---|
| Who visits? | Families, students and office-goers who live nearby |
| What do they want to know? | What is baked, when it is fresh, the price, how to order |
| Which device? | Mostly phones, so design for mobile first |
| How do they order? | A WhatsApp message is the easiest |

### Version 1 goals
1. A visitor can see what is fresh and when.
2. A visitor can send an order enquiry on WhatsApp in under a minute.
3. The page loads fast and is readable on any screen.

## Version 2 plan (after supervisor feedback)

The supervisor asked for a more professional, real-world shop. Feedback and what was done:

| Feedback | Plan |
|---|---|
| Improve design and user experience | Category tabs, search, product cards, cart drawer, toasts, clear forms and errors |
| More products with images, descriptions, categories and prices | 15 products in 4 categories, each with an original illustration |
| Backend with a database | Node.js + Express API, PostgreSQL database (4 tables) |
| Shopping cart and order management | Cart saved in the browser, checkout for pickup or delivery, order numbers, order tracking, status updates |
| Admin dashboard | Password-protected page: sales overview, orders with status, product add, edit, hide and delete, customer messages, CSV export |
| Mobile responsiveness and performance | Mobile-first CSS, no front-end framework, lazy-loaded images, tested at three screen sizes |
| AI-powered feature | "Not sure what to order?" assistant: local recommender, plus optional AI-written replies when an API key is set |

### Architecture
Browser (HTML, CSS, JavaScript) talks to an Express server over a JSON API. The server talks to PostgreSQL.
One service serves both the website and the API, so there is a single live link.

### Out of scope on purpose
Online payment (customers pay at pickup or delivery), customer accounts, and real delivery-fee logic.
These are listed as future improvements.
