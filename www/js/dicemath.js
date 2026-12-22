"use strict";
// DiceMath: all dice rules and calculations. No DOM, no graphics, so it can be unit-tested in Node.
(function (root) {
  const TYPES = [4, 6, 8, 10, 12, 20];
  const LIMITS = { maxCount: 30, maxDiceShown: 40, maxExplosionsPerDie: 10, maxModifier: 999 };

  // Secure random integer in [0, max) using the browser/Node crypto API (rejection sampling = no bias).
  function secureInt(max) {
    const c = root.crypto || (typeof require === "function" ? require("crypto").webcrypto : null);
    const range = 0x100000000;
    const limit = range - (range % max);
    const buf = new Uint32Array(1);
    let x;
    do { c.getRandomValues(buf); x = buf[0]; } while (x >= limit);
    return x % max;
  }

  // Pick an index according to relative weights, e.g. [1,1,1,1,1,5] makes the last face 5x as likely.
  function pickWeighted(weights, rng) {
    rng = rng || secureInt;
    const total = weights.reduce((a, b) => a + b, 0);
    if (!(total > 0)) throw new Error("Weights must add up to more than 0");
    const SCALE = 1000000;                        // keeps the pick exact for decimal weights
    let r = rng(Math.round(total * SCALE)) / SCALE;
    for (let i = 0; i < weights.length; i++) {
      if (r < weights[i]) return i;
      r -= weights[i];
    }
    return weights.length - 1;
  }

  function rollOne(sides, opts) {
    opts = opts || {};
    const rng = opts.rng || secureInt;
    if (opts.weights) {
      if (opts.weights.length !== sides) throw new Error("Need one weight per face");
      return pickWeighted(opts.weights, rng) + 1;
    }
    return rng(sides) + 1;
  }

  function clampInt(n, lo, hi) { n = Math.round(Number(n)); if (!isFinite(n)) n = lo; return Math.min(hi, Math.max(lo, n)); }

  /**
   * Roll a whole set.
   * settings: { sides, count, modifier, mode: 'normal'|'adv'|'dis', explode, weights|null }
   * returns { dice:[{value,sides,exploded,dropped}], sum, modifier, total, crits:{nat20,nat1}, notation, weighted }
   */
  function roll(settings, rng) {
    rng = rng || secureInt;
    const sides = settings.sides;
    if (TYPES.indexOf(sides) < 0) throw new Error("Unsupported die: d" + sides);
    const modifier = clampInt(settings.modifier || 0, -LIMITS.maxModifier, LIMITS.maxModifier);
    const weights = settings.weights || null;
    const mode = (sides === 20 && (settings.mode === "adv" || settings.mode === "dis")) ? settings.mode : "normal";
    const explode = !!settings.explode;
    const count = mode === "normal" ? clampInt(settings.count || 1, 1, LIMITS.maxCount) : 2;
    const dice = [];

    for (let i = 0; i < count; i++) {
      let v = rollOne(sides, { rng, weights });
      dice.push({ value: v, sides, exploded: false, dropped: false });
      // exploding: a maximum roll earns another die (chain capped so it can never run forever)
      if (explode && mode === "normal") {
        let chain = 0;
        while (v === sides && chain < LIMITS.maxExplosionsPerDie && dice.length < LIMITS.maxDiceShown) {
          v = rollOne(sides, { rng, weights });
          dice.push({ value: v, sides, exploded: true, dropped: false });
          chain++;
        }
      }
    }

    if (mode !== "normal") {                         // advantage keeps the higher, disadvantage the lower
      const keep = mode === "adv"
        ? (dice[0].value >= dice[1].value ? 0 : 1)
        : (dice[0].value <= dice[1].value ? 0 : 1);
      dice[1 - keep].dropped = true;
    }

    const sum = dice.filter(d => !d.dropped).reduce((a, d) => a + d.value, 0);
    return {
      dice, sum, modifier, total: sum + modifier, mode, explode, weighted: !!weights,
      crits: critical(dice),
      notation: notation({ sides, count: mode === "normal" ? count : 2, modifier, mode, explode })
    };
  }

  // Natural 20 / natural 1 only exist on a d20, and only kept dice count.
  function critical(dice) {
    let nat20 = 0, nat1 = 0;
    dice.forEach(d => { if (d.sides === 20 && !d.dropped) { if (d.value === 20) nat20++; if (d.value === 1) nat1++; } });
    return { nat20, nat1 };
  }

  function notation(s) {
    const mod = s.modifier ? (s.modifier > 0 ? "+" + s.modifier : String(s.modifier)) : "";
    if (s.mode === "adv") return "d20 advantage" + mod;
    if (s.mode === "dis") return "d20 disadvantage" + mod;
    return s.count + "d" + s.sides + (s.explode ? "!" : "") + mod;
  }

  // Probabilities for a weights array (or fair dice if null), as fractions that add to 1.
  function faceProbabilities(sides, weights) {
    const w = weights || Array(sides).fill(1);
    const t = w.reduce((a, b) => a + b, 0);
    return w.map(x => x / t);
  }

  function describe(result) {
    const parts = result.dice.map(d => d.value + (d.exploded ? " (exploded)" : "") + (d.dropped ? " (dropped)" : ""));
    return "Rolled " + result.notation + ": " + parts.join(", ") + ". Total " + result.total + ".";
  }

  const api = { TYPES, LIMITS, secureInt, pickWeighted, rollOne, roll, critical, notation, faceProbabilities, describe, clampInt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DiceMath = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
