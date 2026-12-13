import { advance } from "./quest.mjs";

export function controls() {
  return {
    x: 0,
    z: 0,
    burst: false,
    fire: false,
    roll: false,
    attack: false,
    tap: false,
    tapTime: 0,
    aim: null,
  };
}
export function stepControls(q, I, dt) {
  // Buffer a single tap until the first strike connects, including the approach.
  if (I.tap) I.tapTime = 2.6;
  if (I.roll || I.fire || I.burst || Math.hypot(I.x, I.z) > 0.1)
    I.tapTime = I.tap ? 0.24 : 0;
  const input = {
    x: I.x,
    z: I.z,
    attack: I.attack || I.tapTime > 0,
    fire: I.fire,
    burst: I.burst,
    roll: I.roll,
  };
  for (let remain = dt; remain > 0; remain -= 1 / 60) {
    const swing = q.hero.swing;
    advance(q, Math.min(remain, 1 / 60), input);
    if (q.hero.swing > swing) {
      I.tapTime = 0;
      input.attack = I.attack;
    }
    input.fire = input.burst = input.roll = false;
  }
  I.roll = I.fire = I.tap = I.burst = false;
  I.tapTime = Math.max(0, I.tapTime - dt);
}
export function bind(canvas, stick, I, paused, toggle, host = window) {
  let joystick,
    keys = new Set();
  const knob = stick.firstChild;
  function endStick() {
    joystick = null;
    knob.style.transform = "";
    I.x = I.z = 0;
  }
  function stickMove(e) {
    if (joystick !== e.pointerId) return;
    const box = stick.getBoundingClientRect(),
      x = e.clientX - box.left - box.width / 2,
      y = e.clientY - box.top - box.height / 2;
    const size = box.width * 0.322,
      den = Math.max(Math.hypot(x, y), size);
    I.x = x / den;
    I.z = y / den;
    knob.style.transform =
      "translate(" + I.x * size + "px," + I.z * size + "px)";
  }
  stick.onpointerdown = (e) => {
    if (paused()) return;
    stick.setPointerCapture(e.pointerId);
    joystick = e.pointerId;
    stickMove(e);
  };
  stick.onpointermove = stickMove;
  stick.onlostpointercapture = (e) => {
    if (e.pointerId === joystick) endStick();
  };
  canvas.onpointerdown = (e) => {
    if (paused()) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    I.aim = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    I.attack = true;
    I.tap = true;
  };
  canvas.onlostpointercapture = () => {
    I.attack = false;
  };
  function key(e) {
    if (e.code === "Escape") {
      if (!e.repeat && e.type === "keydown") toggle();
      return;
    }
    if (
      paused() ||
      ![
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "KeyJ",
        "KeyR",
        "KeyK",
        "KeyQ",
        "KeyL",
        "Space",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ].includes(e.code)
    )
      return;
    e.preventDefault();
    if (e.type === "keydown") {
      if (e.repeat) return;
      keys.add(e.code);
      if (e.code === "Space" || e.code === "KeyL") I.roll = true;
      if (["KeyK", "KeyQ"].includes(e.code)) I.fire = true;
      if (e.code === "KeyR") I.burst = true;
      if (e.code === "KeyJ") I.tap = true;
    } else keys.delete(e.code);
    const on = (a, b) => keys.has(a) || keys.has(b);
    I.x = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft");
    I.z = on("KeyS", "ArrowDown") - on("KeyW", "ArrowUp");
    I.attack = keys.has("KeyJ");
  }
  const clear = () => {
    keys.clear();
    endStick();
    Object.assign(I, controls());
  };
  host.addEventListener("keydown", key);
  host.addEventListener("keyup", key);
  return {
    clear,
    destroy() {
      clear();
      host.removeEventListener("keydown", key);
      host.removeEventListener("keyup", key);
      stick.onpointerdown =
        stick.onpointermove =
        stick.onlostpointercapture =
        canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onpointerup =
        canvas.onlostpointercapture =
          null;
    },
  };
}
