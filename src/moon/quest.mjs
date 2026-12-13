// The simulation uses world metres and seconds. Negative Z leads to the mountain.
export const places = [
  { name: "青溪山门", z: 0, depth: 6.2, width: 9.15 },
  { name: "赤枫古庭", z: 0, depth: 6.1, width: 8.65 },
  { name: "长明殿", z: 0, depth: 6.1, width: 8.5 },
];
export const gifts = [
  { name: "剑意", text: "剑招伤害提升 45%", icon: "sword" },
  { name: "长明", text: "灯焰范围扩大，冷却缩短 40%", icon: "fire" },
  { name: "回春", text: "生命上限增加 40，立即回满", icon: "life" },
  { name: "飞羽", text: "闪避更快恢复，精准闪避时回 20 血", icon: "wind" },
  { name: "惊雷", text: "第三斩落雷，额外轰击两个敌人", icon: "bolt" },
  { name: "踏火", text: "闪避留下火径，灼烧敌人 2 秒", icon: "trail" },
  { name: "月轮", text: "连斩第三击环扫更远，返还灯火", icon: "moon" },
];
export const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
export function width(z, stage = 0) {
  const p = places[stage];
  return (
    p.width - Math.max(0, Math.abs(z) - 2.35) * (stage === 1 ? 1.18 : 1.04)
  );
}
export function choices(owned, random = Math.random) {
  const deck = gifts.map((_, i) => i).filter((i) => !owned.includes(i));
  for (let i = 0; i < 3; i++) {
    const j = i + Math.floor(random() * (deck.length - i));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, 3);
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const forward = (a, dir, d) => {
  a.x += Math.sin(dir) * d;
  a.z -= Math.cos(dir) * d;
};
const maxHp = (g) => (g.includes(2) ? 140 : 100);
const foes = {
  shade: { hp: 118, dmg: 11, range: 2.15, speed: 1.86, wind: 0.84 },
  caster: { hp: 115, dmg: 13, range: 1.65, speed: 1.48, wind: 1.18 },
  guard: { hp: 236, dmg: 17, range: 2.95, speed: 1.37, wind: 1.08 },
  king: { hp: 1470, dmg: 24, range: 3.8, speed: 1.7, wind: 1.12 },
};
export const SAVE = "mist-moonpass-1";
export function readRecord(store) {
  try {
    const { stage, gifts: ids, best } = JSON.parse(store.getItem(SAVE));
    if (
      Number.isInteger(stage) &&
      stage >= 0 &&
      stage < 3 &&
      Array.isArray(ids) &&
      ids.length === stage &&
      new Set(ids).size === stage &&
      ids.every((n) => Number.isInteger(n) && gifts[n])
    )
      return {
        stage,
        gifts: ids,
        best: Number.isFinite(best) && best > 0 ? best : 0,
      };
  } catch {}
  return { stage: 0, gifts: [], best: 0 };
}
export function start(record = { stage: 0, gifts: [] }) {
  const { stage, gifts: ids } = record,
    max = maxHp(ids);
  const q = {
    stage,
    gifts: [...ids],
    time: 0,
    mode: "play",
    cleared: 0,
    hits: 0,
    chain: 0,
    streak: 0,
    wave: 0,
    offered: [],
    trails: [],
    chainTime: 0,
    focus: 0,
    foes: [],
    events: [],
    freeze: 0,
    sequence: 0,
    arrived: false,
    hero: {
      x: 0,
      z: 3.25,
      hp: max,
      max,
      dir: 0,
      attack: 0,
      dash: 0,
      flash: 0,
      charge: 0,
      burst: 0,
      cast: 0,
      fire: 0,
      inv: 0,
      roll: 0,
      combo: 0,
      comboTime: 0,
      run: 0,
      swing: 0,
      step: 0,
    },
  };
  summon(q);
  return q;
}
function summon(q) {
  const add = (type, x, z, delay) => {
    const kind = foes[type];
    q.foes.push({
      ...kind,
      type,
      id: ++q.sequence,
      x,
      z: z + places[q.stage].z,
      dir: Math.PI,
      max: kind.hp,
      wait: delay,
      windup: 0,
      stun: 0,
      flash: 0,
      step: 0,
      count: 0,
      poise: 100,
    });
  };
  if (q.stage === 0) {
    if (!q.wave) {
      add("shade", -4.5, -0.55, 1.3);
      add("shade", 4.6, 0.33, 2.1);
      add("caster", 1.3, -3.24, 2.65);
    } else {
      add("guard", -3, -5, 1);
      add("shade", 4, -2, 1.25);
      add("caster", 1, -4.2, 2);
    }
  }
  if (q.stage === 1) {
    if (!q.wave) {
      add("guard", 0, 0, 0.6);
      add("shade", -4, -1, 0.7);
      add("caster", 3, -3, 1.2);
      add("caster", -2, -4, 2.9);
    } else {
      add("guard", -3, -5, 0.8);
      add("guard", 4, -3, 1.65);
      add("caster", 0, 4, 2.1);
    }
  }
  if (q.stage === 2) add("king", 0, -1, 0.7);
  for (const foe of q.foes) bounds(foe, q.stage);
  q.total = q.foes.length;
}
export function pick(q, id) {
  if (
    q.mode !== "choose" ||
    !q.offered.includes(id) ||
    !gifts[id] ||
    q.gifts.includes(id)
  )
    return;
  q.gifts.push(id);
  q.offered = [];
  q.hero.max = maxHp(q.gifts);
  q.hero.hp = id === 2 ? q.hero.max : Math.min(q.hero.max, q.hero.hp + 35);
  q.mode = "play";
  q.stage++;
  q.arrived = false;
  q.wave = 0;
  q.trails = [];
  q.target = null;
  q.focus = q.chain = q.freeze = 0;
  Object.assign(q.hero, {
    x: 0,
    z: 3.25,
    fire: 0,
    roll: 0,
    dash: 0,
    swing: 0,
    inv: 0,
    dir: 0,
    attack: 0,
    cast: 0,
    run: 0,
    burst: 0,
    comboTime: 0,
  });
  summon(q);
  q.events.push({ kind: "arrive" });
}
function bounds(a, stage) {
  const p = places[stage];
  a.z = clamp(a.z, -p.depth + 0.87, p.depth - 0.87);
  const w = width(a.z, stage) - 0.64;
  a.x = clamp(a.x, -w, w);
}
function damage(q, e, n, heavy) {
  if (e.hp <= 0) return;
  if (q.focus > 0) n = Math.round(n * 1.65);
  if (e.type === "king") {
    if (e.stun > 0) n = Math.round(n * 1.5);
    else {
      e.poise -= heavy ? 18 : 6;
      if (e.poise <= 0) {
        e.poise = 100;
        e.stun = 2.05;
        e.windup = 0;
        e.wait = 0.4;
        q.events.push({ kind: "break", x: e.x, z: e.z });
      }
    }
  }
  e.hp -= n;
  if (e.type === "king" && e.hp > 0 && e.hp < e.max / 2 && !e.rage) {
    e.rage = true;
    e.stun = 0;
    e.windup = 0;
    e.wait = 0.55;
    e.z = places[2].z - 5;
    e.x = q.hero.x >= 0 ? -4 : 4;
    bounds(e, q.stage);
    q.events.push({ kind: "rage", x: e.x, z: e.z });
  }
  if (!q.hero.burst)
    q.hero.charge = Math.min(100, q.hero.charge + (heavy ? 12 : 7));
  e.flash = 0.13;
  q.hits++;
  q.chain++;
  q.chainTime = 2.4;
  q.streak = Math.max(q.streak, q.chain);
  if (e.type !== "king") {
    if ((heavy && e.type !== "guard") || !e.windup) {
      e.stun = heavy ? 0.46 : 0.09;
      e.windup = 0;
    }
    forward(e, angle(q.hero, e), heavy ? 0.66 : 0.13);
    bounds(e, q.stage);
  }
  q.events.push({ kind: "hit", x: e.x, z: e.z, n, heavy });
  if (e.hp <= 0) {
    q.cleared++;
    q.hero.hp = Math.min(q.hero.hp + 6, q.hero.max);
    q.events.push({ kind: "vanish", x: e.x, z: e.z });
  }
  q.freeze = Math.max(q.freeze, heavy ? 0.065 : 0.032);
}
function arm(q, e) {
  const h = q.hero,
    king = e.type === "king",
    ranged = e.type === "caster";
  e.dir = angle(e, h);
  e.count++;
  const far = king && (e.count % 3 === 0 || dist(h, e) > 4.7);
  e.duration = e.wind * (king && e.hp <= e.max / 2 ? 0.76 : 1);
  e.windup = e.duration;
  e.target = {
    x: ranged || far ? h.x : e.x,
    z: ranged || far ? h.z : e.z,
    radius: far ? 2.45 : e.range,
  };
  if (king && e.rage && !far) e.target.radius += 0.65;
  if (king && e.rage && e.count % 2 === 0) {
    // A second blast at the hero's last position forces a change of direction.
    e.target.echo = { x: h.x, z: h.z, radius: 2.62 };
  }
  q.events.push({ kind: "alarm" });
}
function defend(q, e) {
  const h = q.hero,
    t = e.target;
  if (
    dist(t, h) > t.radius + 0.08 &&
    !(h.dash > 0 && dist(t, h.from) <= t.radius + 0.08)
  )
    return;
  if (h.inv > 0) {
    if (h.dash > 0) {
      q.focus = 2.2;
      h.fire = 0;
      h.charge = Math.min(100, h.charge + 25);
      h.roll = 0;
      if (q.gifts.includes(3)) h.hp = Math.min(h.max, h.hp + 20);
      q.events.push({ kind: "perfect", x: h.x, z: h.z });
    }
    return;
  }
  h.hp = Math.max(0, h.hp - e.dmg);
  h.inv = 0.66;
  h.flash = 0.27;
  q.chain = 0;
  q.events.push({ kind: "hurt", x: h.x, z: h.z, n: e.dmg });
  if (h.hp === 0) q.mode = "lost";
}
export function advance(q, dt, input) {
  if (q.mode !== "play") return;
  const h = q.hero,
    old = { x: h.x, z: h.z },
    events = q.events;
  if (q.arrived) q.time += dt;
  q.focus = Math.max(0, q.focus - dt);
  if (q.freeze > 0 && !input.roll && !input.fire && !input.burst) {
    q.freeze -= dt;
    return;
  }
  for (const k of [
    "cast",
    "burst",
    "attack",
    "dash",
    "flash",
    "fire",
    "inv",
    "roll",
    "comboTime",
    "swing",
  ])
    h[k] = Math.max(0, h[k] - dt);
  if ((q.chainTime -= dt) <= 0) q.chain = 0;
  const near =
    q.foes.find((e) => e.id === q.target) ||
    q.foes.reduce((a, b) => (!a || dist(h, b) < dist(h, a) ? b : a), null);
  const dx = input.x || 0,
    dz = input.z || 0,
    len = Math.hypot(dx, dz);
  let dir = Math.atan2(dx, -dz),
    speed = Math.min(1, len) * 5.7;
  if (input.roll && !h.roll) {
    h.from = { ...old };
    h.dash = 0.235;
    h.inv = 0.345;
    h.roll = q.gifts.includes(3) ? 0.72 : 1.18;
    h.dir = len > 0.1 ? dir : near ? angle(near, h) : h.dir;
    h.swing = 0;
    events.push({ kind: "roll", x: h.x, z: h.z });
  }
  if (h.dash > 0) {
    forward(h, h.dir, 18 * dt);
    h.run = 0;
    if (
      q.gifts.includes(5) &&
      (!q.trails.length || dist(h, q.trails.at(-1)) > 0.53)
    )
      q.trails.push({ x: h.x, z: h.z, life: 2 });
  } else {
    if (input.attack && len < 0.08) {
      if (near) {
        dir = angle(h, near);
        speed = dist(h, near) > 2 ? 5.1 : 0;
      }
    }
    if (speed > 0.05 && h.swing < 0.12) h.dir = dir;
    h.run = speed / 5.7;
    h.step += dt * speed * 2.38;
    forward(h, dir, speed * dt * (h.swing > 0.09 ? 0.45 : 1));
    if (input.burst && h.charge >= 100 && q.mode === "play") {
      h.burst = 0.88;
      h.inv = 1.25;
      h.charge = 0;
      h.attack = 0.38;
      events.push({ kind: "burst", x: h.x, z: h.z });
      for (const e of q.foes) damage(q, e, 152, true);
    } else if (input.fire && !h.fire) {
      h.fire = q.gifts.includes(1) ? 4.2 : 7;
      h.inv = 0.42;
      h.cast = 0.39;
      const r = q.gifts.includes(1) ? 8.6 : 6.25;
      events.push({ kind: "fire", x: h.x, z: h.z, r });
      for (const e of q.foes) if (dist(e, h) < r) damage(q, e, 52, true);
    } else if (
      input.attack &&
      !h.attack &&
      (len > 0.1 || !near || dist(h, near) < 2.95) &&
      q.mode === "play"
    ) {
      h.combo = h.comboTime > 0 ? (h.combo % 3) + 1 : 1;
      const heavy = h.combo === 3;
      const wide = heavy && q.gifts.includes(6);
      if (wide) h.charge = Math.min(100, h.charge + 20);
      h.comboTime = 1.08;
      h.attack = heavy ? 0.59 : 0.39;
      h.swing = heavy ? 0.42 : 0.31;
      if (near && dist(h, near) < 4.4) {
        h.dir = angle(h, near);
        if (len < 0.1 && dist(h, near) > 2.25) forward(h, h.dir, 0.38);
      }
      events.push({
        kind: "slash",
        x: h.x,
        z: h.z,
        dir: h.dir,
        combo: h.combo,
        wide,
      });
      for (const e of q.foes)
        if (
          dist(h, e) < (wide ? 5.5 : heavy ? 3.8 : 3.35) &&
          (heavy || Math.cos(angle(h, e) - h.dir) > -0.05)
        )
          damage(
            q,
            e,
            Math.round(
              [0, 18, 22, 35][h.combo] * (q.gifts.includes(0) ? 1.45 : 1),
            ),
            heavy,
          );
      if (heavy && q.gifts.includes(4)) {
        const targets = q.foes
          .filter((e) => e.hp > 0)
          .sort((a, b) => dist(h, a) - dist(h, b));
        for (const e of targets.slice(0, 2)) {
          events.push({ kind: "bolt", x: e.x, z: e.z });
          damage(q, e, 32, false);
        }
      }
    }
  }
  bounds(h, q.stage);
  q.trails = q.trails.filter((m) => (m.life -= dt) > 0);
  if (q.trails.length)
    for (const e of q.foes) {
      e.scorch = (e.scorch || 0) - dt;
      if (e.scorch <= 0 && q.trails.some((m) => dist(m, e) < 1.5)) {
        e.scorch = 0.38;
        damage(q, e, 14, false);
      }
    }
  q.foes = q.foes.filter((e) => e.hp > 0);
  if (!q.foes.length) {
    if (q.stage !== 2 && q.wave === 0) {
      q.wave = 1;
      summon(q);
      h.hp = Math.min(h.max, h.hp + 15);
      events.push({ kind: "wave" });
      return;
    }
    q.mode = q.stage === 2 ? "won" : "choose";
    if (q.mode === "choose") q.offered = choices(q.gifts);
    events.push({ kind: q.mode });
    return;
  }
  if (input.attack || input.fire || input.burst || len > 0.1 || h.dash > 0)
    q.arrived = true;
  for (const e of q.foes) {
    e.flash = Math.max(0, e.flash - dt);
    e.recover = Math.max(0, (e.recover || 0) - dt);
    if (!q.arrived || q.mode !== "play") continue;
    if (e.stun > 0) {
      e.stun -= dt;
      continue;
    }
    const tempo = q.focus > 0 ? 0.38 : 1;
    e.wait -= dt * tempo;
    if (e.windup > 0) {
      e.windup = Math.max(0, e.windup - dt * tempo);
      if (!e.windup) {
        e.recover = 0.25;
        events.push({ kind: "strike", ...e.target });
        defend(q, e);
        if (e.target.echo && q.mode === "play") {
          e.target = e.target.echo;
          e.windup = e.duration = 0.73;
          events.push({ kind: "alarm" });
        }
        e.wait = e.type === "king" ? (e.rage ? 0.52 : 0.96) : 1.35;
      }
      continue;
    }
    const d = dist(h, e),
      caster = e.type === "caster",
      king = e.type === "king";
    e.dir = angle(e, h);
    if (
      e.wait <= 0 &&
      (caster || d < e.range - 0.42 || (king && e.wait < -0.75))
    )
      arm(q, e);
    else if (
      d > (caster ? 6 : king ? 2.12 : 1.27) ||
      d < (caster ? 3.8 : 0.84)
    ) {
      forward(
        e,
        e.dir,
        dt * tempo * e.speed * (d < (caster ? 3.8 : 0.84) ? -1 : 1),
      );
      e.step += dt * 6;
    }
    for (const other of q.foes)
      if (other !== e && dist(e, other) < 1.44)
        forward(e, angle(other, e), dt * 1.8);
    bounds(e, q.stage);
  }
}
