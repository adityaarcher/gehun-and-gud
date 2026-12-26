// Shop settings. Everything can be overridden with environment variables.
module.exports = {
  shopName: process.env.SHOP_NAME || "Gehun & Gud Bakehouse",
  whatsapp: (process.env.WHATSAPP_NUMBER || "916364710983").replace(/\D/g, ""),
  siteUrl: (process.env.SITE_URL || "").replace(/\/$/, ""),
  categories: ["Breads", "Biscuits and rusks", "Cakes and pastries", "Savoury bakes"],
  statuses: ["new", "preparing", "ready", "completed", "cancelled"],
  hours: "7 am to 8 pm, all days",
  address: "Sample address, Ghaziabad",
};
