import { test } from "node:test";
import { controls, stepControls } from "../src/moon/input.mjs";
import assert from "node:assert/strict";
import {
  advance,
  start,
  pick,
  readRecord,
  SAVE,
  width,
  choices,
  switchPath,
  quickStart,
} from "../src/moon/quest.mjs";

test("a player is safe before the first input and the first tap wakes the court", () => {
  const q = start();
  for (let i = 0; i < 480; i++) advance(q, 1 / 60, {});
  assert.equal(q.hero.hp, 100);
  assert.equal(q.time, 0);
  assert.equal(q.foes[0].x, -4.5);
  advance(q, 1 / 60, { x: 0.5 });
  assert(q.arrived && q.hero.x > 0);
});
test("roll through a marked attack for focus and a lamp reset, but late rolls cannot reverse damage", () => {
  for (const roll of [true, false]) {
    const q = start(),
      e = q.foes[0],
      h = q.hero;
    q.arrived = true;
    h.fire = 4;
    e.wait = 0;
    e.windup = 0.14;
    e.duration = 1;
    e.target = { x: h.x, z: h.z, radius: 1.5 };
    for (let i = 0; i < 12; i++) advance(q, 1 / 60, { roll: i === 0 && roll });
    if (roll) {
      assert(q.focus > 0);
      assert.equal(h.fire, 0);
      assert.equal(h.hp, 100);
      assert.equal(h.charge, 25);
    } else {
      assert.equal(q.focus, 0);
      assert(h.hp < 100);
    }
  }
});
test("untrusted saves cannot unlock unearned gifts or overwrite the story", () => {
  const from = (x) =>
    readRecord({
      getItem: (key) => {
        assert.equal(key, SAVE);
        return JSON.stringify(x);
      },
    });
  for (const item of [
    { stage: 2, gifts: [1, 1] },
    { stage: 3, gifts: [0, 1, 2] },
    { stage: 1, gifts: [91] },
    null,
  ])
    assert.deepEqual(from(item), { stage: 0, gifts: [], best: 0 });
  const s = from({ stage: 1, gifts: [2], best: 113.2 });
  assert.equal(s.best, 113.2);
  const q = start(s);
  assert.equal(q.hero.max, 140);
  assert.equal(q.total, 4);
});
test("magic and burst damage have separate gates", () => {
  const q = start();
  q.hero.z = 0;
  advance(q, 1 / 60, { fire: true });
  assert(q.hero.fire > 6 && q.hero.charge > 0);
  const hp = q.foes[0].hp;
  advance(q, 1 / 60, { fire: true, burst: true });
  assert.equal(q.foes[0].hp, hp);
  q.hero.charge = 100;
  q.freeze = 0;
  advance(q, 1 / 60, { burst: true });
  assert.equal(q.hero.charge, 0);
  assert.equal(q.wave, 1);
});
function duel(ids, active, path = "sword") {
  const q = start(undefined, path);
  for (let i = 0; i < 10800; i++) {
    const h = q.hero;
    advance(q, 1 / 60, {
      attack: true,
      fire: active && !h.fire,
      burst: active && h.charge === 100,
      roll: active && q.foes.some((e) => e.windup > 0 && e.windup < 0.18),
    });
    assert(Math.abs(h.x) < width(h.z, q.stage));
    if (q.mode === "choose") {
      q.offered[0] = ids[q.stage];
      pick(q, ids[q.stage]);
    }
    if (["won", "lost"].includes(q.mode)) break;
  }
  return q;
}
test("two waves in each court, room transitions, two blessings, stagger, enrage and victory", () => {
  for (const gifts of [
    [0, 1],
    [1, 3],
    [2, 1],
    [2, 0],
  ]) {
    const q = duel(gifts, true);
    assert.equal(q.mode, "won");
    assert.equal(q.cleared, 14);
    assert.equal(q.events.filter((e) => e.kind === "arrive").length, 2);
    assert.equal(q.events.filter((e) => e.kind === "wave").length, 2);
    assert.equal(q.events.filter((e) => e.kind === "rage").length, 1);
    assert(q.events.some((e) => e.kind === "break"));
    assert(q.events.some((e) => e.kind === "perfect"));
    assert.deepEqual(q.gifts, gifts);
  }
});
test("holding the basic attack alone cannot clear the boss", () => {
  const q = duel([0, 1], false);
  assert.equal(q.mode, "lost");
  assert.equal(q.stage, 2);
  assert.equal(q.hero.hp, 0);
});

test("every draw has three different options, never one the player owns", () => {
  for (let i = 0; i < 60; i++) {
    const ids = choices([2, 5]);
    assert.equal(new Set(ids).size, 3);
    assert(!ids.includes(2) && !ids.includes(5));
  }
  const q = start();
  q.mode = "choose";
  q.offered = [0, 1, 5];
  pick(q, 6);
  assert.equal(q.mode, "choose");
  pick(q, 5);
  assert.equal(q.stage, 1);
  advance(q, 1 / 60, { roll: true });
  assert(q.trails.length > 0);
});
test("the input adapter preserves the stick when a second pointer releases", async () => {
  const { bind, controls } = await import("../src/moon/input.mjs");
  const handlers = {};
  const host = {
    addEventListener: (k, fn) => (handlers[k] = fn),
    removeEventListener: (k) => delete handlers[k],
  };
  const node = () => ({
    setPointerCapture() {},
    firstChild: { style: {} },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  });
  const canvas = node(),
    stick = node(),
    io = controls();
  const binding = bind(
    canvas,
    stick,
    io,
    () => false,
    () => {},
    host,
  );
  stick.onpointerdown({ pointerId: 1, clientX: 90, clientY: 50 });
  canvas.onpointerdown({ pointerId: 2, clientX: 45, clientY: 9 });
  assert.deepEqual(io.aim, { x: 45, y: 9 });
  assert(io.attack && io.x === 1);
  canvas.onlostpointercapture({ pointerId: 2 });
  assert(!io.attack && io.x === 1);
  stick.onlostpointercapture({ pointerId: 1 });
  assert.equal(io.x, 0);
  handlers.keydown({ type: "keydown", code: "KeyR", preventDefault() {} });
  assert(io.burst);
  binding.destroy();
  assert(!io.burst);
  assert.deepEqual(handlers, {});
});
test("a chosen enemy takes precedence over a closer one and the dash stays on the terrace", () => {
  const q = start();
  const e = q.foes[0];
  q.target = e.id;
  q.hero.x = 2;
  q.hero.z = 0.5;
  for (let j = 0; j < 20; j++) advance(q, 1 / 60, { attack: true });
  assert(q.hero.x < 1);
  for (let j = 0; j < 150; j++) advance(q, 1 / 60, { x: 1, z: 1, roll: true });
  assert(q.hero.x < width(q.hero.z));
  assert(q.hero.z <= 5.34);
});

test("instant entry respects a saved checkpoint and only accepts supported paths", () => {
  const record = { stage: 1, gifts: [2], best: 39 };
  const store = {
    getItem: (key) => (key === SAVE ? JSON.stringify(record) : null),
  };
  assert.equal(quickStart("", store), null);
  assert.equal(quickStart("?play=constructor", store), null);
  assert.equal(quickStart("?play=1", store).path, undefined);
  const link = quickStart("?play=spirit", store);
  assert.deepEqual(link.record, record);
  assert.equal(link.path, "spirit");
  assert.equal(start(record, "missing").path, "sword");
  for (const id of ["sword", "thunder", "spirit"]) {
    const q = start(record, id);
    for (let i = 0; i < 360; i++) advance(q, 1 / 60, {});
    assert.equal(q.hero.hp, 140);
    assert.equal(q.hits, 0);
    assert.equal(q.time, 0);
    assert.equal(q.wisps.length, 0);
  }
});

test("a short tap chases to the first slash and never repeats; movement cancels it", () => {
  const q = start();
  const io = controls();
  io.tap = true;
  for (let j = 0; j < 96; j++) stepControls(q, io, 1 / 30);
  assert.equal(q.events.filter((e) => e.kind === "slash").length, 1);
  assert.equal(q.hits, 1);
  const other = start();
  io.tap = true;
  stepControls(other, io, 1 / 60);
  assert(io.tapTime > 0);
  io.x = -1;
  stepControls(other, io, 1 / 60);
  assert.equal(io.tapTime, 0);
});

test("lightning jumps once on a light cast, never revisits a target and respects range", () => {
  const q = start(undefined, "thunder");
  q.foes.forEach((e, i) => Object.assign(e, { x: i * 1.95, z: -2 }));
  q.target = q.foes[0].id;
  advance(q, 1 / 60, { attack: true });
  assert.equal(q.events.filter((e) => e.kind === "arc").length, 2);
  assert.deepEqual(
    q.foes.map((e) => e.max - e.hp),
    [20, 13, 0],
  );
  assert.equal(q.hero.z, 3.25);
  q.hero.attack = q.freeze = 0;
  q.hero.combo = 2;
  advance(q, 1 / 60, { attack: true });
  assert.equal(q.hits, 5);
  assert(q.foes.every((e) => e.hp < e.max));
});

test("a thunder field lands three pulses on the marked spot, and survives a moving caster", () => {
  const q = start(undefined, "thunder");
  q.target = q.foes[0].id;
  const { x, z } = q.foes[0];
  advance(q, 1 / 60, { fire: true });
  for (let i = 0; i < 100; i++) advance(q, 1 / 60, { x: 1 });
  const storms = q.events.filter((e) => e.kind === "storm");
  assert.equal(storms.length, 3);
  assert(storms.every((e) => e.x === x && e.z === z));
  assert.equal(q.field, null);
  assert(q.hero.fire > 4);
});

test("spirit companions seek targets after movement and surge boosts their rate", () => {
  function cast(fire) {
    const q = start(undefined, "spirit");
    advance(q, 1 / 60, { x: 1, fire });
    for (let i = 0; i < 160; i++) advance(q, 1 / 60, {});
    assert(q.hits > 0);
    assert(q.wisps.length <= 3);
    return q.events.filter((e) => e.kind === "wing").length;
  }
  assert(cast(true) > cast(false));
});
test("switching paths clears active effects while preserving cooldown, health, charge and encounter", () => {
  const q = start(undefined, "thunder");
  advance(q, 1 / 60, { fire: true });
  assert(q.field);
  const { fire, hp, charge } = q.hero;
  const foes = q.foes;
  switchPath(q, "spirit");
  assert.equal(q.field, null);
  assert.equal(q.hero.fire, fire);
  assert.equal(q.hero.charge, charge);
  assert.equal(q.hero.hp, hp);
  assert.equal(q.foes, foes);
  q.freeze = 0;
  advance(q, 1 / 60, { attack: true });
  assert(q.wisps.length > 0);
  switchPath(q, "sword");
  assert.equal(q.wisps.length, 0);
  switchPath(q, "invalid");
  assert.equal(q.path, "sword");
});

test("both ranged paths can win with active play; holding attack alone still loses", () => {
  for (const path of ["thunder", "spirit"]) {
    for (const ids of [
      [0, 1],
      [2, 3],
      [5, 6],
      [1, 4],
    ]) {
      const q = duel(ids, true, path);
      assert.equal(q.mode, "won");
      assert.equal(q.path, path);
      assert.equal(q.cleared, 14);
      assert(q.events.some((e) => e.kind === "rage"));
    }
    assert.equal(duel([0, 1], false, path).mode, "lost");
  }
});
