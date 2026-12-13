import { clamp } from "./quest.mjs";
import { stepControls } from "./input.mjs";

const { PI, sin, cos } = Math,
  tau = 2 * PI;
const urls = [
  "./art/court.webp",
  "./art/maple.webp",
  "./art/hall.webp",
  "./art/shen.webp",
  "./art/spirits.webp",
];
let ready;
export function preload() {
  return (ready ??= Promise.all(
    urls.map(async (url) => {
      const image = new Image();
      image.src = new URL(url, document.baseURI).href;
      await image.decode();
      if (url !== urls[3]) return image;
      // Alpha-test the faint residual matte once, before scaling animation cells.
      const atlas = document.createElement("canvas");
      atlas.width = image.width;
      atlas.height = image.height;
      const ink = atlas.getContext("2d");
      ink.drawImage(image, 0, 0);
      const pixels = ink.getImageData(0, 0, atlas.width, atlas.height);
      for (let i = 3; i < pixels.data.length; i += 4)
        pixels.data[i] = Math.max(0, ((pixels.data[i] - 70) * 255) / 185);
      ink.putImageData(pixels, 0, 0);
      return atlas;
    }),
  ).catch((e) => {
    ready = null;
    throw e;
  }));
}
// Art frames include a ground pivot. Animation moves the pivot in world space,
// independently of how far a blade or scarf extends beyond the body.
const heroFrames = [
  [0, 0, 433, 442, 221, 412],
  [446, 0, 439, 440, 196, 409],
  [894, 0, 433, 444, 238, 390],
  [1330, 0, 444, 442, 243, 369],
  [0, 447, 438, 440, 196, 853 - 447],
  [442, 446, 441, 441, 219, 410],
  [890, 445, 432, 442, 212, 416],
  [1330, 445, 444, 442, 224, 383],
];
const enemyFrames = {
  shade: [0, 0, 563, 724, 235, 658, 1.92],
  caster: [567, 0, 479, 724, 243, 695, 2.47],
  guard: [1047, 0, 488, 724, 238, 686, 2.83],
  king: [1535, 0, 637, 724, 323, 712, 3.8],
};
const lamps = [
  [
    [0.103, 0.293],
    [0.04, 0.55],
    [0.893, 0.295],
    [0.959, 0.55],
    [0.36, 0.085],
    [0.64, 0.085],
    [0.5, 0.16],
  ],
  [
    [0.102, 0.6],
    [0.134, 0.823],
    [0.85, 0.853],
    [0.922, 0.6],
    [0.37, 0.078],
    [0.611, 0.05],
  ],
  [
    [0.3, 0.125],
    [0.682, 0.125],
    [0.127, 0.374],
    [0.87, 0.355],
    [0.245, 0.84],
    [0.734, 0.82],
  ],
];
const random = () => Math.random() - 0.5;
const fade = (x) => clamp(x, 0, 1);
function circle(c, x, y, r, col, width = 0, alpha = 1) {
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, tau);
  if (width) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
  c.restore();
}
function light(c, x, y, r, col, amount = 0.6, flat = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  c.globalAlpha *= amount;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, col);
  g.addColorStop(0.4, col + "66");
  g.addColorStop(1, col + "00");
  circle(c, 0, 0, r, g);
  c.restore();
}
function star(c, x, y, r, col, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const size = i % 2 ? 0.126 * r : i % 4 === 0 ? r : 0.57 * r;
    c.lineTo(size * cos((i * PI) / 4), size * sin((i * PI) / 4));
  }
  c.closePath();
  c.fill();
  c.restore();
}
function drawFrame(c, image, frame, x, y, scale, flip, tilt = 0, alpha = 1) {
  const [sx, sy, w, h, px, py] = frame;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(flip ? -scale : scale, scale);
  c.globalAlpha *= alpha;
  c.drawImage(image, sx, sy, w, h, -px, -py, w, h);
  c.restore();
}
function warning(c, e, u) {
  const f = e.target,
    phase = 1 - e.windup / e.duration,
    r = f.radius * u;
  c.save();
  c.translate(f.x * u, f.z * u * 0.605);
  c.scale(1, 0.605);
  const col = e.type === "caster" ? "#ff529e" : "#ff4134";
  circle(c, 0, 0, r, col, 0, 0.12);
  circle(c, 0, 0, r * phase, col, 0, 0.18 + phase * 0.14);
  circle(c, 0, 0, r, col, 2.3);
  circle(c, 0, 0, phase * r, "#ffcd92", 1.6, 0.91);
  c.rotate(phase * 1.32);
  for (let i = 0; i < 8; i++) {
    star(c, r, 0, r * 0.077, "#ffcb78", 0);
    c.rotate(PI / 4);
  }
  c.restore();
}
// The trail follows the attack facing and sweep, not a screen-aligned overlay.
function slash(c, e, k, u) {
  const heavy = e.combo === 3,
    reverse = e.combo === 2,
    r = (e.wide ? 5.5 : heavy ? 3.8 : 3.35) * u;
  c.save();
  c.translate(e.x * u, e.z * 0.605 * u - u * 0.78);
  c.scale(1, 0.565);
  c.rotate(e.dir - PI / 2);
  if (reverse) c.scale(1, -1);
  const a = -1.92 + k * 1.24,
    b = a + (heavy ? 5.87 : 2.84) * Math.min(1, 0.42 + k * 2.47);
  c.globalAlpha = (1 - k) ** 0.72;
  c.globalCompositeOperation = "lighter";
  for (let layer = 0; layer < 4; layer++) {
    const radius = r * (0.77 + 0.18 * k - layer * 0.048);
    c.beginPath();
    c.arc(0, 0, radius, a, b);
    for (let j = 36; j >= 0; j--) {
      const t = j / 36,
        ang = a + (b - a) * t,
        size = radius * (1 - (layer === 0 ? 0.045 : 0.158) * sin(t * PI));
      c.lineTo(cos(ang) * size, sin(ang) * size);
    }
    c.fillStyle =
      layer === 0
        ? "#fffbd4"
        : heavy
          ? ["", "#ffad2bdf", "#ef561568", "#fa3e1529"][layer]
          : ["", "#5beaffc9", "#21b4da66", "#21b4da27"][layer];
    c.fill();
  }
  star(c, r * 0.92 * cos(b), r * 0.92 * sin(b), u * 0.61, "#fffed2", b);
  c.restore();
}
// Lightning is anchored to both contact points, even when the camera moves.
function arc(c, e, u, k) {
  const dx = e.x - e.from.x,
    dy = (e.z - e.from.z) * 0.605;
  const n = Math.max(6, Math.ceil(Math.hypot(dx, dy) * 3.2));
  c.save();
  c.translate(e.from.x * u, (e.from.z * 0.605 - (e.first ? 1.52 : 1)) * u);
  c.beginPath();
  c.moveTo(0, 0);
  for (let j = 1; j <= n; j++) {
    const p = j / n;
    const jolt =
      sin(p * PI) *
      (sin(j * 41 + e.jitter * 5 + Math.floor(k * 6)) * 0.23 +
        0.06 * cos(j * 14));
    const a = dx * p - 0.26 * jolt * dy,
      b = (dy + (e.first ? 0.52 : 0)) * p + 0.26 * jolt * dx;
    c.lineTo(a * u, b * u);
    if (j % 5 === 1 && j < n - 1) {
      c.lineTo((a + 0.27) * u, (b - 0.34) * u);
      c.lineTo((a + 0.53) * u, (b - 0.37) * u);
      c.moveTo(a * u, b * u);
    }
  }
  c.lineJoin = "round";
  c.globalCompositeOperation = "lighter";
  for (const [size, col] of [
    [0.31, "#344ac26b"],
    [0.115, "#6c9cff"],
    [0.042, "#ecffff"],
  ]) {
    c.strokeStyle = col;
    c.lineWidth =
      Math.max(1.15, size * u * (e.heavy ? 1.45 : 1)) * (1 - k * 0.7);
    c.stroke();
  }
  c.restore();
}
function butterfly(c, x, y, r, t, heading) {
  c.save();
  c.translate(x, y);
  c.rotate(heading);
  light(c, 0, 0, r * 2.65, "#17f2c3", 0.69);
  c.scale(r * (0.72 + 0.28 * sin(16 * t)), r);
  for (let side = 0; side < 2; side++) {
    c.scale(-1, 1);
    c.fillStyle = "#affff0";
    c.beginPath();
    c.moveTo(0, 0.18);
    c.quadraticCurveTo(-0.14, -0.57, 1.24, -0.97);
    c.quadraticCurveTo(1.13, -0.04, 0.53, 0.13);
    c.quadraticCurveTo(1.14, 0.51, 0.48, 0.89);
    c.quadraticCurveTo(0.19, 0.55, 0, 0.18);
    c.fill();
    c.fillStyle = "#28d7ad";
    c.beginPath();
    c.moveTo(0.1, 0.1);
    c.lineTo(0.9, -0.62);
    c.lineTo(0.5, -0.09);
    c.fill();
  }
  star(c, 0, 0, 0.84, "#fffad1", PI / 2);
  c.restore();
}
function effects(c, e, u, t) {
  const k = (t - e.born) / e.duration,
    x = e.x * u,
    y = e.z * 0.605 * u,
    alpha = 1 - k;
  c.save();
  c.globalAlpha = alpha;
  if (e.kind === "slash") slash(c, e, k, u);
  else if (e.kind === "arc") arc(c, e, u, k);
  else if (e.kind === "hit" || e.kind === "hurt") {
    const col = e.kind === "hurt" ? "#ff6651" : e.heavy ? "#ffd16b" : "#fff8cd",
      size = Math.max(16, u * (e.heavy ? 0.81 : 0.59));
    const py = y - u * (1.87 + k * 1.56),
      px = x + e.jitter * u;
    if (k < 0.37) {
      star(c, x, y - u * 0.93, u * 1.24 * (1 - k * 2), col, e.jitter);
      light(c, x, y - u * 0.93, u * 1.22, col, 0.86);
    }
    c.globalAlpha = fade((1 - k) * 3);
    c.textAlign = "center";
    c.font = "italic bold " + size + "px Georgia";
    c.strokeStyle = "#220e19";
    c.fillStyle = col;
    c.lineWidth = size * 0.131;
    c.strokeText(e.n, px, py);
    c.fillText(e.n, px, py);
  } else if (e.kind === "spark") {
    const dx = cos(e.a) * e.speed * k,
      dy = sin(e.a) * e.speed * k + 1.96 * k * k;
    star(c, x + dx * u, y + (dy - 0.88) * u, u * e.size * alpha, e.color, e.a);
  } else if (e.kind === "bolt") {
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 1; i < 14; i++)
      c.lineTo(x + u * (i * 0.08 + random() * 0.71), y - u * i * 0.68);
    c.lineWidth = 6;
    c.strokeStyle = "#6adaff";
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = "#fff";
    c.stroke();
  } else {
    const hot = e.kind === "strike",
      burst = e.kind === "burst",
      r = u * (e.r || e.radius || (burst ? 13 : 3.8)),
      a = hot
        ? "#ff3b21"
        : e.kind === "storm"
          ? "#70abff"
          : e.kind === "surge"
            ? "#34f6b6"
            : e.kind === "perfect"
              ? "#53fff5"
              : "#ffb428";
    c.globalCompositeOperation = "lighter";
    light(c, x, y, r, a, 0.56, 0.6);
    for (let j = 0; j < 3; j++) {
      c.save();
      c.translate(x, y);
      c.scale(1, 0.605);
      const d = r * Math.sqrt(k) * (0.82 + j * 0.09);
      circle(
        c,
        0,
        0,
        d,
        j === 1 ? "#fffbdb" : a,
        1 + alpha * (j === 1 ? 2 : 6),
        0.85,
      );
      for (let n = 0; n < 12; n++) {
        c.rotate(tau / 12);
        star(c, d, 0, u * (burst ? 0.5 : 0.19), a, k);
      }
      c.restore();
    }
    if (burst)
      for (let j = 0; j < 25; j++) {
        const angle = (j * tau) / 25,
          rad = k * r;
        light(
          c,
          x + cos(angle) * rad,
          y + 0.605 * sin(angle) * rad - 2 * u * k,
          u * 0.32,
          "#ffc241",
          0.86,
          8,
        );
      }
  }
  c.restore();
}
export function createStage(canvas, images, q, I, controls) {
  const c = canvas.getContext("2d", { alpha: false });
  const hero = images[3],
    enemy = images[4];
  let W,
    H,
    id,
    last = 0,
    t = 0,
    shake = 0,
    panX = 0,
    panY = 0,
    fadeIn = 0,
    dirty = true,
    face = false;
  // A tiny cached colour wash extends the court behind the portrait controls.
  const wash = document.createElement("canvas");
  wash.width = 28;
  wash.height = 22;
  let washStage = -1;
  const fx = [],
    echoes = [];
  let targets = [];
  canvas.dataset.backend = "canvas-2.5d";
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const r = Math.min(
      devicePixelRatio || 1,
      2,
      Math.sqrt(2600000 / Math.max(1, w * h)),
    );
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
    W = w;
    H = h;
    dirty = true;
    c.setTransform(r, 0, 0, r, 0, 0);
    c.imageSmoothingEnabled = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  function receive(e) {
    controls.event(e);
    if (e.kind === "arrive") {
      I.tapTime = 0;
      face = false;
      fx.length = 0;
      echoes.length = 0;
      fadeIn = 0.39;
      panX = panY = 0;
      return;
    }
    const duration = {
      hit: 0.68,
      hurt: 0.81,
      slash: 0.255,
      arc: 0.24,
      storm: 0.48,
      surge: 0.53,
      burst: 1.05,
      perfect: 0.5,
      fire: 0.56,
      bolt: 0.32,
      strike: 0.36,
    }[e.kind];
    if (duration) fx.push({ ...e, jitter: random() * 0.88, born: t, duration });
    if (
      ["hit", "hurt", "vanish", "break", "fire", "burst", "perfect"].includes(
        e.kind,
      )
    ) {
      const heavy = e.heavy || e.kind !== "hit";
      shake = Math.max(shake, heavy ? 0.14 : 0.052);
      if (!controls.reduced())
        for (let j = 0; j < (heavy ? 22 : 8); j++) {
          fx.push({
            kind: "spark",
            x: e.x,
            z: e.z,
            born: t,
            duration: 0.22 + Math.random() * 0.44,
            a: Math.random() * tau,
            speed: 1.15 + Math.random() * 2.29,
            size: 0.065 + Math.random() * 0.175,
            color:
              e.kind === "vanish" ? "#86fff6" : j % 2 ? "#fff5cd" : "#ff9932",
          });
        }
    }
  }
  function draw(dt) {
    const h = q.hero,
      soft = controls.reduced(),
      portrait = H > W;
    if (I.aim) {
      let best = Infinity;
      q.target = null;
      for (const a of targets) {
        const d = Math.hypot(a.x - I.aim.x, a.y - I.aim.y);
        if (d < a.r && d < best) {
          best = d;
          q.target = a.id;
        }
      }
      I.aim = null;
    }
    if (dt > 0) stepControls(q, I, dt);
    t += dt;
    shake *= Math.exp(-dt * 13);
    fadeIn = Math.max(0, fadeIn - dt);
    for (const e of q.events) receive(e);
    q.events.length = 0;
    const zoom = soft
      ? 1
      : 1 + shake * 0.102 + 0.036 * sin((h.burst / 0.88) * PI);
    const w =
      (portrait
        ? Math.max(W * 1.24, Math.min(H * 1.21, W * 1.57))
        : Math.max(W, H * 1.64)) * zoom;
    const bh = (portrait ? w * 0.69 : Math.max(w / 1.98, H)) * zoom;
    const u = w / 23.2,
      zUnit = bh * 0.049;
    const sx = clamp(h.x * u * 0.8, (W - w) / 2, (w - W) / 2);
    const sy = portrait
      ? 0
      : clamp(h.z * zUnit * 0.32, (H - bh) / 2, (bh - H) / 2);
    panX += (sx - panX) * Math.min(1, dt * 8);
    panY += (sy - panY) * Math.min(1, dt * 8);
    const px = W / 2 - panX + (soft ? 0 : random() * shake * u * 1.85),
      py = H / 2 - panY + (soft ? 0 : random() * shake * u * 1.8);
    c.fillStyle = "#07111d";
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(px, py);
    const img = images[q.stage];
    if (portrait) {
      const backdrop = c.createLinearGradient(0, -H * 0.5, 0, H * 0.5);
      if (washStage !== q.stage) {
        washStage = q.stage;
        wash.getContext("2d").drawImage(img, 0, 0, wash.width, wash.height);
      }
      c.drawImage(wash, -w / 2, -H * 0.55, w, H * 1.1);
      backdrop.addColorStop(0, "#0813227d");
      backdrop.addColorStop(0.25, "#07111d");
      backdrop.addColorStop(0.75, "#07111d");
      backdrop.addColorStop(1, "#081322a8");
      c.fillStyle = backdrop;
      c.fillRect(-w, -H / 2, 2 * w, H);
    }
    c.drawImage(img, -w / 2, -bh / 2, w, bh);
    if (!soft) {
      c.globalCompositeOperation = "lighter";
      lamps[q.stage].forEach(([x, y], j) =>
        light(
          c,
          (x - 0.5) * w,
          (y - 0.5) * bh,
          u * 1.86,
          q.stage === 2 ? "#0cd9be" : "#ff942a",
          0.17 + 0.065 * sin(j + t * 4),
        ),
      );
      c.globalCompositeOperation = "source-over";
    }
    c.translate(0, 0.069 * bh);
    // All combat indicators use the same foreshortened ground coordinates.
    const T = zUnit / (u * 0.605);
    c.save();
    c.scale(1, T);
    if (q.field) {
      const { x, z, r, next } = q.field;
      c.save();
      c.translate(x * u, z * 0.605 * u);
      c.scale(1, 0.605);
      c.rotate(soft ? 0 : t * 0.84);
      light(c, 0, 0, u * r, "#5993ff", 0.55);
      circle(c, 0, 0, u * r, "#96caff", 2, 0.8);
      circle(c, 0, 0, u * r * 0.91, "#a7dcff", 1, 0.7);
      for (let j = 0; j < 8; j++) {
        c.rotate(PI / 4);
        star(c, r * 0.95 * u, 0, (0.32 - next * 0.25) * u, "#ccf7ff", 0);
      }
      c.restore();
    }
    for (const e of q.foes) if (e.windup > 0) warning(c, e, u);
    for (const m of q.trails) {
      light(
        c,
        m.x * u,
        m.z * 0.605 * u,
        u * 1.28,
        "#ff4c13",
        Math.min(0.88, m.life),
        0.65,
      );
      star(
        c,
        m.x * u,
        (m.z * 0.605 - 0.12) * u,
        u * (0.22 + 0.09 * sin(16 * t + m.x)),
        "#ffd53f",
        PI / 2,
      );
    }
    c.restore();
    const figures = [...q.foes, h].sort((a, b) => a.z - b.z);
    for (const a of figures) {
      const x = a.x * u,
        y = a.z * zUnit;
      light(
        c,
        x,
        y,
        u * (a.type === "king" ? 2.5 : 1.45),
        "#01020b",
        0.94,
        0.34,
      );
    }
    const playerX = h.x * u,
      playerY = h.z * zUnit;
    const tint =
      q.path === "spirit"
        ? "#65ffcf"
        : q.path === "thunder"
          ? "#81caff"
          : "#ffd676";
    light(
      c,
      playerX,
      playerY,
      u * 2.44,
      q.focus ? "#54f7fe" : tint,
      0.37,
      0.53,
    );
    c.save();
    c.translate(playerX, playerY);
    c.scale(1, 0.55);
    circle(c, 0, 0, 1.05 * u, tint, 1.55, 0.84);
    circle(c, 0, 0, 0.97 * u, "#fffad3", 0.7, 0.76);
    c.restore();
    if (Math.abs(sin(h.dir)) > 0.06) face = sin(h.dir) < 0;
    if (h.dash > 0 && !soft) echoes.push({ x: h.x, z: h.z, born: t, face });
    for (let j = echoes.length - 1; j >= 0; j--) {
      const a = echoes[j],
        age = t - a.born;
      if (age > 0.21) echoes.splice(j, 1);
      else
        drawFrame(
          c,
          hero,
          heroFrames[7],
          a.x * u,
          a.z * zUnit,
          u / 175,
          a.face,
          0,
          0.29 * (1 - age / 0.21),
        );
    }
    targets = [];
    for (const a of figures) {
      const x = a.x * u,
        y = a.z * zUnit;
      if (a === h) {
        const index =
          h.dash > 0
            ? 7
            : h.burst ||
                h.cast ||
                (q.path !== "sword" && h.swing && h.combo !== 2)
              ? 6
              : h.swing > 0
                ? h.combo === 2
                  ? 5
                  : 4
                : h.run > 0.1
                  ? [1, 2, 3, 2][Math.floor(h.step * 0.94) % 4]
                  : 0;
        const lift = soft
          ? 0
          : h.run
            ? u * Math.abs(sin(h.step)) * 0.092
            : u * 0.016 * sin(t * 3.4);
        const tilt = h.flash > 0.06 ? (face ? 0.13 : -0.13) : 0;
        drawFrame(
          c,
          hero,
          heroFrames[index],
          x,
          y - lift,
          u / 166,
          face,
          tilt,
          h.inv > 0 && h.flash > 0 ? 0.69 : 1,
        );
        if (h.cast || h.burst || (q.path !== "sword" && h.swing))
          light(
            c,
            x + (face ? -1 : 1) * u * 0.73,
            y - u * 1.98,
            u * 1.57,
            tint,
            0.81,
          );
        continue;
      }
      const frame = enemyFrames[a.type],
        flying = ["king", "caster"].includes(a.type),
        d = frame[6] * u;
      const load = a.windup ? 1 - a.windup / a.duration : 0;
      const jump = soft
        ? 0
        : flying
          ? (0.21 + 0.09 * cos(t * 3.7 + a.id)) * u
          : Math.abs(sin(a.step)) * 0.145 * u;
      targets.push({
        id: a.id,
        x: x + px,
        y: y + py + 0.069 * bh - d * 0.5 - jump,
        r: Math.max(29, d * 0.61),
      });
      const flip = x < playerX;
      if (q.target === a.id) {
        c.save();
        c.translate(x, y);
        c.scale(1, 0.54);
        c.rotate(t * 0.57);
        c.strokeStyle = "#ffe291";
        c.lineWidth = 2.25;
        for (let j = 0; j < 4; j++) {
          c.beginPath();
          c.arc(0, 0, u * 1.28, 0.25, 1.12);
          c.stroke();
          c.rotate(PI / 2);
        }
        c.restore();
      }
      if (a.type === "caster" && load) {
        const lift = sin(PI * load) * 2.4;
        for (let j = 0; j < 7; j++) {
          const p = Math.max(0, load - j * 0.017);
          light(
            c,
            x + (a.target.x * u - x) * p,
            y + (a.target.z * zUnit - y) * p - (lift + 1.7 * (1 - p)) * u,
            u * (0.53 - j * 0.05),
            j ? "#ed60ff" : "#fff0fb",
            0.95,
          );
        }
      }
      if (a.rage || load)
        light(c, x, y - d * 0.38, 1.1 * d, "#ff2a19", 0.15 + 0.37 * load);
      c.save();
      if (a.flash > 0) c.filter = "brightness(1.9) saturate(.52)";
      const lunge =
        sin((PI * (a.recover || 0)) / 0.25) * (flying ? 0.3 : 0.62) * u;
      drawFrame(
        c,
        enemy,
        frame,
        x + sin(a.dir) * lunge,
        y - jump - load * u * 0.18 - 0.54 * cos(a.dir) * lunge,
        d / 724,
        flip,
        (flip ? -1 : 1) * (a.flash * 1.2 + load * 0.11 - lunge * 0.004),
      );
      c.restore();
      if (a.type !== "king") {
        const b = a.type === "guard" ? u * 1.82 : u * 1.36,
          top = y - jump - d - 0.106 * u;
        c.fillStyle = "#130b17";
        c.fillRect(x - b / 2 - 1, top - 1, b + 2, 5);
        c.fillStyle = a.type === "caster" ? "#ec95ff" : "#ff6251";
        c.fillRect(x - b / 2, top, (b * a.hp) / a.max, 3);
      }
      if (a.windup > 0)
        star(
          c,
          x,
          y - d - jump - 0.4 * u,
          0.19 * u + load * 0.12 * u,
          "#ffb743",
          PI / 2,
        );
    }
    if (q.path === "spirit") {
      const phase = soft ? 0.35 : t;
      for (let i = 0; i < (q.surge ? 4 : 2); i++) {
        const a = i * PI * 0.5 + phase * (q.surge ? 3.9 : 1.9);
        const orbit = q.surge ? a : phase * 1.9 + i * PI;
        butterfly(
          c,
          playerX + cos(orbit) * u * 1.33,
          playerY - (1.35 + 0.62 * sin(orbit)) * u,
          u * 0.27,
          phase + i,
          sin(orbit) * 0.76,
        );
      }
      for (const w of q.wisps) {
        const x = w.x * u,
          y = w.z * zUnit - u;
        if (!soft)
          for (let k = 1; k <= 5; k++)
            light(
              c,
              x - k * 0.24 * u * sin(w.dir),
              y + k * 0.24 * zUnit * cos(w.dir),
              u * (0.45 - 0.065 * k),
              "#55ffd6",
              0.83 - k * 0.11,
            );
        butterfly(
          c,
          x,
          y,
          u * (w.heavy ? 0.47 : w.passive ? 0.24 : 0.34),
          phase,
          w.dir,
        );
      }
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i];
      if (t - e.born >= e.duration) fx.splice(i, 1);
      else {
        c.save();
        c.scale(1, T);
        effects(c, e, u, t);
        c.restore();
      }
    }
    if (!soft)
      for (let i = 0; i < 56; i++) {
        const r = (i * 7.89 + t * (0.053 + (i % 4) * 0.024)) % 1;
        const x = w * (((i * 0.711) % 1) - 0.5) + u * sin(i + 3 * r),
          y = bh * (0.49 - r);
        c.globalAlpha = sin(r * PI) * 0.82;
        star(
          c,
          x,
          y,
          1 + (i % 4) * 0.71,
          i % 3 === 0 ? "#ff9958" : "#ffdd8c",
          r * 3 + i,
        );
        if (i % 7 === 0) light(c, x, y, 11, "#ff712d", 0.55);
        c.globalAlpha = 1;
      }
    c.restore();
    if (portrait) {
      for (const sign of [-1, 1]) {
        const y = py + sign * bh * 0.5,
          g = c.createLinearGradient(0, y - 45 * sign, 0, y + 38 * sign);
        g.addColorStop(0, "#07111d00");
        g.addColorStop(0.55, "#07111d");
        g.addColorStop(1, "#07111d00");
        c.fillStyle = g;
        c.fillRect(0, y - 48, W, 96);
      }
    }
    if (fadeIn > 0 && !soft) {
      c.fillStyle = "rgba(7,12,21," + fadeIn / 0.4 + ")";
      c.fillRect(0, 0, W, H);
    }
  }
  function frame(now) {
    id = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.07, (now - last) / 1000) : 0;
    last = now;
    if (!dirty && controls.paused()) return;
    draw(controls.paused() ? 0 : dt);
    dirty = false;
    controls.update(now);
  }
  id = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(id);
    observer.disconnect();
  };
}
