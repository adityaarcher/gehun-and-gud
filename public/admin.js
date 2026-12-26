"use strict";
// Admin dashboard. Everything from the server is inserted with textContent.
const $ = (s, r = document) => r.querySelector(s);
const rupees = (n) => `₹${n}`;
const when = (iso) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const STATUSES = ["new", "preparing", "ready", "completed", "cancelled"];
const CATEGORIES = ["Breads", "Biscuits and rusks", "Cakes and pastries", "Savoury bakes"];
let products = [];
let editingId = null;
let timer = null;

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

class AuthError extends Error {}
async function api(path, options = {}) {
  const res = await fetch(path, {
    method: options.method || "GET",
    headers: options.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (res.status === 401 && path !== "/api/admin/login") throw new AuthError("Please log in.");
  if (!res.ok) throw new Error((data && data.error) || "Something went wrong.");
  return data;
}

function showLogin() {
  clearInterval(timer);
  $("#login").hidden = false;
  $("#app").hidden = true;
  $("#logout").hidden = true;
  $("#password").focus();
}
function guard(fn) {
  return async (...args) => {
    try { $("#app-error").textContent = ""; await fn(...args); }
    catch (e) { if (e instanceof AuthError) showLogin(); else $("#app-error").textContent = e.message; }
  };
}

// ----- tabs -----
const TABS = ["overview", "orders", "products", "messages"];
function selectTab(name) {
  for (const t of TABS) {
    $(`#tab-${t}`).setAttribute("aria-selected", String(t === name));
    $(`#view-${t}`).hidden = t !== name;
  }
  load[name]();
}

// ----- loaders -----
const load = {
  overview: guard(async () => {
    const s = await api("/api/admin/stats");
    const cards = [["Orders today", s.today_orders], ["Sales today", rupees(s.today_revenue)], ["New orders waiting", s.new_orders],
      ["All orders", s.orders], ["Total sales", rupees(s.revenue)], ["Products", s.products], ["Open messages", s.open_enquiries]];
    $("#stats").replaceChildren(...cards.map(([label, value]) => h("div", { class: "stat" }, h("strong", {}, value), label)));
    $("#top-list").replaceChildren(...(s.top.length ? s.top.map((t) => h("li", {}, `${t.name}: ${t.qty} sold`)) : [h("li", {}, "No sales yet.")]));
    setPill("#new-pill", s.new_orders);
    setPill("#msg-pill", s.open_enquiries);
  }),
  orders: guard(async () => {
    const status = $("#status-filter").value;
    const rows = await api(`/api/admin/orders${status ? `?status=${status}` : ""}`);
    $("#orders-empty").hidden = rows.length > 0;
    $("#orders-body").replaceChildren(...rows.map((o) => h("tr", {},
      h("td", {}, h("strong", {}, o.code)),
      h("td", {}, when(o.created_at)),
      h("td", {}, `${o.customer_name}, ${o.phone}`),
      h("td", {}, o.fulfilment === "delivery" ? "Delivery" : "Pickup"),
      h("td", {}, o.item_count),
      h("td", {}, rupees(o.total)),
      h("td", {}, statusSelect(o)),
      h("td", {}, h("button", { class: "btn small ghost", type: "button", onclick: () => viewOrder(o.id) }, "View")))));
  }),
  products: guard(async () => {
    products = await api("/api/admin/products");
    $("#products-body").replaceChildren(...products.map((p) => h("tr", {},
      h("td", {}, p.image ? h("img", { src: p.image, alt: "" }) : ""),
      h("td", {}, h("strong", {}, p.name), h("br"), `${p.unit}`),
      h("td", {}, p.category),
      h("td", {}, rupees(p.price)),
      h("td", {}, h("input", { type: "checkbox", checked: p.available, "aria-label": `${p.name} on sale`, onchange: (e) => toggleAvailable(p, e.target) })),
      h("td", {}, h("button", { class: "btn small ghost", type: "button", onclick: () => openProduct(p) }, "Edit"), " ",
        h("button", { class: "btn small danger", type: "button", onclick: () => removeProduct(p) }, "Delete")))));
  }),
  messages: guard(async () => {
    const rows = await api("/api/admin/enquiries");
    $("#messages-empty").hidden = rows.length > 0;
    $("#messages-list").replaceChildren(...rows.map((m) => h("li", { class: m.handled ? "handled" : "" },
      h("p", {}, h("strong", {}, m.name), `, ${m.phone}, ${when(m.created_at)}`),
      h("p", {}, `Topic: ${m.topic || "none"}`),
      h("p", {}, m.message),
      h("button", { class: "btn small ghost", type: "button", onclick: guard(async () => { await api(`/api/admin/enquiries/${m.id}`, { method: "PATCH", body: { handled: !m.handled } }); load.messages(); }) }, m.handled ? "Mark as open" : "Mark as handled"))));
    setPill("#msg-pill", rows.filter((m) => !m.handled).length);
  }),
};
function setPill(sel, n) { const el = $(sel); el.textContent = n; el.hidden = !n; }

// ----- orders -----
function statusSelect(o) {
  const sel = h("select", { "aria-label": `Status of ${o.code}` }, ...STATUSES.map((s) => h("option", { value: s, selected: s === o.status }, s[0].toUpperCase() + s.slice(1))));
  sel.addEventListener("change", guard(async () => {
    try { await api(`/api/admin/orders/${o.id}`, { method: "PATCH", body: { status: sel.value } }); load.overview(); }
    catch (e) { sel.value = o.status; throw e; }
  }));
  return sel;
}
const viewOrder = guard(async (id) => {
  const o = await api(`/api/admin/orders/${id}`);
  $("#od-title").textContent = `Order ${o.code}`;
  $("#od-body").replaceChildren(h("div", { class: "detail" },
    h("p", {}, h("strong", {}, "Customer: "), `${o.customer_name}, ${o.phone}`),
    h("p", {}, h("strong", {}, "Placed: "), when(o.created_at)),
    h("p", {}, h("strong", {}, o.fulfilment === "delivery" ? "Deliver to: " : "Pickup at shop"), o.fulfilment === "delivery" ? o.address : ""),
    o.notes ? h("p", {}, h("strong", {}, "Notes: "), o.notes) : null,
    h("ul", {}, ...o.items.map((i) => h("li", {}, `${i.qty} × ${i.name} at ${rupees(i.price)}`))),
    h("p", {}, h("strong", {}, `Total: ${rupees(o.total)}`), `, status: ${o.status}`),
    h("p", {}, h("a", { class: "btn small leaf", target: "_blank", rel: "noopener", href: `https://wa.me/91${o.phone}?text=${encodeURIComponent(`Hello ${o.customer_name}, this is Gehun & Gud about your order ${o.code}.`)}` }, "Message on WhatsApp"))));
  $("#order-dialog").showModal();
});

// ----- products -----
const toggleAvailable = guard(async (p, box) => {
  try { await api(`/api/admin/products/${p.id}`, { method: "PUT", body: { ...p, available: box.checked } }); p.available = box.checked; }
  catch (e) { box.checked = p.available; throw e; }
});
const removeProduct = guard(async (p) => {
  if (!confirm(`Delete ${p.name}? Past orders keep their item names. To hide it instead, untick "On sale".`)) return;
  await api(`/api/admin/products/${p.id}`, { method: "DELETE" });
  load.products();
});
function openProduct(p) {
  editingId = p ? p.id : null;
  $("#pd-title").textContent = p ? "Edit product" : "Add product";
  $("#p-name").value = p ? p.name : "";
  $("#p-category").value = p ? p.category : CATEGORIES[0];
  $("#p-desc").value = p ? p.description : "";
  $("#p-price").value = p ? p.price : "";
  $("#p-unit").value = p ? p.unit : "";
  $("#p-image").value = p ? p.image : "";
  $("#p-tags").value = p ? p.tags : "";
  $("#p-available").checked = p ? p.available : true;
  $("#p-notice").checked = p ? p.notice : false;
  $("#p-err").textContent = "";
  $("#p-photo").value = "";
  $("#product-dialog").showModal();
}
async function resizeToJpeg(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("Could not read that photo."))), "image/jpeg", 0.85));
}
async function uploadPhoto(id, file) {
  let blob;
  try { blob = await resizeToJpeg(file); } catch { throw new Error("Could not read that photo. Try a JPEG or PNG file."); }
  const res = await fetch(`/api/admin/products/${id}/image`, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: blob });
  if (res.status === 401) throw new AuthError("Please log in.");
  if (!res.ok) { let m = "Photo upload failed."; try { m = (await res.json()).error || m; } catch { /* ignore */ } throw new Error(m); }
}
async function saveProduct(event) {
  event.preventDefault();
  const body = {
    name: $("#p-name").value, category: $("#p-category").value, description: $("#p-desc").value,
    price: Number($("#p-price").value), unit: $("#p-unit").value, image: $("#p-image").value, tags: $("#p-tags").value,
    available: $("#p-available").checked, notice: $("#p-notice").checked,
  };
  try {
    const saved = await api(editingId ? `/api/admin/products/${editingId}` : "/api/admin/products", { method: editingId ? "PUT" : "POST", body });
    const photo = $("#p-photo").files[0];
    if (photo) {
      try { await uploadPhoto(saved.id, photo); }
      catch (e) { editingId = saved.id; load.products(); $("#p-err").textContent = `Product saved, but the photo failed: ${e.message}`; return; }
    }
    $("#product-dialog").close();
    load.products();
  } catch (e) {
    if (e instanceof AuthError) { $("#product-dialog").close(); showLogin(); } else $("#p-err").textContent = e.message;
  }
}

// ----- start -----
async function enter() {
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#logout").hidden = false;
  selectTab("overview");
  clearInterval(timer);
  timer = setInterval(() => {
    if (!$("#view-orders").hidden) load.orders();
    if (!$("#view-overview").hidden) load.overview();
  }, 30000);
}

async function start() {
  $("#p-category").replaceChildren(...CATEGORIES.map((c) => h("option", { value: c }, c)));
  TABS.forEach((t) => $(`#tab-${t}`).addEventListener("click", () => selectTab(t)));
  $("#status-filter").addEventListener("change", load.orders);
  $("#add-product").addEventListener("click", () => openProduct(null));
  $("#product-form").addEventListener("submit", saveProduct);
  document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));
  document.querySelectorAll("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));
  $("#logout").addEventListener("click", async () => { try { await api("/api/admin/logout", { method: "POST", body: {} }); } catch { /* ignore */ } showLogin(); });
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#login-err").textContent = "";
    try {
      await api("/api/admin/login", { method: "POST", body: { password: $("#password").value } });
      $("#password").value = "";
      enter();
    } catch (err) { $("#login-err").textContent = err.message; }
  });
  try { await api("/api/admin/me"); enter(); } catch { showLogin(); }
}
start();
