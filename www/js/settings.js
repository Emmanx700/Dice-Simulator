"use strict";
// Personal settings. Loaded before the 3D engine so it can read window.DicePrefs.
(function () {
  const COLORS = { ivory: ["Ivory", 0xf4f1ea, "#1b1f3a"], ruby: ["Ruby", 0xb3193a, "#ffffff"], ocean: ["Ocean", 0x1565c0, "#ffffff"], forest: ["Forest", 0x1f7a4d, "#ffffff"], gold: ["Gold", 0xf2b51d, "#1b1f3a"] };
  const BACKS = { classic: "Classic", felt: "Green felt", wood: "Wood", space: "Space" };
  let s = { color: "ivory", back: "classic", speed: "1", vibrate: true, big: false };
  try { Object.assign(s, JSON.parse(localStorage.getItem("diceLook")) || {}); } catch (e) {}
  if (!COLORS[s.color]) s.color = "ivory";
  const $ = id => document.getElementById(id);
  function apply() {
    const c = COLORS[s.color];
    window.DicePrefs = { color: c[1], label: c[2], speed: Number(s.speed) || 1, vibrate: s.vibrate };
    document.documentElement.dataset.back = s.back;
    document.documentElement.classList.toggle("big", s.big);
    try { localStorage.setItem("diceLook", JSON.stringify(s)); } catch (e) {}
  }
  const fill = (id, list) => Object.entries(list).forEach(([k, v]) => $(id).add(new Option(Array.isArray(v) ? v[0] : v, k)));
  fill("setColor", COLORS); fill("setBack", BACKS);
  [["setColor", "color"], ["setBack", "back"], ["setSpeed", "speed"]].forEach(([id, k]) => { $(id).value = s[k]; $(id).onchange = e => { s[k] = e.target.value; apply(); }; });
  [["setVibrate", "vibrate"], ["setBig", "big"]].forEach(([id, k]) => { $(id).checked = s[k]; $(id).onchange = e => { s[k] = e.target.checked; apply(); }; });
  $("setFull").hidden = !document.documentElement.requestFullscreen;
  $("setFull").onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };
  apply();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
