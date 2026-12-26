"use strict";
// Storefront: menu, cart, checkout, order tracking, baker's assistant, enquiry form.
// All text from the server is inserted with textContent (never innerHTML), so it cannot inject markup.

const $ = (sel, root = document) => root.querySelector(sel);
const rupees = (n) => `₹${n}`;
const state = { products: [], cart: new Map(), category: "All", query: "", config: { whatsapp: "916364710983", categories: [] } };

function h(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: options.body ? { "content-type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new Error((data && data.error) || "Something went wrong. Please try again.");
  return data;
}

let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

// ---------- oven timetable ----------
function showLatestBatch() {
  const now = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date());
  const rows = [...document.querySelectorAll("#timetable li")];
  rows.forEach((r) => r.classList.remove("now"));
  const status = $("#oven-status");
  if (now < "07:00" || now >= "20:00") { status.textContent = "Closed now. The first batch is at 7:00 am."; return; }
  const latest = rows.filter((r) => r.dataset.time <= now).pop();
  latest.classList.add("now");
  status.textContent = "Highlighted: the latest batch out of the oven.";
}

// ---------- cart ----------
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("gg_cart") || "[]");
    for (const [id, qty] of saved) if (Number.isInteger(id) && Number.isInteger(qty) && qty > 0) state.cart.set(id, Math.min(qty, 20));
  } catch { /* storage unavailable */ }
}
function saveCart() {
  try { localStorage.setItem("gg_cart", JSON.stringify([...state.cart])); } catch { /* ignore */ }
}
const product = (id) => state.products.find((p) => p.id === id);
const cartLines = () => [...state.cart].map(([id, qty]) => ({ p: product(id), qty })).filter((l) => l.p);
const cartTotal = () => cartLines().reduce((s, l) => s + l.p.price * l.qty, 0);

function setQty(id, qty, focusAfter) {
  const next = Math.max(0, Math.min(20, qty));
  if (next === 0) state.cart.delete(id); else state.cart.set(id, next);
  saveCart();
  refreshBuy(id, focusAfter);
  renderCart();
}

function updateBadge() {
  const n = cartLines().reduce((s, l) => s + l.qty, 0);
  $("#cart-count").textContent = n;
  const btn = $("#cart-open");
  btn.classList.add("bump");
  setTimeout(() => btn.classList.remove("bump"), 300);
}

function stepper(p, onChange) {
  const qty = state.cart.get(p.id) || 0;
  return h("div", { class: "stepper" },
    h("button", { type: "button", "aria-label": `Remove one ${p.name}`, "data-act": "dec", onclick: () => onChange(qty - 1, "dec") }, "−"),
    h("span", { "aria-live": "polite" }, qty),
    h("button", { type: "button", "aria-label": `Add one more ${p.name}`, "data-act": "inc", onclick: () => onChange(qty + 1, "inc") }, "+"));
}

function buyArea(p) {
  const qty = state.cart.get(p.id) || 0;
  return [
    h("span", { class: "price" }, rupees(p.price)),
    qty
      ? stepper(p, (q, act) => setQty(p.id, q, act))
      : h("button", { class: "btn small", type: "button", "data-act": "add", "aria-label": `Add ${p.name} to cart`, onclick: () => { setQty(p.id, 1, "inc"); toast(`${p.name} added`); } }, "Add to cart"),
  ];
}

function refreshBuy(id, focusAfter) {
  const p = product(id);
  document.querySelectorAll(`[data-buy="${id}"]`).forEach((box) => {
    const hadFocus = box.contains(document.activeElement);
    box.replaceChildren(...buyArea(p));
    if (hadFocus || focusAfter) {
      const target = box.querySelector(`[data-act="${focusAfter === "dec" ? "dec" : "inc"}"]`) || box.querySelector("button");
      if (hadFocus && target) target.focus();
    }
  });
}

// ---------- menu ----------
function card(p, compact = false) {
  if (compact) {
    return h("div", { class: "mini" },
      h("img", { src: p.image, alt: p.name, loading: "lazy", width: "400", height: "300" }),
      h("div", {}, h("h3", {}, p.name), h("p", {}, `${p.unit} · ${rupees(p.price)}`), p.notice ? h("span", { class: "tag" }, "Order a day ahead") : null),
      h("div", { class: "buy", "data-buy": p.id }, ...buyArea(p)));
  }
  return h("article", { class: "card" },
    h("img", { src: p.image, alt: p.name, loading: "lazy", width: "400", height: "300" }),
    h("div", { class: "card-body" },
      h("h3", {}, p.name),
      h("p", { class: "meta" }, `${p.unit} · ${p.category}`),
      h("p", { class: "desc" }, p.description),
      p.notice ? h("p", { class: "badge" }, "Order a day ahead") : null,
      h("div", { class: "buy", "data-buy": p.id }, ...buyArea(p))));
}

function renderMenu() {
  const q = state.query.trim().toLowerCase();
  const list = state.products.filter((p) =>
    (state.category === "All" || p.category === state.category) &&
    (!q || `${p.name} ${p.description} ${p.category} ${p.tags}`.toLowerCase().includes(q)));
  $("#products").replaceChildren(...list.map((p) => card(p)));
  $("#empty").hidden = list.length > 0;
  $("#result-count").textContent = `${list.length} items shown`;
}

function renderTabs() {
  const names = ["All", ...state.config.categories];
  $("#tabs").replaceChildren(...names.map((n) =>
    h("button", { type: "button", "aria-pressed": String(n === state.category), onclick: () => { state.category = n; renderTabs(); renderMenu(); } }, n)));
}

// ---------- cart drawer ----------
const dlg = () => $("#cart");

function renderCart() {
  const lines = cartLines();
  updateBadge();
  const hasItems = lines.length > 0;
  $("#cart-empty").hidden = hasItems;
  $("#cart-total-row").hidden = !hasItems;
  $("#order-form").hidden = !hasItems;
  $("#notice-note").hidden = !lines.some((l) => l.p.notice);
  $("#cart-total").textContent = rupees(cartTotal());
  $("#cart-list").replaceChildren(...lines.map(({ p, qty }) =>
    h("li", {},
      h("div", {}, h("div", { class: "line-name" }, p.name), h("div", { class: "line-sub" }, `${rupees(p.price)} · ${p.unit}`)),
      h("div", { class: "line-total" }, rupees(p.price * qty)),
      stepper(p, (q, act) => { setQty(p.id, q, act); }),
      h("button", { class: "link-btn", type: "button", "aria-label": `Remove ${p.name} from cart`, onclick: () => setQty(p.id, 0) }, "Remove"))));
}

function openCart() {
  $("#cart-view").hidden = false;
  $("#done-view").hidden = true;
  renderCart();
  if (!dlg().open) dlg().showModal();
}

function fieldCheck(input, errId, message, valid) {
  input.setAttribute("aria-invalid", String(!valid));
  $(`#${errId}`).textContent = valid ? "" : message;
  return valid;
}
const phoneOk = (v) => /^[6-9]\d{9}$/.test(v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""));
const PHONE_MSG = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";

async function submitOrder(event) {
  event.preventDefault();
  const name = $("#o-name"), phone = $("#o-phone"), address = $("#o-address");
  const delivery = $('input[name="fulfilment"]:checked').value === "delivery";
  const checks = [
    fieldCheck(name, "o-name-err", "Enter your name (at least 2 letters).", name.value.trim().length >= 2),
    fieldCheck(phone, "o-phone-err", PHONE_MSG, phoneOk(phone.value)),
    fieldCheck(address, "o-address-err", "Enter your full delivery address.", !delivery || address.value.trim().length >= 10),
  ];
  if (checks.includes(false)) { [name, phone, address].find((f) => f.getAttribute("aria-invalid") === "true").focus(); return; }

  const btn = $("#order-submit");
  btn.disabled = true;
  btn.textContent = "Placing order...";
  $("#order-error").textContent = "";
  try {
    const order = await api("/api/orders", { method: "POST", body: {
      name: name.value, phone: phone.value, fulfilment: delivery ? "delivery" : "pickup",
      address: address.value, notes: $("#o-notes").value,
      items: [...state.cart].map(([id, qty]) => ({ id, qty })),
    } });
    showDone(order, { name: name.value.trim(), delivery, address: address.value.trim() });
    for (const id of [...state.cart.keys()]) { state.cart.delete(id); refreshBuy(id); }
    saveCart();
    updateBadge();
    $("#order-form").reset();
    $("#address-wrap").hidden = true;
  } catch (err) {
    $("#order-error").textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Place order";
  }
}

function showDone(order, who) {
  $("#cart-view").hidden = true;
  $("#done-view").hidden = false;
  $("#done-code").textContent = order.code;
  $("#done-total").textContent = rupees(order.total);
  $("#done-list").replaceChildren(...order.items.map((i) =>
    h("li", {}, h("div", { class: "line-name" }, `${i.name} × ${i.qty}`), h("div", { class: "line-total" }, rupees(i.price * i.qty)))));
  const text = `Hello, I placed order ${order.code} (${who.delivery ? "delivery" : "pickup"}).\n` +
    order.items.map((i) => `${i.qty} x ${i.name}`).join("\n") + `\nTotal: ${rupees(order.total)}\nName: ${who.name}` +
    (who.delivery ? `\nAddress: ${who.address}` : "");
  $("#done-wa").href = `https://wa.me/${state.config.whatsapp}?text=${encodeURIComponent(text)}`;
  $("#t-code").value = order.code;
  dlg().scrollTop = 0;
  $(".done-title").setAttribute("tabindex", "-1");
  $(".done-title").focus();
}

// ---------- tracking ----------
const STEPS = [["new", "Order received"], ["preparing", "Being prepared"], ["ready", "Ready for pickup or delivery"], ["completed", "Completed"]];
async function trackOrder(event) {
  event.preventDefault();
  const code = $("#t-code"), phone = $("#t-phone"), err = $("#t-err"), out = $("#t-out");
  out.replaceChildren();
  err.textContent = "";
  if (!code.value.trim() || !phoneOk(phone.value)) { err.textContent = "Enter your order number and a valid 10-digit mobile number."; return; }
  try {
    const o = await api(`/api/orders/track?code=${encodeURIComponent(code.value.trim())}&phone=${encodeURIComponent(phone.value.trim())}`);
    const at = STEPS.findIndex(([k]) => k === o.status);
    const items = o.status === "cancelled"
      ? [h("li", { class: "cancelled" }, "This order was cancelled. Please contact us if this is a mistake.")]
      : STEPS.map(([, label], i) => h("li", { class: i < at ? "done" : i === at ? "current" : "" }, label));
    out.replaceChildren(
      h("h3", {}, `Order ${o.code}`),
      h("ul", { class: "status-list" }, ...items),
      h("p", {}, o.items.map((i) => `${i.qty} × ${i.name}`).join(", ") + `. Total ${rupees(o.total)}.`));
  } catch (e) {
    err.textContent = e.message;
  }
}

// ---------- baker's assistant ----------
async function askAssistant(event) {
  event.preventDefault();
  const q = $("#assist-q").value.trim();
  const out = $("#assist-out"), cards = $("#assist-cards");
  if (q.length < 3) { out.textContent = "Tell us the occasion, a taste or a budget."; return; }
  out.textContent = "Thinking...";
  cards.replaceChildren();
  try {
    const r = await api("/api/assistant", { method: "POST", body: { message: q } });
    out.textContent = r.reply + (r.mode === "ai" ? " (AI-written reply)" : "");
    cards.replaceChildren(...r.suggestions.map((s) => card(product(s.id) || s, true)));
  } catch (e) {
    out.textContent = e.message;
  }
}

// ---------- contact form ----------
async function sendEnquiry(event) {
  event.preventDefault();
  const name = $("#name"), phone = $("#phone"), message = $("#message");
  const checks = [
    fieldCheck(name, "name-err", "Enter your name (at least 2 letters).", name.value.trim().length >= 2),
    fieldCheck(phone, "phone-err", PHONE_MSG, phoneOk(phone.value)),
    fieldCheck(message, "message-err", "Tell us what you would like.", message.value.trim().length >= 3),
  ];
  const status = $("#form-status");
  if (checks.includes(false)) { [name, phone, message].find((f) => f.getAttribute("aria-invalid") === "true").focus(); return; }
  try {
    await api("/api/enquiries", { method: "POST", body: { name: name.value, phone: phone.value, topic: $("#topic").value, message: message.value } });
    status.textContent = "Message sent. We will call you back soon.";
    event.target.reset();
  } catch (e) {
    status.textContent = e.message;
  }
}

// ---------- start ----------
async function start() {
  showLatestBatch();
  setInterval(showLatestBatch, 60000);
  loadCart();
  try {
    const [config, products] = await Promise.all([api("/api/config"), api("/api/products")]);
    state.config = config;
    state.products = products;
    for (const id of [...state.cart.keys()]) if (!product(id)) state.cart.delete(id);
    $("#wa-direct").href = `https://wa.me/${config.whatsapp}?text=${encodeURIComponent("Hello, I have a question about an order.")}`;
    renderTabs();
    renderMenu();
  } catch {
    $("#load-error").hidden = false;
  }
  $("#products").setAttribute("aria-busy", "false");
  renderCart();

  $("#search").addEventListener("input", (e) => { state.query = e.target.value; renderMenu(); });
  $("#cart-open").addEventListener("click", openCart);
  $("#cart-close").addEventListener("click", () => dlg().close());
  $("#done-close").addEventListener("click", () => { dlg().close(); $("#menu").scrollIntoView(); });
  dlg().addEventListener("click", (e) => { if (e.target === dlg()) dlg().close(); });
  document.querySelectorAll('input[name="fulfilment"]').forEach((r) => r.addEventListener("change", () => {
    $("#address-wrap").hidden = $('input[name="fulfilment"]:checked').value !== "delivery";
  }));
  $("#order-form").addEventListener("submit", submitOrder);
  $("#track-form").addEventListener("submit", trackOrder);
  $("#assist-form").addEventListener("submit", askAssistant);
  $("#enquiry").addEventListener("submit", sendEnquiry);
}
start();
