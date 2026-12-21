"use strict";

// ---------- Setup ----------
const STORAGE_KEY = "diceSimulatorData";
const MAX_HISTORY = 50;
const DICE = 2; // always two dice
const FACE_SYMBOLS = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

// Which of the 9 grid cells hold a pip for each face (1–9, left→right, top→bottom)
const PIP_LAYOUT = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9]
};

const diceArea = document.getElementById("diceArea");
const totalEl = document.getElementById("total");
const rollBtn = document.getElementById("rollBtn");
const resetBtn = document.getElementById("resetBtn");
const historyList = document.getElementById("historyList");
const emptyMsg = document.getElementById("emptyMsg");

// App state, loaded from Local Storage
let state = loadState();

// ---------- Local Storage ----------
function defaultState() {
  return { history: [], faceCounts: [0, 0, 0, 0, 0, 0], dieTotal: 0, dieRolls: 0 };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.history) && Array.isArray(saved.faceCounts)) {
      return { ...defaultState(), ...saved };
    }
  } catch (e) { /* storage blocked or corrupt – start fresh */ }
  return defaultState();
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

// ---------- Dice logic ----------
function randomFace() {
  return Math.floor(Math.random() * 6) + 1;
}

function createDie(value) {
  const die = document.createElement("div");
  die.className = "die";
  die.setAttribute("role", "img");
  die.setAttribute("aria-label", "Die showing " + value);
  for (let cell = 1; cell <= 9; cell++) {
    if (PIP_LAYOUT[value].includes(cell)) {
      const pip = document.createElement("span");
      pip.className = "pip";
      pip.style.gridArea = Math.ceil(cell / 3) + " / " + (((cell - 1) % 3) + 1);
      die.appendChild(pip);
    }
  }
  return die;
}

function showDice(values, animate) {
  diceArea.innerHTML = "";
  values.forEach(v => {
    const die = createDie(v);
    if (animate) die.classList.add("rolling");
    diceArea.appendChild(die);
  });
}

function rollDice() {
  rollBtn.disabled = true;
  if (navigator.vibrate) navigator.vibrate(40); // small buzz on phones that support it
  const n = DICE;

  // Quick flicker of random faces for a "rolling" feel, then the final result
  let ticks = 0;
  const flicker = setInterval(() => {
    showDice(Array.from({ length: n }, randomFace), true);
    if (++ticks >= 5) {
      clearInterval(flicker);
      finishRoll(n);
    }
  }, 100);
}

function finishRoll(n) {
  const values = Array.from({ length: n }, randomFace);
  const total = values.reduce((a, b) => a + b, 0);
  showDice(values, false);
  totalEl.textContent = total;

  values.forEach(v => state.faceCounts[v - 1]++);
  state.dieTotal += total;
  state.dieRolls += n;
  state.history.unshift({ values, total, time: new Date().toLocaleTimeString() });
  state.history = state.history.slice(0, MAX_HISTORY);
  saveState();

  renderHistory();
  renderStats();
  rollBtn.disabled = false;
}

// ---------- Rendering ----------
function renderHistory() {
  historyList.innerHTML = "";
  emptyMsg.style.display = state.history.length ? "none" : "block";
  state.history.forEach(r => {
    const li = document.createElement("li");
    li.innerHTML = '<span class="faces">' + r.values.map(v => FACE_SYMBOLS[v]).join(" ") +
      '</span><span class="meta">Total ' + r.total + " · " + r.time + "</span>";
    historyList.appendChild(li);
  });
}

function renderStats() {
  const totals = state.history.map(r => r.total);
  const rolls = state.history.length;
  document.getElementById("statRolls").textContent = rolls;
  document.getElementById("statAvg").textContent =
    state.dieRolls ? (state.dieTotal / state.dieRolls).toFixed(2) : "0";
  document.getElementById("statHigh").textContent = rolls ? Math.max(...totals) : 0;
  document.getElementById("statLow").textContent = rolls ? Math.min(...totals) : 0;

  const chart = document.getElementById("chart");
  chart.innerHTML = "";
  const max = Math.max(1, ...state.faceCounts);
  state.faceCounts.forEach((count, i) => {
    const wrap = document.createElement("div");
    wrap.className = "bar-wrap";
    wrap.innerHTML = '<span class="bar-count">' + count + '</span>' +
      '<div class="bar" style="height:' + (count / max) * 100 + '%"></div>' +
      '<span class="bar-label">' + (i + 1) + "</span>";
    chart.appendChild(wrap);
  });
}

function resetAll() {
  if (!confirm("Clear all roll history and statistics?")) return;
  state = defaultState();
  saveState();
  totalEl.textContent = "–";
  showDice(Array.from({ length: DICE }, () => 1), false);
  renderHistory();
  renderStats();
}

// ---------- Events ----------
rollBtn.addEventListener("click", rollDice);
resetBtn.addEventListener("click", resetAll);
document.addEventListener("keydown", e => {
  if (e.code === "Space" && document.body.dataset.mode !== "online" && !rollBtn.disabled && e.target.tagName !== "INPUT") {
    e.preventDefault();
    rollDice();
  }
});

// ---------- Start ----------
if (state.history.length) {
  const last = state.history[0];
  showDice(last.values, false);
  totalEl.textContent = last.total;
} else {
  showDice(Array.from({ length: DICE }, () => 1), false);
}
renderHistory();
renderStats();
