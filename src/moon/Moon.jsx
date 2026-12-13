import React, { useRef, useState, useEffect } from "react";
import {
  ArrowUpFromLine,
  BookOpen,
  Moon as Crescent,
  Zap,
  Sun,
  Sparkles,
  Flame,
  Heart,
  Home,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sword,
  Swords,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import { start, places, pick, gifts, readRecord, SAVE } from "./quest.mjs";
import { createStage, preload } from "./stage.mjs";
import { controls, bind } from "./input.mjs";
import { soundscape } from "./sound.mjs";
import { createPlatformStorage } from "../rpg/storage.mjs";
import "./moon.css";
const store = createPlatformStorage();
const empty = { stage: 0, gifts: [], best: 0 };
const music = soundscape();
const time = (n) =>
  Math.floor(n / 60) + "′" + String(Math.floor(n % 60)).padStart(2, "0") + "″";
const glyphs = {
  sword: Swords,
  fire: Flame,
  life: Heart,
  wind: Wind,
  bolt: Zap,
  trail: Sun,
  moon: Crescent,
};
const parts = ["壹", "贰", "叁"];
const stories = [
  "桥那头，姐姐的声音从一盏空灯里传来。她说，千万别把灯送上山。",
  "灯底刻着全村人的名字。每划掉一个，姐姐的声音便清晰一分。",
  "守灯人摘下面具，竟是十年前的我。那年，是我用全村人的记忆换她回来。",
];
const endings = [
  [
    "一灯还乡",
    "沈砚把灯带回了家。第二天，姐姐在灶旁多摆了一双筷子。村里的人从门前走过，谁也不认得他们了。",
  ],
  [
    "万灯长明",
    "沈砚把灯拆成千点星火。山下，一扇接一扇的窗亮了起来。姐姐的声音渐渐远去，最后只留下那句小名。",
  ],
];
function Motes() {
  return (
    <div className="moon-motes" aria-hidden>
      {Array.from({ length: 39 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 71.3) % 100) + "%",
            animationDelay: -(i * 0.889) + "s",
            animationDuration: 7 + (i % 8) + "s",
          }}
        />
      ))}
    </div>
  );
}
function Round({ name, Icon, onClick }) {
  return (
    <button
      className="moon-round"
      aria-label={name}
      onClick={onClick}
      title={name}
    >
      <Icon />
    </button>
  );
}
export function Cover({
  state,
  settings,
  change,
  mobile,
  story,
  show,
  begin,
  importFile,
  newGame,
}) {
  const [record] = useState(() => readRecord(store));
  const sound = settings.battleSound ?? true;
  function toggle() {
    if (!sound) music.enable();
    change((s) => ({ ...s, battleSound: !sound }));
  }
  return (
    <main className="moon-cover">
      {!settings.reducedMotion && <Motes />}
      <nav className="moon-tools">
        <Round
          name={sound ? "关闭战斗音效" : "开启战斗音效"}
          Icon={sound ? Volume2 : VolumeX}
          onClick={toggle}
        />
        <Round
          name={mobile.fullscreen ? "退出全屏" : "全屏"}
          Icon={mobile.fullscreen ? Minimize : Maximize}
          onClick={mobile.toggleFullscreen}
        />
        <Round name="游玩设置" Icon={Settings} onClick={show} />
      </nav>
      <div className="moon-brand">
        <h1 aria-label="雾灯归途">
          <span>雾灯</span>
          <span>归途</span>
          <b>
            山海
            <br />
            旧梦
          </b>
        </h1>
        <div className="moon-english">
          <i /> MIST LANTERN <i />
        </div>
        <div className="moon-sub">
          <span />月 渡 山 门<span />
        </div>
        <button
          className="moon-cta"
          onPointerEnter={() => preload().catch(() => {})}
          onClick={() => {
            if (sound) music.enable();
            if (mobile.touch) void mobile.enterFullscreen();
            begin(record);
          }}
        >
          <Swords />
          {record.stage ? "再入雾境" : "踏入雾境"}
        </button>
        <div className="moon-legacy">
          <button
            onClick={story}
            aria-label={state.started ? "继续旅途" : "点灯启程"}
          >
            <BookOpen /> {state.started ? "继续旅途" : "点灯启程"}
            <small>剧情旧卷</small>
          </button>
        </div>
      </div>
      <div className="moon-foot">
        <button onClick={importFile}>
          <ArrowUpFromLine />
          导入存档
        </button>
        {state.started && <button onClick={newGame}>新的故事</button>}
        {record.stage > 0 && <span>上次抵达　{places[record.stage].name}</span>}
        {!!record.best && <span>最佳通关　{time(record.best)}</span>}
      </div>
    </main>
  );
}
function snapshot(q) {
  const boss = q.foes.find((e) => e.type === "king");
  return {
    wave: q.wave,
    charge: q.hero.charge,
    hp: q.hero.hp,
    max: q.hero.max,
    stage: q.stage,
    mode: q.mode,
    fire: q.hero.fire,
    roll: q.hero.roll,
    combo: q.chain,
    cleared: q.cleared,
    streak: q.streak,
    progress: q.total - q.foes.length,
    total: q.total,
    focus: q.focus,
    active: q.arrived,
    boss: boss && {
      hp: boss.hp,
      max: boss.max,
      poise: boss.stun > 0 ? 0 : boss.poise,
      stun: boss.stun,
    },
  };
}
export function Moon({ record, settings, change, mobile, leave, restart }) {
  const canvas = useRef(),
    stick = useRef(),
    io = useRef(controls()),
    qref = useRef(null),
    hooks = useRef(null);
  if (!qref.current) qref.current = start(record);
  const q = qref.current,
    I = io.current;
  const [view, set] = useState(() => snapshot(q)),
    [menu, open] = useState("load"),
    [message, say] = useState(""),
    [warning, warn] = useState(false),
    [ending, end] = useState(null);
  const visible = useRef(menu),
    config = useRef(settings);
  config.current = settings;
  function overlay(next) {
    hooks.current?.clear();
    visible.current = next;
    open(next);
    set(snapshot(q));
  }
  function pause() {
    if (!visible.current) overlay("pause");
    else if (visible.current === "pause") overlay(null);
  }
  const paused = () => !!visible.current;
  useEffect(() => {
    let cancelled = false,
      dispose,
      last = -1,
      msgTimer,
      damageTimer;
    const hint = (text, ms = 1500) => {
      say(text);
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => say(""), ms);
    };
    const save = (s) => {
      try {
        store.setItem(SAVE, JSON.stringify(s));
      } catch {
        hint("无法写入存档，请检查浏览器存储设置");
      }
    };
    function event(e) {
      const cfg = config.current;
      if (cfg.battleSound ?? true) music.play(e.kind, e.heavy);
      if (
        cfg.haptics &&
        navigator.vibrate &&
        (e.kind === "hurt" ||
          e.kind === "perfect" ||
          (e.kind === "hit" && e.heavy))
      )
        navigator.vibrate(e.kind === "hurt" ? [24, 28, 32] : 18);
      if (e.kind === "hurt") {
        warn(true);
        clearTimeout(damageTimer);
        damageTimer = setTimeout(() => warn(false), 280);
      }
      if (e.kind === "wave") hint("第二波  ·  援敌来袭", 960);
      if (e.kind === "rage") hint("守灯人  ·  双重落印");
      if (e.kind === "burst") hint("万灯归一");
      if (e.kind === "break") hint("破势  ·  伤害提升");
      if (e.kind === "perfect") hint("极闪  ·  时缓反击");
      if (e.kind === "arrive")
        hint(places[q.stage].name + "  ·  " + gifts[q.gifts.at(-1)].name, 1600);

      if (e.kind === "won") {
        const best = !record.stage
          ? Math.min(record.best || Infinity, q.time)
          : record.best;
        save({ ...empty, best });
      }
      if (["choose", "won", "lost"].includes(e.kind)) overlay(e.kind);
    }
    const hide = () => {
      if (document.hidden && !paused()) pause();
    };
    const blur = () => {
      if (!paused()) pause();
    };

    const el = canvas.current;
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", blur);
    hooks.current = bind(el, stick.current, I, paused, pause);
    preload()
      .then((images) => {
        if (cancelled) return;
        dispose = createStage(el, images, q, I, {
          paused,
          event,
          reduced: () => config.current.reducedMotion,
          update(now) {
            if (visible.current === "load")
              overlay(document.hidden ? "pause" : null);
            if (now - last > 65) {
              set(snapshot(q));
              last = now;
            }
          },
        });
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error);
          overlay("error");
        }
      });
    return () => {
      cancelled = true;
      dispose?.();
      hooks.current?.destroy();
      clearTimeout(msgTimer);
      clearTimeout(damageTimer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", blur);
    };
  }, []);
  function skill(name, Icon, key, field, cooldown, full) {
    return (
      <button
        className={"moon-skill " + field}
        aria-label={name}
        style={{ "--cool": (cooldown / full) * 360 + "deg" }}
        onPointerDown={(e) => {
          if (paused()) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          I[field] = true;
          if (field === "attack") I.tap = true;
        }}
        onLostPointerCapture={() => {
          if (field === "attack") I.attack = false;
        }}
        onClick={(e) => {
          if (e.detail === 0) {
            if (field === "attack") I.tap = true;
            else I[field] = true;
          }
        }}
      >
        <Icon />
        {cooldown > 0 && <b>{cooldown.toFixed(1)}</b>}
        <small>
          {name}
          <em> {key}</em>
        </small>
      </button>
    );
  }
  const sound = settings.battleSound ?? true;
  const i = view.stage,
    boss = view.boss;
  const retry = () =>
    restart({ ...readRecord(store), stage: q.stage, gifts: [...q.gifts] });
  return (
    <main className="moon-stage" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} aria-label="月渡山门 · 斜俯视战场" />

      <div
        className={
          "moon-vignette " + (warning ? "hurt" : view.focus ? "focus" : "")
        }
      />
      <div className="moon-health">
        <i className="moon-avatar" />
        <div>
          <span>
            沈砚{" "}
            <small>
              {view.hp} / {view.max}
            </small>
          </span>
          <div className="moon-bar">
            <i style={{ width: (100 * view.hp) / view.max + "%" }} />
          </div>
          <div className="moon-pips">
            {parts.map((n, k) => (
              <i key={n} className={k <= i ? "lit" : ""} />
            ))}
          </div>
        </div>
      </div>
      <div className="moon-mission">
        <b>
          {parts[i]} · {places[i].name}
        </b>
        <p>
          {boss
            ? "击破守灯人的架势"
            : "第 " +
              (view.wave + 1) +
              " 波　" +
              view.progress +
              " / " +
              view.total}
        </p>
      </div>
      <nav className="moon-tools">
        <Round
          name={sound ? "关闭战斗音效" : "开启战斗音效"}
          Icon={sound ? Volume2 : VolumeX}
          onClick={() => {
            if (!sound) music.enable();
            change((s) => ({ ...s, battleSound: !sound }));
          }}
        />
        <Round name="暂停" Icon={Pause} onClick={pause} />
      </nav>
      {boss && (
        <div className="moon-boss">
          <b>守灯人 · 旧我</b>
          <div className="moon-bar">
            <i style={{ width: (100 * boss.hp) / boss.max + "%" }} />
          </div>
          <div className="moon-poise">
            <i style={{ width: boss.poise + "%" }} />
          </div>
        </div>
      )}
      {view.combo >= 2 && (
        <div className="moon-combo">
          <b key={view.combo}>{view.combo}</b> 连击
        </div>
      )}
      {!menu && message && <div className="moon-msg">{message}</div>}
      <div
        className="moon-stick"
        role="group"
        aria-label="移动摇杆"
        ref={stick}
      >
        <i />
      </div>
      <div className="moon-buttons">
        <button
          className={"moon-skill burst" + (view.charge === 100 ? " lit" : "")}
          aria-label="归魂"
          disabled={view.charge < 100}
          style={{ "--charge": view.charge * 3.6 + "deg" }}
          onClick={() => (I.burst = true)}
        >
          <Sparkles />
          <small>
            归魂{view.charge === 100 ? <em> R</em> : " " + view.charge + "%"}
          </small>
        </button>
        {skill("连斩", Sword, "J", "attack", 0, 1)}
        {skill(
          "灯焰",
          Flame,
          "K",
          "fire",
          view.fire,
          q.gifts.includes(1) ? 4.2 : 7,
        )}
        {skill(
          "闪避",
          Wind,
          "空格",
          "roll",
          view.roll,
          q.gifts.includes(3) ? 0.72 : 1.18,
        )}
      </div>
      {!menu && !view.active && (
        <div className="moon-tip">
          {i === 0
            ? "长按追击  ·  点敌锁定  ·  红圈合拢时闪避"
            : i === 1
              ? "优先击退远处的狐面法师"
              : "重斩削势，留意脚下的红圈"}
        </div>
      )}
      {menu && (
        <div
          className={"moon-overlay " + menu}
          role="dialog"
          aria-modal="true"
          aria-label="山门旅事"
        >
          {menu === "load" ? (
            <div className="moon-load">
              <Flame />
              <p>正在点亮山门</p>
            </div>
          ) : (
            <section>
              {menu === "error" && (
                <>
                  <h2>山门未能开启</h2>
                  <p>
                    场景资源未能加载，请检查网络后重试。剧情旧卷仍可从标题进入。
                  </p>
                  <button className="moon-cta" onClick={retry}>
                    重新加载
                  </button>
                </>
              )}
              {menu === "pause" && (
                <>
                  <small>月 渡 山 门　 ·　{parts[i]}</small>
                  <h2>{places[i].name}</h2>
                  <p className="moon-story">{stories[i]}</p>
                  <p>
                    {mobile.touch
                      ? "左手摇杆移动。长按连斩接近敌人，点灯焰击退群敌。"
                      : "WASD 移动。按住 J 追击，K 灯焰，空格闪避，R 归魂。"}
                  </p>
                  <p>
                    点敌人锁定。红圈充满时闪避可触发时缓，灯火满格后释放归魂。
                  </p>
                  {q.gifts.length > 0 && (
                    <p className="moon-equipped">
                      已获祝福　
                      {q.gifts.map((id) => gifts[id].name).join("　·　")}
                    </p>
                  )}
                  <div className="moon-row">
                    <button className="moon-cta" onClick={pause}>
                      <Play />
                      继续战斗
                    </button>
                    <Round
                      name={sound ? "关闭战斗音效" : "开启战斗音效"}
                      Icon={sound ? Volume2 : VolumeX}
                      onClick={() => {
                        if (!sound) music.enable();
                        change((s) => ({ ...s, battleSound: !sound }));
                      }}
                    />
                    <Round
                      name="全屏切换"
                      Icon={mobile.fullscreen ? Minimize : Maximize}
                      onClick={mobile.toggleFullscreen}
                    />
                  </div>
                  <button className="moon-link" onClick={retry}>
                    重试本关
                  </button>
                  {i > 0 && (
                    <button
                      className="moon-link"
                      onClick={() => overlay("reset")}
                    >
                      从头挑战
                    </button>
                  )}
                </>
              )}
              {menu === "reset" && (
                <>
                  <h2>从山门重新开始？</h2>
                  <p>本次试炼的关卡与祝福会重置，剧情旧卷的存档会保留。</p>
                  <button
                    className="moon-cta"
                    onClick={() => {
                      const clean = { ...empty, best: record.best };
                      try {
                        store.setItem(SAVE, JSON.stringify(clean));
                      } catch {}
                      restart(clean);
                    }}
                  >
                    从头挑战
                  </button>
                  <button
                    className="moon-link"
                    onClick={() => overlay("pause")}
                  >
                    取消
                  </button>
                </>
              )}
              {menu === "choose" && (
                <>
                  <small>{places[i].name}　 ·　 已破阵</small>
                  <h2>选择祝福</h2>
                  <p className="moon-story">{stories[i]}</p>
                  <div className="moon-cards">
                    {q.offered
                      .map((id) => ({ ...gifts[id], id }))
                      .map(({ name, text, icon, id }) => {
                        const Icon = glyphs[icon];
                        return (
                          <button
                            key={id}
                            onClick={() => {
                              pick(q, id);
                              try {
                                store.setItem(
                                  SAVE,
                                  JSON.stringify({
                                    stage: q.stage,
                                    gifts: q.gifts,
                                    best: record.best,
                                  }),
                                );
                              } catch {
                                say("进度未保存，请检查存储设置");
                              }
                              overlay(null);
                            }}
                          >
                            <Icon />
                            <strong>{name}</strong>
                            <span>{text}</span>
                          </button>
                        );
                      })}
                  </div>
                  <p>选择后恢复 35 点生命，保存至下一关。</p>
                </>
              )}
              {menu === "won" && ending === null && (
                <>
                  <small>长 明 殿 前　 ·　 最 后 一 灯</small>
                  <h2>雾隐</h2>
                  <p className="moon-story">{stories[2]}</p>
                  <div className="moon-row">
                    <button className="moon-cta" onClick={() => end(0)}>
                      带姐姐回家
                    </button>
                    <button className="moon-cta" onClick={() => end(1)}>
                      还灯于山城
                    </button>
                  </div>
                </>
              )}
              {(menu === "lost" || ending !== null) && (
                <>
                  <small>
                    {menu === "lost"
                      ? places[i].name + "　 ·　 败北"
                      : "月 渡 山 门　 ·　 通 关"}
                  </small>
                  <h2>{menu === "lost" ? "灯火将熄" : endings[ending][0]}</h2>
                  <p className="moon-story">
                    {menu === "lost"
                      ? "留意红圈内逐渐扩大的光环。两环重合前闪避，立刻施放灯焰反击。"
                      : endings[ending][1]}
                  </p>
                  <p>
                    本次用时 {time(q.time)}　·　驱散 {view.cleared}　·　最高{" "}
                    {view.streak} 连击
                  </p>
                  <button
                    className="moon-cta"
                    onClick={
                      menu === "lost" ? retry : () => restart(readRecord(store))
                    }
                  >
                    <RotateCcw />
                    {menu === "lost" ? "重试本关" : "再战山门"}
                  </button>
                </>
              )}
              {menu !== "choose" && menu !== "reset" && (
                <button className="moon-link" onClick={leave}>
                  <Home />
                  返回标题
                </button>
              )}
            </section>
          )}
        </div>
      )}
    </main>
  );
}
