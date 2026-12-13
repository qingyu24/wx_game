import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
await mkdir("work", { recursive: true });
const url = pathToFileURL("dist/雾灯归途-离线版.html").href;
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--no-sandbox"],
});
try {
  for (const [width, height, mobile] of [
    [844, 390, true],
    [390, 844, true],
    [1280, 720, false],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
      offline: true,
    });
    const errors = [],
      external = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 140));
    });
    p.on("request", (r) => {
      if (r.url().startsWith("http")) external.push(r.url());
    });
    const button = (name) => p.getByRole("button", { name, exact: true });
    await p.goto(url, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: "work/cover-" + width + ".png" });
    await button("踏入雾境").click();
    await p.locator(".moon-tip").waitFor({ timeout: 20000 });
    const backend = await p
      .locator(".moon-stage canvas")
      .getAttribute("data-backend");
    console.log(width, height, backend);
    await p.screenshot({ path: "work/arena-" + width + ".png" });
    async function point(obj, id) {
      const b = await obj.boundingBox();
      assert(
        b &&
          b.x >= 0 &&
          b.y >= 0 &&
          b.x + b.width <= width &&
          b.y + b.height <= height,
      );
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
    }
    const attack = await point(button("连斩"), 2),
      lamp = await point(button("灯焰"), 3);
    await point(button("闪避"), 4);
    await point(button("归魂"), 5);
    if (mobile) {
      const stick = await point(p.getByRole("group", { name: "移动摇杆" }), 1);
      stick.y -= 24;
      const cdp = await p.context().newCDPSession(p);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [stick, attack],
      });
      await p.locator(".moon-tip").waitFor({ state: "hidden" });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [stick, attack, lamp],
      });
      await button("灯焰").locator("b").waitFor();
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await button("暂停").tap();
    } else {
      await p.keyboard.down("j");
      await p.locator(".moon-combo").waitFor();
      await p.keyboard.up("j");
      await p.keyboard.press("Escape");
    }
    await button("继续战斗").waitFor();
    await button("返回标题").click();
    assert(await button("点灯启程").isVisible());
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log("PASS offline 2.5D, controls and pause", width);
    await p.close();
  }
} finally {
  await browser.close();
}
