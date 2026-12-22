"use strict";
// Dice Lab: connects the controls, the dice logic (DiceMath), the 3D tray (DiceTray) and sound (DiceSound).
(function () {
  const $ = id => document.getElementById(id);
  const DM = DiceMath, Sound = DiceSound;
  const SKEY = "diceLabSettings", HKEY = "diceLabHistory";
  const SYM = { nat20: "🎯 CRITICAL HIT! Natural 20", nat1: "💀 CRITICAL FAIL! Natural 1" };

  // ----- saved settings -----
  const defaults = { sides: 20, count: 1, modifier: 0, mode: "normal", explode: false, weighted: false, weights: {}, volume: 0.7, muted: false };
  let S = Object.assign({}, defaults);
  try { Object.assign(S, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (e) {}
  if (DM.TYPES.indexOf(S.sides) < 0) S.sides = 20;
  S.count = DM.clampInt(S.count, 1, DM.LIMITS.maxCount);
  S.modifier = DM.clampInt(S.modifier, -DM.LIMITS.maxModifier, DM.LIMITS.maxModifier);
  let history = [];
  try { history = JSON.parse(localStorage.getItem(HKEY)) || []; } catch (e) {}
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} };
  const saveHist = () => { try { localStorage.setItem(HKEY, JSON.stringify(history.slice(0, 30))); } catch (e) {} };

  let tray = null, rolling = false, trayTried = false, lastClack = 0;

  // ----- 3D tray (created the first time the Lab is visible, because a hidden canvas has no size) -----
  function initTray() {
    if (trayTried) return;
    trayTried = true;
    try {
      tray = new DiceTray($("trayCanvas"));
      tray.onImpact = strength => { const n = performance.now(); if (n - lastClack > 40) { lastClack = n; Sound.clack(strength * 0.9); } };
      tray.setTheme(document.documentElement.dataset.theme === "light");
      showPreview();
    } catch (e) {
      console.warn("3D not available:", e);
      tray = null; $("trayFallback").hidden = false; $("trayCanvas").hidden = true;
    }
  }

  function weights() {
    if (!S.weighted) return null;
    const w = S.weights[S.sides];
    return w && w.length === S.sides ? w : Array(S.sides).fill(1);
  }
  function diceInPlay() { return S.sides === 20 && S.mode !== "normal" ? 2 : S.count; }
  function showPreview() {
    if (!tray) return;
    tray.show(Array.from({ length: diceInPlay() }, () => ({ sides: S.sides, value: S.sides, weighted: S.weighted })));
  }

  // ----- controls -----
  function chipButton(label, selected, onClick, extra) {
    const b = document.createElement("button");
    b.className = "chip" + (selected ? " selected" : "");
    b.textContent = label; b.setAttribute("aria-pressed", selected ? "true" : "false");
    if (extra) Object.assign(b, extra);
    b.onclick = onClick; return b;
  }

  function renderControls() {
    const types = $("typeChips"); types.innerHTML = "";
    DM.TYPES.forEach(n => types.appendChild(chipButton("D" + n, S.sides === n, () => { if (rolling) return; S.sides = n; if (n !== 20) S.mode = "normal"; save(); renderControls(); showPreview(); })));

    const q = $("qtyChips"); q.innerHTML = "";
    const adv = S.sides === 20 && S.mode !== "normal";
    [1, 2, 3, 5, 10].forEach(n => q.appendChild(chipButton(String(n), !adv && S.count === n, () => { if (rolling) return; S.count = n; $("qtyCustom").value = ""; save(); renderControls(); showPreview(); }, { disabled: adv })));
    $("qtyCustom").disabled = adv;
    if (!([1, 2, 3, 5, 10].includes(S.count)) && !adv) $("qtyCustom").value = S.count;

    const modes = $("modeChips"); modes.innerHTML = "";
    [["normal", "Normal"], ["adv", "Advantage"], ["dis", "Disadvantage"]].forEach(([k, label]) =>
      modes.appendChild(chipButton(label, S.mode === k, () => { if (rolling) return; S.mode = k; save(); renderControls(); showPreview(); }, { disabled: S.sides !== 20 && k !== "normal" })));
    $("modeHint").textContent = S.sides !== 20 ? "Advantage and disadvantage only work with a D20."
      : S.mode === "adv" ? "Rolls 2d20 and keeps the higher one."
      : S.mode === "dis" ? "Rolls 2d20 and keeps the lower one." : "";

    $("explodeBox").checked = S.explode;
    $("explodeBox").disabled = adv;
    $("explodeLabel").classList.toggle("disabled", adv);
    $("weightedBox").checked = S.weighted;
    $("modInput").value = S.modifier;
    renderWeights();
    renderNotation();
  }

  function renderNotation() {
    const n = DM.notation({ sides: S.sides, count: S.count, modifier: S.modifier, mode: S.sides === 20 ? S.mode : "normal", explode: S.explode && !(S.sides === 20 && S.mode !== "normal") });
    $("labNotation").innerHTML = n + (S.weighted ? "<small>⚠ weighted</small>" : "");
    $("weightedBadge").hidden = !S.weighted;
  }

  function renderWeights() {
    $("weightsBox").hidden = !S.weighted;
    if (!S.weighted) return;
    const w = weights().slice();
    S.weights[S.sides] = w;
    const rows = $("weightRows"); rows.innerHTML = "";
    const total = w.reduce((a, b) => a + b, 0);
    w.forEach((val, i) => {
      const row = document.createElement("div"); row.className = "w-row";
      row.innerHTML = '<span>Face ' + (i + 1) + '</span><input type="range" min="0" max="10" step="1" value="' + val + '" aria-label="Weight of face ' + (i + 1) + '"><span>' + (total ? Math.round(val / total * 100) : 0) + '%</span>';
      row.querySelector("input").oninput = e => { S.weights[S.sides][i] = Number(e.target.value); save(); renderWeights(); };
      rows.appendChild(row);
    });
    const ok = total > 0;
    $("wWarn").textContent = ok ? "" : "Give at least one face a weight above 0.";
    $("labRoll").disabled = rolling || !ok;
  }

  $("qtyCustom").addEventListener("input", e => {
    if (e.target.value === "") return;
    S.count = DM.clampInt(e.target.value, 1, DM.LIMITS.maxCount);
    if (String(S.count) !== e.target.value) e.target.value = S.count;
    save(); renderControls(); $("qtyCustom").value = S.count; showPreview();
  });
  const setMod = v => { S.modifier = DM.clampInt(v, -DM.LIMITS.maxModifier, DM.LIMITS.maxModifier); save(); $("modInput").value = S.modifier; renderNotation(); };
  $("modMinus").onclick = () => setMod(S.modifier - 1);
  $("modPlus").onclick = () => setMod(S.modifier + 1);
  $("modInput").addEventListener("input", e => setMod(e.target.value === "" || e.target.value === "-" ? 0 : e.target.value));
  $("explodeBox").onchange = e => { S.explode = e.target.checked; save(); renderNotation(); };
  $("weightedBox").onchange = e => { S.weighted = e.target.checked; save(); renderControls(); showPreview(); };
  $("wReset").onclick = () => { S.weights[S.sides] = Array(S.sides).fill(1); save(); renderWeights(); };
  $("wLoaded").onclick = () => { const w = Array(S.sides).fill(1); w[S.sides - 1] = 5; S.weights[S.sides] = w; save(); renderWeights(); };

  // ----- sound controls -----
  function renderSound() {
    Sound.setVolume(S.volume); Sound.setMuted(S.muted);
    $("muteBtn").textContent = S.muted ? "🔇" : "🔊";
    $("muteBtn").setAttribute("aria-pressed", S.muted ? "true" : "false");
    $("volRange").value = Math.round(S.volume * 100);
    $("volText").textContent = S.muted ? "muted" : Math.round(S.volume * 100) + "%";
  }
  $("muteBtn").onclick = () => { S.muted = !S.muted; save(); renderSound(); if (!S.muted) { Sound.ensure(); Sound.clack(0.8); } };
  $("volRange").oninput = e => { S.volume = e.target.value / 100; if (S.muted && S.volume > 0) S.muted = false; save(); renderSound(); };
  $("volRange").onchange = () => { Sound.ensure(); Sound.clack(0.8); };

  // ----- rolling -----
  function setBanner(result) {
    const b = $("critBanner");
    const parts = [];
    if (result.crits.nat20) parts.push(SYM.nat20);
    if (result.crits.nat1) parts.push(SYM.nat1);
    if (!parts.length) { b.hidden = true; return; }
    b.textContent = parts.join("  ·  ");
    b.className = "crit-banner " + (result.crits.nat20 ? "hit" : "fail");
    b.hidden = false;
    b.style.animation = "none"; void b.offsetWidth; b.style.animation = "";
  }

  function renderResult(r) {
    const chips = r.dice.map(d => {
      let cls = "die-chip" + (d.exploded ? " exploded" : "") + (d.dropped ? " dropped" : "");
      if (d.sides === 20 && !d.dropped && d.value === 20) cls += " crit20";
      if (d.sides === 20 && !d.dropped && d.value === 1) cls += " crit1";
      return '<span class="' + cls + '">' + (d.exploded ? "💥 " : "") + d.value + "</span>";
    }).join("");
    const modText = r.modifier ? (r.modifier > 0 ? " + " + r.modifier : " − " + Math.abs(r.modifier)) : "";
    $("labResult").innerHTML = '<div class="dice-chips">' + chips + '</div><div class="total-line">' +
      (r.dice.length > 1 || r.modifier ? "Sum " + r.sum + modText + " = " : "Total ") + "<b>" + r.total + "</b>" +
      (r.weighted ? '<span class="tag-weighted">⚠ WEIGHTED · NOT FAIR</span>' : "") + "</div>";
    $("labLive").textContent = DM.describe(r) + (r.weighted ? " Weighted dice: not a fair roll." : "") +
      (r.crits.nat20 ? " Critical hit!" : "") + (r.crits.nat1 ? " Critical fail!" : "");
  }

  function addHistory(r) {
    history.unshift({ n: r.notation, total: r.total, vals: r.dice.map(d => (d.dropped ? "(" + d.value + ")" : d.value) + (d.exploded ? "💥" : "")).join(" "), weighted: r.weighted, nat20: r.crits.nat20, nat1: r.crits.nat1, time: new Date().toLocaleTimeString() });
    history = history.slice(0, 30); saveHist(); renderHistory();
  }
  function renderHistory() {
    const ul = $("labHistory"); ul.innerHTML = "";
    $("labEmpty").hidden = history.length > 0;
    history.slice(0, 20).forEach(h => {
      const li = document.createElement("li");
      const left = document.createElement("span");
      left.textContent = h.n + ": " + h.vals + " → " + h.total + (h.weighted ? "  ⚠ weighted" : "");
      if (h.nat20) { const c = document.createElement("span"); c.className = "crit"; c.textContent = "  🎯 nat 20"; left.appendChild(c); }
      if (h.nat1) { const c = document.createElement("span"); c.className = "crit"; c.textContent = "  💀 nat 1"; left.appendChild(c); }
      const right = document.createElement("span"); right.className = "meta"; right.textContent = h.time;
      li.appendChild(left); li.appendChild(right); ul.appendChild(li);
    });
  }
  $("labClear").onclick = () => { history = []; saveHist(); renderHistory(); };

  async function doRoll() {
    if (rolling) return;
    if (S.weighted && !(weights().reduce((a, b) => a + b, 0) > 0)) return;
    rolling = true; $("labRoll").disabled = true; $("critBanner").hidden = true;
    const r = DM.roll({ sides: S.sides, count: S.count, modifier: S.modifier, mode: S.mode, explode: S.explode, weights: weights() });
    Sound.ensure();
    if (tray) {
      Sound.rattle(1.5 / tray.speed, r.dice.length);
      await tray.roll(r.dice.map(d => ({ sides: d.sides, value: d.value, dropped: d.dropped, exploded: d.exploded, weighted: r.weighted })));
      r.dice.forEach((d, i) => {
        if (d.sides === 20 && !d.dropped && d.value === 20) tray.glow(i, 0xffc400);
        if (d.sides === 20 && !d.dropped && d.value === 1) tray.glow(i, 0xff2e2e);
      });
    } else await new Promise(res => setTimeout(res, 400));
    renderResult(r); setBanner(r); addHistory(r);
    if (r.crits.nat20) Sound.critHit(); else if (r.crits.nat1) Sound.critFail();
    if (navigator.vibrate && window.DicePrefs.vibrate) navigator.vibrate(r.crits.nat20 || r.crits.nat1 ? [60, 40, 60] : 30);
    rolling = false; $("labRoll").disabled = false; renderWeights();
  }
  $("labRoll").onclick = doRoll;
  document.addEventListener("keydown", e => {
    if (e.code === "Space" && document.body.dataset.mode === "lab" && !/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); doRoll(); }
  });

  // ----- start-up -----
  document.addEventListener("viewchange", e => {
    if (e.detail !== "lab") return;
    if (!trayTried) initTray(); else if (tray) tray.resize();
  });
  document.addEventListener("themechange", e => { if (tray) tray.setTheme(e.detail === "light"); });
  renderControls(); renderSound(); renderHistory();

  // small hook used by automated tests
  window.__lab = { get tray() { return tray; }, get settings() { return S; }, roll: doRoll };
})();
