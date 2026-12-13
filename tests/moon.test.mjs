import { test } from "node:test";
import assert from "node:assert/strict";
import {
  advance,
  start,
  pick,
  readRecord,
  SAVE,
  width,
  choices,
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
function duel(ids, active) {
  const q = start();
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
