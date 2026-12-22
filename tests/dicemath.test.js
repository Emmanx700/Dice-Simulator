"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../www/js/dicemath.js");

// helper: a fake random generator that returns a fixed sequence (value = index into face list)
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test("every die type only produces values from 1 to its max", () => {
  D.TYPES.forEach(sides => {
    for (let i = 0; i < 2000; i++) {
      const v = D.rollOne(sides);
      assert.ok(Number.isInteger(v) && v >= 1 && v <= sides, "d" + sides + " gave " + v);
    }
  });
});

test("every die type is statistically fair (chi-square, 60k rolls)", () => {
  // critical values at p = 0.001 for df = sides-1; a fair die fails this only 1 time in 1000
  const crit = { 4: 16.27, 6: 20.52, 8: 24.32, 10: 27.88, 12: 31.26, 20: 43.82 };
  D.TYPES.forEach(sides => {
    const n = 60000, counts = Array(sides).fill(0);
    for (let i = 0; i < n; i++) counts[D.rollOne(sides) - 1]++;
    const exp = n / sides;
    const chi = counts.reduce((a, c) => a + (c - exp) ** 2 / exp, 0);
    assert.ok(chi < crit[sides], "d" + sides + " chi-square " + chi.toFixed(1) + " is too high");
  });
});

test("secureInt covers the whole range with no out-of-range values", () => {
  const seen = new Set();
  for (let i = 0; i < 5000; i++) { const x = D.secureInt(7); assert.ok(x >= 0 && x < 7); seen.add(x); }
  assert.equal(seen.size, 7);
});

test("quantity: count dice are rolled and summed, custom counts are clamped", () => {
  const r = D.roll({ sides: 6, count: 5 }, seq(0, 1, 2, 3, 4));   // faces 1,2,3,4,5
  assert.deepEqual(r.dice.map(d => d.value), [1, 2, 3, 4, 5]);
  assert.equal(r.sum, 15);
  assert.equal(D.roll({ sides: 6, count: 999 }).dice.length, D.LIMITS.maxCount);
  assert.equal(D.roll({ sides: 6, count: 0 }).dice.length, 1);
  assert.equal(D.roll({ sides: 6, count: "abc" }).dice.length, 1);
});

test("modifiers add or subtract from the total, not from individual dice", () => {
  assert.equal(D.roll({ sides: 6, count: 2, modifier: 3 }, seq(2, 3)).total, 3 + 4 + 3);
  assert.equal(D.roll({ sides: 6, count: 2, modifier: -3 }, seq(2, 3)).total, 3 + 4 - 3);
  assert.equal(D.roll({ sides: 6, count: 1, modifier: 5000 }, seq(0)).modifier, D.LIMITS.maxModifier);
});

test("exploding: a maximum face rolls another die, which can explode again", () => {
  // d6: 6 (explodes) -> 6 (explodes) -> 2 (stops)
  const r = D.roll({ sides: 6, count: 1, explode: true }, seq(5, 5, 1));
  assert.deepEqual(r.dice.map(d => [d.value, d.exploded]), [[6, false], [6, true], [2, true]]);
  assert.equal(r.sum, 14);
  assert.equal(r.notation, "1d6!");
});

test("exploding can never loop forever", () => {
  const r = D.roll({ sides: 4, count: 1, explode: true }, () => 3);  // always rolls the maximum
  assert.equal(r.dice.length, 1 + D.LIMITS.maxExplosionsPerDie);
});

test("non-max results do not explode, and explode off means no extra dice", () => {
  assert.equal(D.roll({ sides: 6, count: 3, explode: true }, seq(0, 1, 2)).dice.length, 3);
  assert.equal(D.roll({ sides: 6, count: 1, explode: false }, seq(5)).dice.length, 1);
});

test("advantage keeps the higher d20, disadvantage keeps the lower", () => {
  const adv = D.roll({ sides: 20, mode: "adv" }, seq(4, 16));     // 5 and 17
  assert.equal(adv.sum, 17);
  assert.deepEqual(adv.dice.map(d => d.dropped), [true, false]);
  const dis = D.roll({ sides: 20, mode: "dis" }, seq(4, 16));
  assert.equal(dis.sum, 5);
  assert.deepEqual(dis.dice.map(d => d.dropped), [false, true]);
  assert.equal(D.roll({ sides: 20, mode: "adv", modifier: 2 }, seq(4, 16)).total, 19);
});

test("advantage ignores the quantity and does not apply to other dice", () => {
  assert.equal(D.roll({ sides: 20, count: 7, mode: "adv" }).dice.length, 2);
  const r = D.roll({ sides: 6, count: 3, mode: "adv" });
  assert.equal(r.mode, "normal");
  assert.equal(r.dice.length, 3);
});

test("critical hits: natural 20 and natural 1 on a d20 only", () => {
  assert.equal(D.roll({ sides: 20, count: 1 }, seq(19)).crits.nat20, 1);
  assert.equal(D.roll({ sides: 20, count: 1 }, seq(0)).crits.nat1, 1);
  assert.deepEqual(D.roll({ sides: 20, count: 1 }, seq(9)).crits, { nat20: 0, nat1: 0 });
  assert.deepEqual(D.roll({ sides: 12, count: 1 }, seq(11)).crits, { nat20: 0, nat1: 0 }); // d12 max is not a crit
  assert.equal(D.roll({ sides: 20, count: 2 }, seq(19, 0)).crits.nat20, 1);
});

test("a dropped die can't trigger a critical", () => {
  // advantage with 20 and 3: the 20 is kept (crit); disadvantage drops the 20 (no crit)
  assert.equal(D.roll({ sides: 20, mode: "adv" }, seq(19, 2)).crits.nat20, 1);
  assert.equal(D.roll({ sides: 20, mode: "dis" }, seq(19, 2)).crits.nat20, 0);
});

test("weighted dice follow their weights", () => {
  // all weight on face 3 -> always 3
  for (let i = 0; i < 200; i++) assert.equal(D.rollOne(6, { weights: [0, 0, 1, 0, 0, 0] }), 3);
  // a 5x loaded six comes up about 5/10 of the time
  const w = [1, 1, 1, 1, 1, 5]; let sixes = 0; const n = 40000;
  for (let i = 0; i < n; i++) if (D.rollOne(6, { weights: w }) === 6) sixes++;
  assert.ok(Math.abs(sixes / n - 0.5) < 0.02, "loaded six frequency " + sixes / n);
});

test("weighted dice are flagged in the result, fair dice are not", () => {
  assert.equal(D.roll({ sides: 6, count: 1, weights: [1, 1, 1, 1, 1, 9] }).weighted, true);
  assert.equal(D.roll({ sides: 6, count: 1 }).weighted, false);
});

test("bad input is rejected", () => {
  assert.throws(() => D.roll({ sides: 7, count: 1 }), /Unsupported/);
  assert.throws(() => D.rollOne(6, { weights: [1, 2] }), /one weight per face/);
  assert.throws(() => D.pickWeighted([0, 0, 0]), /more than 0/);
});

test("face probabilities add up to 1", () => {
  D.TYPES.forEach(s => assert.ok(Math.abs(D.faceProbabilities(s).reduce((a, b) => a + b, 0) - 1) < 1e-12));
  assert.deepEqual(D.faceProbabilities(4, [1, 1, 1, 1]), [0.25, 0.25, 0.25, 0.25]);
  assert.equal(D.faceProbabilities(2 * 3, [1, 1, 1, 1, 1, 5])[5], 0.5);
});

test("notation text", () => {
  assert.equal(D.notation({ sides: 6, count: 3, modifier: 2 }), "3d6+2");
  assert.equal(D.notation({ sides: 20, count: 1, modifier: -1 }), "1d20-1");
  assert.equal(D.notation({ sides: 20, mode: "adv", modifier: 0 }), "d20 advantage");
});
