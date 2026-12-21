"use strict";
// Shared 3D dice. createDie(value, animate) -> DOM element.
//   value 1-6 shows that face on top; value 0 gives a blank die (not rolled yet).
const PIP_LAYOUT = {
  1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9]
};
// Which way to turn the cube so face N points at the player: [rotateX, rotateY]
const FACE_TURN = { 0: [0, 0], 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };

function buildFace(n, value) {
  const f = document.createElement("div");
  f.className = "face f" + n;
  if (value) {
    (PIP_LAYOUT[n] || []).forEach(cell => {
      const pip = document.createElement("span");
      pip.className = "pip";
      pip.style.gridRow = Math.ceil(cell / 3);
      pip.style.gridColumn = ((cell - 1) % 3) + 1;
      f.appendChild(pip);
    });
  }
  return f;
}

function createDie(value, animate) {
  const die = document.createElement("div");
  die.className = "die3d";
  die.setAttribute("role", "img");
  die.setAttribute("aria-label", value ? "Die showing " + value : "Die not rolled yet");
  const tilt = document.createElement("div");
  tilt.className = "tilt";
  const cube = document.createElement("div");
  cube.className = "cube";
  for (let n = 1; n <= 6; n++) cube.appendChild(buildFace(n, value));
  tilt.appendChild(cube);
  die.appendChild(tilt);

  const [x, y] = FACE_TURN[value || 0];
  const final = "rotateX(" + x + "deg) rotateY(" + y + "deg)";
  if (animate) {
    // start from a random spin, then roll (with extra full turns) to the final face
    const spin = () => 360 * (1 + Math.floor(Math.random() * 2));
    cube.style.transition = "none";
    cube.style.transform = "rotateX(" + (x - spin() - 90) + "deg) rotateY(" + (y - spin() - 90) + "deg)";
    die.classList.add("hop");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      cube.style.transition = "transform 900ms cubic-bezier(.2,.7,.2,1)";
      cube.style.transform = "rotateX(" + x + "deg) rotateY(" + y + "deg)";
    }));
  } else {
    cube.style.transform = final;
  }
  return die;
}

function renderDice(container, values, animate) {
  container.innerHTML = "";
  values.forEach(v => container.appendChild(createDie(v, animate)));
}
