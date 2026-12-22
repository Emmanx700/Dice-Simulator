"use strict";
// Game modes. Rules are pure (tested in Node); the UI is at the bottom.
(function (root) {
  const sum = a => a.reduce((x, y) => x + y, 0);
  const dice = (rng, n) => Array.from({ length: n }, () => rng(6));
  const show = d => d.join(" + ") + " = " + sum(d);
  const end = (s, msg) => { s.done = true; return msg; };

  // two sides take turns being compared until someone has `need` wins or rounds run out
  function versus(name, help, a, b, rounds, need) {
    return { name, help, fields: [], init: () => ({ w: [0, 0], n: 0 }), play(s, c, rng) {
      const x = dice(rng, 2), y = dice(rng, 2); s.n++;
      if (sum(x) !== sum(y)) s.w[sum(x) > sum(y) ? 0 : 1]++;
      const line = `${a}: ${show(x)} | ${b}: ${show(y)}. Wins ${s.w[0]}–${s.w[1]}.`;
      if (Math.max(...s.w) < need && s.n < rounds) return line;
      return end(s, line + (s.w[0] === s.w[1] ? " Draw." : ` ${s.w[0] > s.w[1] ? a : b} takes the match.`));
    } };
  }

  const MODES = {
    battle: versus("Dice Battle", "Two players, five rounds. Each press rolls for both.", "Player 1", "Player 2", 5, 6),
    best5: versus("Best of Five", "First to three round wins. Ties are replayed.", "Player 1", "Player 2", Infinity, 3),
    cpu: versus("Vs Computer", "First to three round wins against the computer.", "You", "Computer", Infinity, 3),
    hilo: { name: "Higher or Lower", help: "Will the next two-dice total be higher or lower? A tie is safe.", fields: [], actions: ["Higher", "Lower"],
      init: (c, rng) => ({ last: sum(dice(rng, 2)), streak: 0 }),
      intro: s => `Current total: ${s.last}`,
      play(s, c, rng, act) {
        const t = sum(dice(rng, 2)), ok = t === s.last || (act === "Higher") === (t > s.last);
        s.last = t;
        if (!ok) return end(s, `Rolled ${t}. Wrong. Final streak: ${s.streak}.`);
        return `Rolled ${t}. Safe! Streak: ${++s.streak}.`;
      } },
    lucky: { name: "Lucky Number", help: "Pick a number. You get three rolls of one die to hit it.", fields: [["pick", "Your number", 6, 1, 6]],
      init: () => ({ n: 0 }),
      play(s, c, rng) { const v = rng(6); s.n++; if (v === c.pick) return end(s, `Rolled ${v}. You win!`); return s.n < 3 ? `Rolled ${v}. ${3 - s.n} left.` : end(s, `Rolled ${v}. Out of rolls.`); } },
    target: { name: "Target Number", help: "Keep rolling two dice until your running total reaches the target.", fields: [["goal", "Target", 50, 2, 500]],
      init: () => ({ score: 0, n: 0 }),
      play(s, c, rng) { const d = dice(rng, 2); s.score += sum(d); s.n++; const m = `${show(d)}. Score ${s.score}/${c.goal}.`; return s.score < c.goal ? m : end(s, `${m} Reached in ${s.n} rolls!`); } },
    sum: { name: "Sum Challenge", help: "Hit the exact total in ten rolls. Totals outside the possible range are adjusted.", fields: [["count", "Dice", 3, 1, 6], ["goal", "Exact total", 10, 1, 36]],
      init: c => { c.goal = Math.min(6 * c.count, Math.max(c.count, c.goal)); return { n: 0 }; },
      intro: (s, c) => `Roll exactly ${c.goal} with ${c.count} dice.`,
      play(s, c, rng) { const d = dice(rng, c.count); s.n++; if (sum(d) === c.goal) return end(s, `${show(d)}. You win!`); return s.n < 10 ? `${show(d)}. ${10 - s.n} left.` : end(s, `${show(d)}. Out of rolls.`); } },
    survival: { name: "Survival", help: "Survive ten rolls without rolling the losing total.", fields: [["bad", "Losing total", 7, 2, 12]],
      init: () => ({ n: 0 }),
      play(s, c, rng) { const d = dice(rng, 2); if (sum(d) === c.bad) return end(s, `${show(d)}. Eliminated after ${s.n} safe rolls.`); return ++s.n < 10 ? `${show(d)}. Safe (${s.n}/10).` : end(s, `${show(d)}. You survived!`); } },
    tournament: { name: "Tournament", help: "Knockout for 2 to 8 names, separated by commas. Ties reroll.", fields: [["names", "Players", "Ada, Ben, Chi, Dan"]],
      init: c => { let p = [...new Set(String(c.names).split(",").map(x => x.trim()).filter(Boolean))].slice(0, 8); if (p.length < 2) p = ["Player 1", "Player 2"]; return { queue: p, next: [], round: 1 }; },
      intro: s => `Players: ${s.queue.join(", ")}`,
      play(s, c, rng) {
        const [a, b] = s.queue.splice(0, 2); let x, y;
        do { x = sum(dice(rng, 2)); y = sum(dice(rng, 2)); } while (x === y);
        const w = x > y ? a : b; s.next.push(w);
        let m = `Round ${s.round}: ${a} ${x}, ${b} ${y}. ${w} advances.`;
        if (s.queue.length === 1) { m += ` ${s.queue[0]} gets a bye.`; s.next.push(s.queue.pop()); }
        if (!s.queue.length) { if (s.next.length === 1) return end(s, `${m} ${w} is champion!`); s.queue = s.next; s.next = []; s.round++; }
        return m;
      } },
    custom: { name: "Custom Rules", help: "Set your own winning score, losing total and roll limit.", fields: [["count", "Dice", 2, 1, 6], ["goal", "Winning score", 40, 1, 500], ["bad", "Lose if a roll totals (0 = never)", 0, 0, 36], ["max", "Roll limit", 8, 1, 100]],
      init: () => ({ score: 0, n: 0 }),
      play(s, c, rng) {
        const d = dice(rng, c.count), t = sum(d); s.n++;
        if (t === c.bad) return end(s, `${show(d)}. That is the losing total.`);
        s.score += t; const m = `${show(d)}. Score ${s.score}/${c.goal}.`;
        if (s.score >= c.goal) return end(s, m + " You win!");
        return s.n < c.max ? m : end(s, m + " Out of rolls.");
      } }
  };

  function config(mode, raw) {
    const c = {};
    mode.fields.forEach(([k, , def, min, max]) => {
      const v = raw[k] == null || raw[k] === "" ? def : raw[k];
      c[k] = min === undefined ? v : Math.min(max, Math.max(min, Math.round(Number(v)) || min));
    });
    return c;
  }

  if (typeof module !== "undefined") { module.exports = { MODES, config }; return; }

  const $ = id => document.getElementById(id);
  let mode, cfg, state;
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const rng = n => root.DiceMath.rollOne(n);

  function start() {
    const raw = {};
    $("gameFields").querySelectorAll("input").forEach(i => { raw[i.name] = i.value; });
    cfg = config(mode, raw);
    state = mode.init(cfg, rng);
    $("gameFields").querySelectorAll("input").forEach(i => { i.value = cfg[i.name]; });
    $("gameLog").textContent = "";
    $("gameMsg").textContent = mode.intro ? mode.intro(state, cfg) : "Ready.";
    $("gameActions").replaceChildren(...(mode.actions || ["Roll"]).map(a => el("button", { className: "primary", textContent: a, onclick: () => {
      if (state.done) return;
      const m = mode.play(state, cfg, rng, a);
      $("gameMsg").textContent = m;
      $("gameLog").prepend(el("li", { textContent: m }));
      if (state.done) $("gameActions").querySelectorAll("button").forEach(b => { b.disabled = true; });
    } })));
  }

  function pick(key) {
    mode = MODES[key];
    $("gamePick").value = key;
    $("gameHelp").textContent = mode.help;
    $("gameFields").replaceChildren(...mode.fields.map(([k, label, def]) => {
      const l = el("label", { className: "field", textContent: label });
      l.append(el("input", { name: k, value: def, type: typeof def === "number" ? "number" : "text" }));
      return l;
    }));
    start();
  }

  Object.keys(MODES).forEach(k => $("gamePick").append(el("option", { value: k, textContent: MODES[k].name })));
  $("gamePick").onchange = e => pick(e.target.value);
  $("gameStart").onclick = start;
  $("gameQuick").onclick = () => { const k = ["lucky", "target", "sum", "survival", "hilo", "cpu"]; pick(k[rng(k.length) - 1] || k[0]); };
  pick("cpu");
})(this);
