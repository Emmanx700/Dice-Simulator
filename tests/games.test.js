const test = require("node:test");
const assert = require("node:assert/strict");
const { MODES, config } = require("../www/js/games.js");

test("every mode finishes", () => {
  for (const [key, m] of Object.entries(MODES)) {
    for (let run = 0; run < 200; run++) {
      const rng = n => 1 + Math.floor(Math.random() * n);
      const c = config(m, {}), s = m.init(c, rng);
      for (let i = 0; i < 2000 && !s.done; i++) m.play(s, c, rng, "Higher");
      assert.ok(s.done, key);
    }
  }
});

test("settings are clamped", () => {
  assert.equal(config(MODES.lucky, { pick: "99" }).pick, 6);
});
