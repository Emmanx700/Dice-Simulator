"use strict";
// Navigation between sections + light/dark theme. Loaded last so every section can listen for "viewchange".
(function () {
  const views = { lab: document.getElementById("labView"), games: document.getElementById("gamesView"), settings: document.getElementById("settingsView"), solo: document.getElementById("soloView"), online: document.getElementById("onlineView") };
  const tabs = Array.from(document.querySelectorAll(".tab[data-view]"));
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

  function show(view) {
    if (!views[view]) view = "lab";
    document.body.dataset.mode = view;
    Object.keys(views).forEach(k => { views[k].hidden = k !== view; });
    tabs.forEach(t => { const on = t.dataset.view === view; t.classList.toggle("active", on); t.setAttribute("aria-current", on ? "page" : "false"); });
    store("diceView", view);
    document.dispatchEvent(new CustomEvent("viewchange", { detail: view }));
  }
  tabs.forEach(t => t.addEventListener("click", () => show(t.dataset.view)));

  // ----- theme -----
  const themeBtn = document.getElementById("themeBtn");
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeBtn.textContent = theme === "light" ? "☀️" : "🌙";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "light" ? "#eef0fa" : "#1b1f3a";
    document.dispatchEvent(new CustomEvent("themechange", { detail: theme }));
  }
  themeBtn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    store("diceTheme", next); applyTheme(next);
  });
  applyTheme(read("diceTheme") || (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));

  show(read("diceView") || "lab");
})();
