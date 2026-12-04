// WhatsApp Web removes ?phone=...&text=... from the address as soon as the chat opens, sometimes before
// content_whatsapp.js runs. Kept here, at the very start of the page, for that script.
window.__cpWhatsAppQuery = window.location.search;
