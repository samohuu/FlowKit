import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const base = process.env.TEST_URL;
assert.ok(base?.startsWith("http://127.0.0.1:") && process.env.FLOW_DATA_DIR);
const browser = await chromium.launch({
  channel:
    process.env.FLOW_BROWSER ||
    (process.platform === "win32" ? "msedge" : "chrome"),
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-CN",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true }).first().click();
  const nav = (name) =>
    page.locator("aside").getByText(name, { exact: true }).click();
  const snap = async (name, locator = page) => {
    if (process.env.FLOW_SCREENSHOTS === "1")
      await locator.screenshot({
        animations: "disabled",
        path: "docs/" + name + ".png",
      });
  };
  const fit = async (width) => {
    await page.setViewportSize({ width, height: width < 600 ? 820 : 1000 });
    const overflow = await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll("dialog[open],.scrollPlan"),
      ].map((n) => n.scrollWidth - n.clientWidth),
    );
    assert.ok(
      overflow.every((x) => x <= 1),
      width + "px overflow " + overflow,
    );
  };
  const data = async () =>
    await (await context.request.get(base + "/api")).json();
  const boot = async () => {
    await page.goto(base, { waitUntil: "networkidle" });
  };
  await boot();
  await snap("login");
  await page.getByText("了解 FlowKit 的使用方式", { exact: false }).click();
  await page.getByText("按进度调整", { exact: false }).waitFor();
  await snap("about");
  await fit(320);
  await fit(1440);
  await boot();
  await click("立即注册");
  const email = crypto.randomUUID() + "@example.test";
  await page.locator("input[name=name]").fill("小林");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(crypto.randomUUID());
  await Promise.all([page.waitForEvent("load"), click("注册并进入工作区")]);
  await page.waitForLoadState("networkidle");
  await fit(320);
  await fit(1440);
  await snap("start");
  await nav("模板中心");
  await snap("templates");
  await fit(320);
  await click("备考");
  assert.equal(await page.locator(".course").count(), 2);
  await page.getByText("备考英语四级", { exact: true }).click();
  assert.equal(await page.getByLabel("计划天数").inputValue(), "60");
  await click("生成每日计划");
  await page.locator(".scrollPlan").waitFor();
  assert.match(await page.locator(".scrollPlan").textContent(), /阅读|听力/);
  await click("关闭", page.locator("dialog[open]"));
  await fit(1440);
  await nav("我的一天");
  await click("输入目标，生成每日计划");
  for (const [text, d, m] of [
    ["两周学前端，每天一个半小时", 14, 90],
    ["一天两小时，持续三个周", 21, 120],
    ["三十天学后端，每天1小时20分钟", 30, 80],
    ["找工作，一天半小时", 30, 30],
    ["十一天内学会 React，每天一小时半", 11, 90],
  ]) {
    await page.getByLabel("我的目标").fill(text);
    assert.equal(await page.getByLabel("计划天数").inputValue(), String(d));
    assert.equal(await page.getByLabel("每天可用分钟").inputValue(), String(m));
  }
  await page.getByLabel("我的目标").fill("两周学习 React，每天一小时");
  assert.equal(await page.getByLabel("计划天数").inputValue(), "14");
  assert.equal(await page.getByLabel("每天可用分钟").inputValue(), "60");
  const goal = "30天内找到一份开发实习";
  await page.getByLabel("我的目标").fill(goal);
  await click("生成每日计划");
  await page.locator(".scrollPlan").waitFor();
  assert.equal((await data()).tasks.length, 0);
  await snap("goal-preview", page.locator("dialog[open]"));
  await fit(375);
  for (let i = 0; i < 4; i++) await click("下一组日期");
  await click("编辑第30天第3项");
  await page.getByLabel("步骤标题").fill("复盘本月的实际投递结果");
  await click("完成编辑");
  await click("加入日历");
  await page.locator(".routeView").waitFor();
  const schedule = await data();
  assert.equal(schedule.tasks.length, 90);
  assert.equal(schedule.tasks.at(-1).title, "复盘本月的实际投递结果");
  await fit(375);
  await fit(1440);
  await page
    .locator(".routeView .scheduleRow")
    .first()
    .locator("button")
    .first()
    .click();
  await page
    .getByText(/已完成 1\/90/)
    .first()
    .waitFor();
  assert.equal(
    (await page.locator(".remainingEffort").first().textContent()).trim(),
    "余约 90 分钟",
  );
  await page.locator(".focusNotice").click();
  await snap("timeline");
  await page.locator(".milestones button").last().click();
  await page.getByLabel("下一组日期").waitFor();
  await page.locator(".milestones button").first().click();
  await click("调整排期");
  await click("守住截止日");
  assert.equal(await page.getByLabel("每天可用分钟").isDisabled(), true);
  await click("优先保核心");
  await page.getByLabel("每天可用分钟").fill("60");
  await page.getByText(/项将转为未排期/).waitFor();
  await click("按预算顺延");
  await page.getByLabel("每天可用分钟").fill("90");
  await page.getByLabel("周六、周日不安排新任务").check();
  await page.locator(".moves div").first().waitFor();
  await snap("reflow", page.locator("dialog[open]"));
  await fit(360);
  await click("确认调整");
  await page
    .getByText(/每天 90 分钟/)
    .first()
    .waitFor();
  await fit(1440);
  await click("项目选项");
  await click("撤销上次重排");
  await click("确认撤销");
  await page
    .getByText(/每天 120 分钟/)
    .first()
    .waitFor();
  assert.deepEqual(
    (await data()).tasks.map((t) => t.due),
    schedule.tasks.map((t) => t.due),
  );
  await click("项目选项");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByText("导出日历文件").click(),
  ]);
  const ics = await readFile(await file.path(), "utf8");
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 90);
  assert.ok(ics.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  await click("关闭", page.locator("dialog[open]"));
  await click("看板");
  await snap("board");
  await click("每日计划");
  await nav("我的一天");
  await page.getByLabel("关联任务").selectOption(String(schedule.tasks[1].id));
  await page.locator(".habitItem").first().click();
  await page.locator(".habitItem[aria-pressed=true]").waitFor();
  const quick = page.getByLabel("快速添加任务", { exact: true });
  await quick.fill("复习数据库事务与索引");
  await quick.press("Enter");
  await page
    .getByText("复习数据库事务与索引", { exact: false })
    .first()
    .waitFor();
  await page.locator(".welcome").click();
  await snap("personal");
  await nav("数据分析");
  await click("近 7 天");
  await page.locator(".heatGrid button").last().click();
  assert.match(
    await page.locator(".heatInfo").textContent(),
    /完成 1 项.*打卡 1 次/,
  );

  await fit(320);
  await page.locator(".heatGrid button").last().press("ArrowLeft");
  assert.equal(
    await page
      .locator(".heatGrid button")
      .nth(357)
      .getAttribute("aria-pressed"),
    "true",
  );
  await click("近 90 天");
  await fit(375);
  await fit(1440);
  await nav("我的一天");
  await click("个人设置");
  await page.getByText("最近操作记录").click();
  await page.locator(".events").getByText("生成目标计划").waitFor();
  await click("深色");
  await click("关闭", page.locator("dialog[open]"));
  await boot();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await snap("dark");
  await fit(320);
  await fit(390);
  await snap("mobile");
  await fit(1440);
  await nav("我的笔记");
  await click("新建笔记");
  await page.getByPlaceholder("笔记标题").fill("面试笔记");
  await page.getByPlaceholder("记录想法").fill("回答问题前先说明边界条件");
  await nav("计划日历");
  await nav("我的笔记");
  assert.equal(
    await page.getByPlaceholder("笔记标题").inputValue(),
    "面试笔记",
  );
  await click("保存笔记");
  await page.getByText("面试笔记").waitFor();
  await nav(goal);
  await click("项目选项");
  await click("归档项目");
  await click("确认归档");
  await page.locator(".welcome").waitFor();
  assert.equal(await page.locator(".agenda .scheduleRow").count(), 1);
  await page.getByText("已归档").first().click();
  await page.locator("dialog[open]").getByText("恢复项目").click();
  await page.locator(".routeView").waitFor();
  await nav("我的一天");
  await click("个人设置");
  const [exported] = await Promise.all([
    page.waitForEvent("download"),
    click("导出 JSON 文件"),
  ]);
  const dump = JSON.parse(await readFile(await exported.path(), "utf8"));
  assert.equal(dump.notes[0].title, "面试笔记");
  assert.equal(dump.tasks.length, 91);
  assert.equal(dump.projects.find((p) => p.name === goal).archived, 0);
  await click("浅色");
  await click("关闭", page.locator("dialog[open]"));
  await click("退出");
  await page.getByText("欢迎回来").waitFor();
  await Promise.all([page.waitForEvent("load"), click("体验演示看板")]);
  await page.waitForLoadState("networkidle");
  await nav("数据分析");
  await page.getByText("含演示数据").waitFor();
  await page.locator(".allocation").first().waitFor();
  await snap("analytics");
  assert.deepEqual(errors, []);
  console.log(
    "浏览器验收通过：介绍页、注册、模板、阶段导航、三种排期预览与撤销、日历、分析和热力图、移动布局、外观、操作记录、草稿、归档恢复、数据导出、演示空间",
  );
} finally {
  await browser.close();
}
