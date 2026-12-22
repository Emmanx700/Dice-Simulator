"use strict";
// DiceTray: the 3D dice scene (Three.js). Dice are real polyhedra: d4 tetrahedron, d6 cube, d8 octahedron,
// d10 pentagonal trapezohedron, d12 dodecahedron, d20 icosahedron. The result is chosen by DiceMath first;
// the animation then tumbles each die so that the correct face ends up on top.
(function (root) {
  const T = root.THREE;
  const UP = new T.Vector3(0, 1, 0);
  const SCREEN_UP = new T.Vector3(0, 0, -1); // "up" on the tray as seen from the camera

  // ---------- geometry ----------
  function d10Geometry() {
    const a = 0.105, r = 1;
    const U = [], L = [];
    for (let i = 0; i < 5; i++) {
      const au = (i * 72) * Math.PI / 180, al = (i * 72 + 36) * Math.PI / 180;
      U.push(new T.Vector3(r * Math.cos(au), a, r * Math.sin(au)));
      L.push(new T.Vector3(r * Math.cos(al), -a, r * Math.sin(al)));
    }
    // apex height that makes each kite perfectly flat
    const n = new T.Vector3().subVectors(L[0], U[0]).cross(new T.Vector3().subVectors(U[1], U[0]));
    const h = a + (n.x * U[0].x + n.z * U[0].z) / n.y;
    const top = new T.Vector3(0, h, 0), bot = new T.Vector3(0, -h, 0);
    const tris = [];
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5;
      tris.push([top, U[i], L[i]], [top, L[i], U[j]]);        // upper kite
      tris.push([bot, L[i], U[j]], [bot, U[j], L[j]]);        // lower kite
    }
    const pos = [];
    tris.forEach(t => {
      const c = new T.Vector3().add(t[0]).add(t[1]).add(t[2]).divideScalar(3);
      const nn = new T.Vector3().subVectors(t[1], t[0]).cross(new T.Vector3().subVectors(t[2], t[0]));
      const order = nn.dot(c) >= 0 ? [0, 1, 2] : [0, 2, 1];  // make the winding point outwards
      order.forEach(k => pos.push(t[k].x, t[k].y, t[k].z));
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    return g;
  }

  const SHAPES = {
    4:  { make: () => new T.TetrahedronGeometry(1.45), size: 1.15 },
    6:  { make: () => new T.BoxGeometry(1.6, 1.6, 1.6), size: 1.55 },
    8:  { make: () => new T.OctahedronGeometry(1.3), size: 1.15 },
    10: { make: () => { const g = d10Geometry(); g.scale(1.2, 1.2, 1.2); return g; }, size: 0.95 },
    12: { make: () => new T.DodecahedronGeometry(1.2), size: 1.35 },
    20: { make: () => new T.IcosahedronGeometry(1.3), size: 1.12 }
  };

  // group triangles into real faces (a pentagon is 3 triangles, a cube face 2, ...)
  function extractFaces(geo) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const groups = [];
    for (let i = 0; i < p.count; i += 3) {
      const a = new T.Vector3().fromBufferAttribute(p, i), b = new T.Vector3().fromBufferAttribute(p, i + 1), c = new T.Vector3().fromBufferAttribute(p, i + 2);
      const cen = new T.Vector3().add(a).add(b).add(c).divideScalar(3);
      const nrm = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize();
      if (nrm.dot(cen) < 0) nrm.negate();
      let grp = groups.find(x => x.normal.dot(nrm) > 0.999);
      if (!grp) { grp = { normal: nrm, verts: [] }; groups.push(grp); }
      grp.verts.push(a, b, c);
    }
    return groups.map(gr => {
      const uniq = [];
      gr.verts.forEach(v => { if (!uniq.some(u => u.distanceTo(v) < 1e-4)) uniq.push(v); });
      const center = uniq.reduce((s, v) => s.add(v), new T.Vector3()).divideScalar(uniq.length);
      const dists = uniq.map(v => v.distanceTo(center));
      // "up" direction of the number on this face: towards the first corner
      const upv = new T.Vector3().subVectors(uniq[0], center);
      upv.addScaledVector(gr.normal, -upv.dot(gr.normal)).normalize();
      return { normal: gr.normal, center, upv, nverts: uniq.length, rMin: Math.min(...dists), rAvg: dists.reduce((a, b) => a + b, 0) / dists.length, value: 0 };
    });
  }

  // number the faces so that opposite faces add up to sides+1 (like real dice)
  function numberFaces(faces, sides) {
    if (sides === 6) {
      const map = [[1, 0, 0, 3], [-1, 0, 0, 4], [0, 1, 0, 1], [0, -1, 0, 6], [0, 0, 1, 2], [0, 0, -1, 5]];
      faces.forEach(f => { const m = map.find(q => q[0] === Math.round(f.normal.x) && q[1] === Math.round(f.normal.y) && q[2] === Math.round(f.normal.z)); f.value = m[3]; });
      return;
    }
    let next = 1;
    faces.forEach(f => {
      if (f.value) return;
      f.value = next++;
      if (sides !== 4) {
        const opp = faces.find(o => !o.value && o.normal.dot(f.normal) < -0.99);
        if (opp) opp.value = sides + 1 - f.value;
      }
    });
    if (sides !== 4) { // the sequential numbering above must not clash: re-assign cleanly if it did
      const used = new Set(faces.map(f => f.value));
      if (used.size !== sides) { faces.forEach((f, i) => f.value = i + 1); }
    }
  }

  // ---------- textures (shared per die type) ----------
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function atlasTexture(sides, labelColor) {
    const cell = 128, cols = 5, rows = Math.ceil(sides / cols);
    const cv = document.createElement("canvas");
    cv.width = cell * cols; cv.height = cell * rows;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = labelColor; ctx.strokeStyle = labelColor;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let v = 1; v <= sides; v++) {
      const col = (v - 1) % cols, row = Math.floor((v - 1) / cols), x = col * cell, y = row * cell;
      if (sides === 6) {
        PIPS[v].forEach(k => { ctx.beginPath(); ctx.arc(x + cell * (0.22 + 0.28 * (k % 3)), y + cell * (0.22 + 0.28 * Math.floor(k / 3)), cell * 0.095, 0, Math.PI * 2); ctx.fill(); });
      } else {
        ctx.font = "bold " + (v >= 10 ? 74 : 88) + "px 'Segoe UI', Arial, sans-serif";
        ctx.fillText(String(v), x + cell / 2, y + cell / 2 + 4);
        if (v === 6 || v === 9) { ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x + cell * 0.32, y + cell * 0.88); ctx.lineTo(x + cell * 0.68, y + cell * 0.88); ctx.stroke(); }
      }
    }
    const tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = 4;
    return { tex, cols, rows };
  }

  const templates = {};
  function template(sides, labelColor) {
    const key = sides + labelColor;
    if (templates[key]) return templates[key];
    const shape = SHAPES[sides];
    const body = shape.make();
    const faces = extractFaces(body);
    numberFaces(faces, sides);
    const atlas = atlasTexture(sides, labelColor);
    // one mesh holds every number: a flat quad per face, UV-mapped to its cell of the atlas
    const pos = [], uv = [], idx = [];
    faces.forEach((f, i) => {
      const size = sides === 6 ? f.rMin * Math.SQRT2 * 0.9 : f.rMin * ({ 4: 1.25, 8: 1.05, 10: 1.05, 12: 1.3, 20: 0.95 })[sides];
      const up = f.upv, right = new T.Vector3().crossVectors(up, f.normal).normalize();
      const c = f.center.clone().addScaledVector(f.normal, 0.004);
      const col = (f.value - 1) % atlas.cols, row = Math.floor((f.value - 1) / atlas.cols);
      const u0 = col / atlas.cols, u1 = (col + 1) / atlas.cols, v1 = 1 - row / atlas.rows, v0 = 1 - (row + 1) / atlas.rows;
      [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].forEach(q => {
        const p = c.clone().addScaledVector(right, q[0] * size / 2).addScaledVector(up, q[1] * size / 2);
        pos.push(p.x, p.y, p.z); uv.push(q[2], q[3]);
      });
      const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const lg = new T.BufferGeometry();
    lg.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    lg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    lg.setIndex(idx);
    const lm = new T.MeshBasicMaterial({ map: atlas.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const t = { body, labelGeo: lg, labelMat: lm, faces, restY: faces[0].center.dot(faces[0].normal) };
    templates[key] = t;
    return t;
  }

  function shadowTexture() {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d"), grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, "rgba(0,0,0,.65)"); grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(cv);
  }

  const easeOut = t => 1 - Math.pow(1 - t, 3);

  // ---------- the tray ----------
  class DiceTray {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
      this.renderer.outputEncoding = T.sRGBEncoding;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
      this.scene.add(new T.HemisphereLight(0xffffff, 0x556070, 0.85));
      const sun = new T.DirectionalLight(0xffffff, 0.85); sun.position.set(-4, 10, 6); this.scene.add(sun);
      this.shadowTex = shadowTexture();
      this.dice = [];       // { group, body, shadow, sides, tpl }
      this.speed = 1;
      this.labelColor = "#1b1f3a";
      this.onImpact = null;
      this._raf = 0;
      this.cameraAngle = 62; // degrees above the tray
      this.resize();
      if (window.ResizeObserver) new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    }

    // shadows are soft blobs, so the tray background is just the page; light/dark needs only a redraw
    setTheme() { this.render(); }

    resize() {
      const w = this.canvas.parentElement.clientWidth, h = this.canvas.parentElement.clientHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.fitCamera();
      this.render();
    }

    fitCamera() {
      const n = Math.max(1, this.dice.length || this._plannedCount || 1);
      const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.7))));
      const rows = Math.ceil(n / cols);
      const W = cols * 2.9, D = rows * 2.9;
      const fov = this.camera.fov * Math.PI / 180;
      const L = Math.max(9.5, Math.max(W * 1.2 / this.camera.aspect, D * 1.7) / (2 * Math.tan(fov / 2)));
      const a = this.cameraAngle * Math.PI / 180;
      this.camera.position.set(0, L * Math.sin(a), L * Math.cos(a));
      this.camera.lookAt(0, 0, 0);
    }

    setCameraAngle(deg) { this.cameraAngle = Math.min(85, Math.max(25, deg)); this.fitCamera(); this.render(); }

    // where each die rests (grid layout, centred)
    _targets(n) {
      const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.7))));
      const rows = Math.ceil(n / cols);
      return Array.from({ length: n }, (_, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        const inRow = r === rows - 1 ? n - r * cols : cols;
        return new T.Vector3((c - (inRow - 1) / 2) * 2.9 + (Math.random() - .5) * .35, 0, (r - (rows - 1) / 2) * 2.9 + (Math.random() - .5) * .35);
      });
    }

    _clear() {
      this.dice.forEach(d => { this.scene.remove(d.group); this.scene.remove(d.shadow); d.body.material.dispose(); d.shadow.material.dispose(); });
      this.dice = [];
    }

    _tint(spec) {
      if (spec.dropped) return 0x6b6f86;
      if (spec.weighted) return 0xe8a79e;
      if (spec.exploded) return 0xffc27a;
      return spec.color || (root.DicePrefs && root.DicePrefs.color) || 0xf4f1ea;
    }

    _build(specs) {
      this._clear();
      this._plannedCount = specs.length;
      this.fitCamera();
      const targets = this._targets(specs.length);
      specs.forEach((s, i) => {
        const tpl = template(s.sides, (root.DicePrefs && root.DicePrefs.label) || this.labelColor);
        const mat = new T.MeshStandardMaterial({ color: this._tint(s), roughness: 0.38, metalness: 0.05, flatShading: true });
        const body = new T.Mesh(tpl.body, mat);
        const labels = new T.Mesh(tpl.labelGeo, tpl.labelMat);
        const group = new T.Group(); group.add(body); group.add(labels);
        const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false }));
        shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01;
        this.scene.add(group); this.scene.add(shadow);
        // final orientation: the face showing s.value points up, number upright, small random twist
        const face = tpl.faces.find(f => f.value === s.value);
        const q1 = new T.Quaternion().setFromUnitVectors(face.normal, UP);
        const u = face.upv.clone().applyQuaternion(q1);
        const ang = Math.atan2(new T.Vector3().crossVectors(u, SCREEN_UP).dot(UP), u.dot(SCREEN_UP)) + (Math.random() - .5) * 0.6;
        const qFinal = new T.Quaternion().setFromAxisAngle(UP, ang).multiply(q1);
        const d = { group, body, shadow, sides: s.sides, tpl, spec: s, target: targets[i], qFinal, restY: tpl.restY };
        d.target.y = tpl.restY;
        this.dice.push(d);
      });
    }

    // place dice instantly (no animation)
    show(specs) {
      cancelAnimationFrame(this._raf);
      this._build(specs);
      this.dice.forEach(d => this._pose(d, 1));
      this.render();
    }

    _pose(d, t) {
      if (t >= 1) {
        d.group.position.copy(d.target); d.group.quaternion.copy(d.qFinal);
        d.shadow.position.set(d.target.x, 0.01, d.target.z); d.shadow.scale.setScalar(d.restY * 2.6); d.shadow.material.opacity = 0.9;
        return;
      }
      const p = d.path, e = easeOut(t);
      // horizontal travel
      d.group.position.x = p.start.x + (d.target.x - p.start.x) * e;
      d.group.position.z = p.start.z + (d.target.z - p.start.z) * e;
      // vertical: fall, then 3 shrinking bounces
      let h = 0;
      if (t < p.seg[0]) { const u = t / p.seg[0]; h = p.start.y * (1 - u * u); }
      else {
        let k = 0, a = p.seg[0];
        while (k < 3 && t > a + p.seg[k + 1]) { a += p.seg[k + 1]; k++; }
        const u = Math.min(1, (t - a) / p.seg[Math.min(k + 1, 3)]);
        h = p.amp * Math.pow(0.42, k) * 4 * u * (1 - u);
      }
      d.group.position.y = d.restY + h;
      // spin down to the final orientation
      const spin = new T.Quaternion().setFromAxisAngle(p.axis, p.turns * (1 - e));
      d.group.quaternion.copy(spin.multiply(d.qFinal));
      // shadow follows and fades with height
      d.shadow.position.set(d.group.position.x, 0.01, d.group.position.z);
      d.shadow.scale.setScalar(d.restY * 2.6 * (1 + h * 0.12));
      d.shadow.material.opacity = Math.max(0.15, 0.9 - h * 0.12);
      // impact events at the end of each fall/bounce
      p.impacts.forEach(im => { if (!im.done && t >= im.t) { im.done = true; if (this.onImpact) this.onImpact(im.s, d); } });
    }

    // throw the dice; resolves when every die has settled
    roll(specs) {
      cancelAnimationFrame(this._raf);
      this._build(specs);
      const now = performance.now();
      this.dice.forEach((d, i) => {
        const seg = [0.34, 0.28, 0.2, 0.18];
        d.path = {
          start: new T.Vector3((Math.random() - .5) * 8 + d.target.x * 0.3, 6 + Math.random() * 2.5, 10 + Math.random() * 3),
          seg, amp: 2.6 + Math.random() * 1.4,
          axis: new T.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(),
          turns: Math.PI * (7 + Math.random() * 5),
          impacts: [{ t: seg[0], s: 1 }, { t: seg[0] + seg[1], s: 0.6 }, { t: seg[0] + seg[1] + seg[2], s: 0.35 }].map(x => ({ ...x, done: false }))
        };
        d.t0 = now + i * 35;
        d.dur = (1250 + Math.random() * 350) / (this.speed = (root.DicePrefs && root.DicePrefs.speed) || 1);
        this._pose(d, 0);
      });
      return new Promise(resolve => {
        const tick = () => {
          const tnow = performance.now();
          let allDone = true;
          this.dice.forEach(d => {
            const t = Math.max(0, Math.min(1, (tnow - d.t0) / d.dur));
            this._pose(d, t);
            if (t < 1) allDone = false;
          });
          this.render();
          if (allDone) resolve(); else this._raf = requestAnimationFrame(tick);
        };
        tick();
      });
    }

    // glow a die (used for critical hits)
    glow(index, hex) {
      const d = this.dice[index]; if (!d) return;
      d.body.material.emissive = new T.Color(hex); d.body.material.emissiveIntensity = 0.55;
      this.render();
    }

    // which number is actually facing up right now? (used by tests and accessibility)
    topValue(i) {
      const d = this.dice[i]; let best = -2, val = 0;
      d.tpl.faces.forEach(f => { const y = f.normal.clone().applyQuaternion(d.group.quaternion).y; if (y > best) { best = y; val = f.value; } });
      return val;
    }

    render() { this.renderer.render(this.scene, this.camera); }
  }

  root.DiceTray = DiceTray;
})(window);
