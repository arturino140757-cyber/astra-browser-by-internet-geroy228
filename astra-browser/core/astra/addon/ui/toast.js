"use strict";
let toastTimer;
function toast(text) {
  document.querySelector(".toast")?.remove(); clearTimeout(toastTimer);
  document.body.append(el("div", { className: "toast", role: "status", textContent: text }));
  toastTimer = setTimeout(() => document.querySelector(".toast")?.remove(), 3500);
}
/* Любая ошибка кнопки видна пользователю, а не теряется в консоли. */
const act = fn => async event => { try { await fn(event); } catch (ex) { toast(ex.message || String(ex)); } };
