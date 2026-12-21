"use strict";
// Solo: Target Challenge.
// Pick a target score and a number of rolls. Every roll adds its total to your score.
// Reach the target in time = win. Run out of rolls = fail, UNLESS your last roll is a
// double six: then you earn 2 extra rolls.
(function () {
  const $ = id => document.getElementById(id);
  const BONUS_ROLLS = 2;
  const REC_KEY = "diceChallengeRecord";
  const SYM = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  let cfg = { target: 50, rolls: 8 };
  let g = null; // running game

  // ----- Free Roll / Target Challenge sub-tabs -----
  function setSub(sub) {
    document.body.dataset.sub = sub;
    $("freeView").hidden = sub !== "free";
    $("challengeView").hidden = sub !== "challenge";
    $("subFree").classList.toggle("active", sub === "free");
    $("subChallenge").classList.toggle("active", sub === "challenge");
  }
  $("subFree").onclick = () => setSub("free");
  $("subChallenge").onclick = () => setSub("challenge");
  document.body.dataset.sub = "free";

  // ----- record (wins / fails) -----
  function record() { try { return JSON.parse(localStorage.getItem(REC_KEY)) || { wins: 0, fails: 0 }; } catch (e) { return { wins: 0, fails: 0 }; } }
  function addRecord(win) {
    const r = record(); if (win) r.wins++; else r.fails++;
    try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch (e) {}
    showRecord();
  }
  function showRecord() { const r = record(); $("chRecord").textContent = "Your record: " + r.wins + " won · " + r.fails + " failed"; }
  showRecord();

  // ----- setup screen -----
  function readInputs() {
    const target = Math.round(Number($("chTarget").value));
    const rolls = Math.round(Number($("chRolls").value));
    return { target, rolls, ok: target >= 2 && target <= 1000 && rolls >= 1 && rolls <= 100 };
  }
  function difficulty() {
    const { target, rolls, ok } = readInputs();
    const el = $("chDifficulty");
    if (!ok) { el.textContent = "Target: 2–1000 points · Rolls: 1–100"; return; }
    const ratio = target / (rolls * 7); // 7 = average total of two dice
    let label = ratio <= 0.6 ? "Easy 😀" : ratio <= 0.85 ? "Medium 🙂" : ratio <= 1.0 ? "Hard 😬" : ratio <= 1.25 ? "Very hard 🔥" : "Nearly impossible 💀";
    el.textContent = "Difficulty: " + label + "  (best possible without bonus: " + rolls * 12 + ")";
  }
  ["chTarget", "chRolls"].forEach(id => $(id).addEventListener("input", difficulty));
  difficulty();

  $("chStart").onclick = () => {
    const v = readInputs();
    if (!v.ok) return difficulty();
    cfg = { target: v.target, rolls: v.rolls };
    startGame();
  };

  // ----- play -----
  function startGame() {
    g = { target: cfg.target, left: cfg.rolls, used: 0, score: 0, over: false, busy: false };
    $("chSetup").hidden = true; $("chPlay").hidden = false;
    $("chTargetShow").textContent = g.target;
    $("chLog").innerHTML = "";
    $("chAgain").hidden = true; $("chChange").hidden = true;
    $("chRoll").hidden = false; $("chQuit").hidden = false;
    renderDice($("chDice"), [0, 0], false);
    setMsg("Good luck! Roll the dice.", "");
    update();
  }

  function update() {
    $("chScore").textContent = g.score;
    $("chLeft").textContent = g.left;
    $("chBar").style.width = Math.min(100, (g.score / g.target) * 100) + "%";
    $("chRoll").disabled = g.over || g.busy;
  }
  function setMsg(t, cls) { const m = $("chMsg"); m.textContent = t; m.className = "status " + (cls || ""); }

  function roll() {
    if (!g || g.over || g.busy) return;
    g.busy = true; update();
    if (navigator.vibrate) navigator.vibrate(40);
    const values = [Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1];
    renderDice($("chDice"), values, true);
    setMsg("Rolling…", "");
    setTimeout(() => settle(values), 950);
  }

  function settle(values) {
    const total = values[0] + values[1];
    g.score += total; g.left--; g.used++; g.busy = false;
    const li = document.createElement("li");
    li.innerHTML = "<span>Roll " + g.used + ": " + SYM[values[0]] + " " + SYM[values[1]] + " = " + total + "</span><b>Score " + g.score + "</b>";
    $("chLog").prepend(li);

    if (g.score >= g.target) return finish(true);
    if (g.left === 0) {
      if (values[0] === 6 && values[1] === 6) { // double six on the LAST roll
        g.left += BONUS_ROLLS;
        li.classList.add("bonus");
        update();
        return setMsg("⭐ DOUBLE SIX on your last roll! You get " + BONUS_ROLLS + " bonus rolls!", "win");
      }
      return finish(false);
    }
    update();
    setMsg(total + " points! " + (g.target - g.score) + " more to go.", "");
  }

  function finish(win) {
    g.over = true; update();
    $("chRoll").hidden = true; $("chQuit").hidden = true;
    $("chAgain").hidden = false; $("chChange").hidden = false;
    addRecord(win);
    if (win) setMsg("🏆 You reached " + g.target + " in " + g.used + " roll" + (g.used === 1 ? "" : "s") + "! You win!", "win");
    else setMsg("💥 Out of rolls. You scored " + g.score + " of " + g.target + ". You failed.", "lose");
  }

  $("chRoll").onclick = roll;
  $("chQuit").onclick = () => { if (g && !g.over && confirm("Give up this challenge?")) { g.busy = false; finish(false); } };
  $("chAgain").onclick = startGame;
  $("chChange").onclick = () => { $("chPlay").hidden = true; $("chSetup").hidden = false; g = null; };
  document.addEventListener("keydown", e => {
    const b = document.body.dataset;
    if (e.code === "Space" && b.mode !== "online" && b.sub === "challenge" && g && !g.over && e.target.tagName !== "INPUT") { e.preventDefault(); roll(); }
  });
})();
