// Put the shop's number here with country code, digits only (example format: 91XXXXXXXXXX).
// Every WhatsApp button and the enquiry form send to this number.
const WHATSAPP_NUMBER = "916364710983";

const waLink = (text) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

document.getElementById("wa-direct").href = waLink("Hello, I have a question about an order.");

// Oven timetable: highlight the most recent batch, using India time.
function showLatestBatch() {
  const now = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata",
  }).format(new Date());
  const rows = [...document.querySelectorAll("#timetable li")];
  rows.forEach((row) => row.classList.remove("now"));

  const status = document.getElementById("oven-status");
  const open = now >= "07:00" && now < "20:00";
  if (!open) {
    status.textContent = "Closed now. The first batch is at 7:00 am.";
    return;
  }
  const latest = rows.filter((row) => row.dataset.time <= now).pop();
  latest.classList.add("now");
  status.textContent = "Highlighted: the latest batch out of the oven.";
}
showLatestBatch();
setInterval(showLatestBatch, 60000);

// Enquiry form: validate, then hand the message to WhatsApp.
const form = document.getElementById("enquiry");
const messages = {
  name: "Enter your name (at least 2 letters).",
  phone: "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.",
  message: "Tell us what you would like.",
};

function check(field) {
  const valid = field.checkValidity() && field.value.trim() !== "";
  field.setAttribute("aria-invalid", String(!valid));
  document.getElementById(`${field.id}-err`).textContent = valid ? "" : messages[field.id];
  return valid;
}

Object.keys(messages).forEach((id) => {
  const field = document.getElementById(id);
  field.addEventListener("input", () => {
    if (field.getAttribute("aria-invalid") === "true") check(field);
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const invalid = Object.keys(messages)
    .map((id) => document.getElementById(id))
    .filter((field) => !check(field));
  if (invalid.length) {
    invalid[0].focus();
    return;
  }
  const data = new FormData(form);
  const url = waLink(
    `Hello, I am ${data.get("name").trim()} (${data.get("phone")}).\n` +
    `Enquiry: ${data.get("item")}\n${data.get("message").trim()}`
  );
  window.open(url, "_blank", "noopener");

  const status = document.getElementById("form-status");
  status.textContent = "Press send in WhatsApp to finish. ";
  const link = Object.assign(document.createElement("a"), {
    href: url, target: "_blank", rel: "noopener", textContent: "Open WhatsApp again",
  });
  status.append(link);
});
